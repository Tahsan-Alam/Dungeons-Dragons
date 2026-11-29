import {planSounds,SOUND_PACK_VERSION,type SoundRecipe,type SoundManifest,type GeneratedCue} from '../game/sound-pack.ts';
import {falAudioAvailable,falAudioReservation,FAL_AUDIO_MODEL,type FalAudioConfig} from './fal-audio.ts';
import {BudgetLedger} from './ai-ledger.ts';
import type {SfxAsset,SfxStore,SfxMedia,SfxPack} from './sfx-store.ts';

const QUEUE='https://queue.fal.run';
export const sfxDigest=async(text:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))).map(v=>v.toString(16).padStart(2,'0')).join('');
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
  const id=await sfxDigest(JSON.stringify([SOUND_PACK_VERSION,scope,recipe]));
  // Fixture operation has no provider or storage dependency and no reservations.
  if(this.config.FAL_MODE!=='mmaudio')return {id,source:'fixture',state:'ready',clips:Object.fromEntries(specs.map(s=>[s.cue,'/audio/sfx/'+s.cue+(['hit','swing','spell-cast','spell-fire','heal','knife','roots','shield','swing-heavy'].includes(s.cue)?'-1':s.cue.startsWith('v-')?'-1':'')+'.mp3']))};
  let pack=await this.store.pack(id);
  if(!pack){
   pack={id,scope,recipe,assets:await Promise.all(specs.map(async s=>({cue:s.cue,id:await sfxDigest(JSON.stringify([SOUND_PACK_VERSION,FAL_AUDIO_MODEL,s]))})))};
   await this.store.savePack(pack);
  }
  const enabled=falAudioAvailable(this.config)&&!!this.media;
  let actions=0,blocked=false;
  for(const [index,entry] of pack.assets.entries()){
   let asset=await this.store.asset(entry.id);
   if(asset&&((asset.state==='reserved'&&this.now()-asset.createdAt>60_000)||(asset.state==='queued'&&this.now()-asset.createdAt>24*60*60*1000))){
    asset={...asset,state:'unknown'};await this.store.saveAsset(asset);
   }
   if(asset&&['ready','failed','unknown'].includes(asset.state))await this.ledger.finish('sfx:'+asset.id,asset.state==='ready'?{asset:asset.id}:{failed:true},undefined,{outcome:asset.state==='ready'?'accepted':'held'});

   if(asset?.state==='queued'&&enabled&&actions<2&&await this.store.claimPoll(asset.id,this.now())){
    actions++;asset=await this.poll(asset);
   }
   if(asset||!generate||!enabled||actions>=2)continue;
   const receipt=await this.ledger.reserve('sfx:'+entry.id,'fal-audio:'+scope,falAudioReservation(specs[index].duration),512);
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
