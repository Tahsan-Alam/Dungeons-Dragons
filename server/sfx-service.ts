import {cueUrl} from '../app/ui/sound/catalog.ts';
import {MAX_CHAPTER_SOUNDS} from '../game/world-sound.ts';
import {planSounds,recordingFor,SOUND_PACK_VERSION,type SoundSpec,type SoundRecipe,type SoundManifest,type GeneratedCue} from '../game/sound-pack.ts';
import {falAudioAvailable,falAudioReservation,FAL_AUDIO_MODEL,type FalAudioConfig} from './fal-audio.ts';
import {BudgetLedger} from './ai-ledger.ts';
import type {SfxAsset,SfxStore,SfxMedia,SfxPack} from './sfx-store.ts';

const QUEUE='https://queue.fal.run';
export const sfxDigest=async(text:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))).map(v=>v.toString(16).padStart(2,'0')).join('');
// Match the requested audio, not the adventure that first commissioned it.
// The first generation supplies the seed. Preserve qualifiers, order and
// negation so a similar but incompatible recording cannot win a cache hit.
const counts=['one','two','three','four','five','six','seven','eight','nine','ten'];
function soundKey(spec:SoundSpec){
 const sound=spec.prompt.normalize('NFKC').toLowerCase()
  .replace(/[.,!?]+(?=\s|$)/g,'')
  .replace(/([a-z])-(?=[a-z])/g,'$1 ')
  .replace(/\s+/g,' ').trim()
  .replace(/^(?:the )?sound of /,'')
  .replace(/^(?:a single|one single|a|an|single) /,'one ')
  .replace(/\bbicycle (bells?)\b/g,'bike $1')
  .replace(/\b(?:one|two|three|four|five|six|seven|eight|nine|ten)\b/g,n=>String(counts.indexOf(n)+1));
 return sfxDigest(JSON.stringify([SOUND_PACK_VERSION,FAL_AUDIO_MODEL,spec.duration,sound]));
}
export const MAX_SFX_BYTES=1_000_000;
export function providerQueueUrl(value:unknown,id:string,suffix=''){
 if(typeof value!=='string')return null;
 try{
  const u=new URL(value);
  if(u.username || u.password) return null;
  return u.origin===QUEUE&&!u.search&&!u.hash&&u.pathname==='/fal-ai/mmaudio-v2/requests/'+id+suffix?u.href:null;
 }catch{return null;}
}
function mediaUrl(value:unknown){
 if(typeof value!=='string')return null;
 try{
  const u=new URL(value);
  if(u.username || u.password) return null;
  return u.protocol==='https:'&&!u.port&&(u.hostname==='fal.media'||u.hostname.endsWith('.fal.media')||(u.hostname==='storage.googleapis.com'&&u.pathname.startsWith('/falserverless/')))?u.href:null;
 }catch{return null;}
}
export async function boundedBytes(response:Response,limit:number){
 if(!response.ok||Number(response.headers.get('content-length')??0)>limit){await response.body?.cancel();throw new Error('Invalid response');}
 const reader=response.body?.getReader();if(!reader)throw new Error('Missing body');
 const chunks:Uint8Array[]=[];let size=0;
 for(;;){const next=await reader.read();if(next.done)break;size+=next.value.length;if(size>limit){await reader.cancel();throw new Error('Oversized response');}chunks.push(next.value);}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}return bytes;
}
export function audioContentType(bytes:Uint8Array){
 const head=new TextDecoder('latin1').decode(bytes.subarray(0,12));
 if(head.startsWith('fLaC'))return 'audio/flac';
 if(head.startsWith('OggS'))return 'audio/ogg';
 if(head.startsWith('RIFF')&&head.slice(8)==='WAVE')return 'audio/wav';
 if(head.startsWith('ID3')||(bytes[0]===255&&(bytes[1]&224)===224))return 'audio/mpeg';
 return null;
}
export class SfxService {
 private store:SfxStore;private ledger:BudgetLedger;private media:SfxMedia|null;private config:FalAudioConfig;private transport:typeof fetch;private now:()=>number;
 constructor(store:SfxStore,ledger:BudgetLedger,media:SfxMedia|null,config:FalAudioConfig,transport:typeof fetch=(...args)=>fetch(...args),now=Date.now){this.store=store;this.ledger=ledger;this.media=media;this.config=config;this.transport=transport;this.now=now;}
 private async request(url:string,method='GET',body?:unknown){
  return this.transport(url,{method,headers:{Authorization:'Key '+this.config.FAL_KEY,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15_000),redirect:'manual'});
 }
 private async json(response:Response){return JSON.parse(new TextDecoder().decode(await boundedBytes(response,16384)));}
 async prepare(scope:string,recipe:SoundRecipe,generate:boolean):Promise<SoundManifest> {
  const specs=planSounds(recipe);
  const recipeKey=await sfxDigest(JSON.stringify([SOUND_PACK_VERSION,scope,recipe]));
  // Fixture operation has no provider or storage dependency and no reservations.
  if(this.config.FAL_MODE!=='mmaudio')return {id:recipeKey,source:'fixture',state:'ready',clips:Object.fromEntries(specs.map(s=>[s.cue,cueUrl(recordingFor(s.cue),1)]))};
  // Bind the manifest to the actual requested sounds. A matching action label
  // alone is insufficient when a revision changes the sound or its material.
  const assets=await Promise.all(specs.map(async s=>({cue:s.cue,id:await soundKey(s)})));
  const id=await sfxDigest(JSON.stringify([recipeKey,assets]));
  let pack=await this.store.pack(id);
  if(!pack){
   // Preserve the original seed-specific reservations on older saves.
   if(!recipe.soundPlan){
    const legacy=await this.store.pack(recipeKey);
    for(const entry of assets){
     const old=legacy?.assets.find(a=>a.cue===entry.cue);
     if(old)entry.id=old.id;
    }
   }
   pack={id,scope,recipe,assets};
   await this.store.savePack(pack);
  }
  const enabled=falAudioAvailable(this.config)&&!!this.media;
  let actions=0,blocked=false;
  const queued:SfxAsset[]=[];
  for(const [index,entry] of pack.assets.entries()){
   let asset=await this.store.asset(entry.id);
   // Only a confirmed missing object is a miss. Never retry a failed or
   // uncertain submission. Keep the original immutable receipt intact.
   if(asset?.state==='ready'&&this.media&&!await this.media.has(entry.id)){
    entry.id=await sfxDigest('missing:'+entry.id);
    asset=await this.store.asset(entry.id);
   }
   if(asset&&((asset.state==='reserved'&&this.now()-asset.createdAt>60_000)||(asset.state==='queued'&&this.now()-asset.createdAt>24*60*60*1000))){
    asset={...asset,state:'unknown'};await this.store.saveAsset(asset);
   }
   if(asset&&['ready','failed','unknown'].includes(asset.state))await this.ledger.finish('sfx:'+asset.id,asset.state==='ready'?{asset:asset.id}:{failed:true},undefined,{outcome:asset.state==='ready'?'accepted':'held'});

   if(asset?.state==='queued'&&enabled)queued.push(asset);
   if(asset||!generate||!enabled||actions>=2)continue;
   const receipt=await this.ledger.reserve('sfx:'+entry.id,'fal-audio:'+scope,falAudioReservation(specs[index].duration),512,{id:'chapter:'+recipe.chapter,limit:MAX_CHAPTER_SOUNDS});
   if(receipt!=='reserved'){if(receipt==='blocked')blocked=true;continue;}
   actions++;
   asset={id:entry.id,state:'reserved',createdAt:this.now()};
   await this.store.saveAsset(asset);
   try{
    const s=specs[index];
    const data=await this.json(await this.request(QUEUE+'/'+FAL_AUDIO_MODEL,'POST',{prompt:s.prompt,duration:s.duration,seed:s.seed,negative_prompt:'speech, music',num_steps:25,cfg_strength:4.5}));
    if(typeof data.request_id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(data.request_id))throw new Error('Invalid job');
    const statusUrl=providerQueueUrl(data.status_url,data.request_id,'/status'),resultUrl=providerQueueUrl(data.response_url,data.request_id);
    if(!statusUrl||!resultUrl)throw new Error('Invalid job URLs');
    await this.store.saveAsset({...asset,state:'queued',requestId:data.request_id,statusUrl,resultUrl});
   }catch{
    await this.store.saveAsset({...asset,state:'unknown'});
    await this.ledger.finish('sfx:'+asset.id,{failed:true},undefined,{outcome:'submission_uncertain'});
   }
  }
  // Submit missing effects first so a slow job doesn't prevent the rest
  // from entering the queue. Guests still only poll existing jobs.
  for(const job of queued){
   if(actions>=2)break;
   if(await this.store.claimPoll(job.id,this.now())){
    actions++;
    const result=await this.poll(job);
    if(result.state!=='queued')blocked=false; // a concurrency slot may have opened
   }
  }
  return this.manifest(pack,enabled,blocked);
 }
 private async poll(asset:SfxAsset):Promise<SfxAsset>{
  let next=asset;
  try{
   if(!asset.requestId||!providerQueueUrl(asset.statusUrl,asset.requestId,'/status')||!providerQueueUrl(asset.resultUrl,asset.requestId))throw new Error('Invalid stored job');
   const status=await this.json(await this.request(asset.statusUrl!));
   if(status.status==='IN_QUEUE'||status.status==='IN_PROGRESS')return asset;
   if(status.status!=='COMPLETED'||status.error)throw new Error('Failed job');
   const result=await this.json(await this.request(asset.resultUrl!)),url=mediaUrl(result.audio?.url);
   if(!url)throw new Error('Invalid media URL');
   const bytes=await boundedBytes(await this.transport(url,{signal:AbortSignal.timeout(15_000),redirect:'manual'}),MAX_SFX_BYTES),type=audioContentType(bytes);
   if(!type||!this.media)throw new Error('Invalid audio');
   await this.media.put(asset.id,bytes,type);
   next={...asset,state:'ready',contentType:type};
  }catch{next={...asset,state:'failed'};}
  await this.store.saveAsset(next);
  await this.ledger.finish('sfx:'+asset.id,next.state==='ready'?{asset:asset.id}:{failed:true},undefined,{outcome:next.state==='ready'?'accepted':'completion_failed'});
  return next;
 }
 private async manifest(pack:SfxPack,enabled:boolean,blocked=false):Promise<SoundManifest>{
  const clips:SoundManifest['clips']={};let pending=false;
  for(const entry of pack.assets){const asset=await this.store.asset(entry.id);if(asset?.state==='ready')clips[entry.cue as GeneratedCue]='/api/audio/clips/'+entry.id;else if(enabled&&((!asset&&!blocked)||asset?.state==='queued'||asset?.state==='reserved'))pending=true;}
  return {id:pack.id,source:enabled?'fal':'fallback',state:pending?'preparing':Object.keys(clips).length===pack.assets.length?'ready':'partial',clips};
 }
}
