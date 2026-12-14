import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BudgetLedger,MemoryLedger} from './ai-ledger.ts';
import {MemorySfxStore,MemorySfxMedia} from './sfx-store.ts';
import {SfxService,MAX_SFX_BYTES,providerQueueUrl} from './sfx-service.ts';
import {parseSoundRecipe,planSounds} from '../game/sound-pack.ts';
const config={FAL_KEY:'mock-sfx-secret',FAL_MODE:'mmaudio',FAL_ENABLE_PAID:'I_ACCEPT_FAL_CHARGES'};
const recipe=parseSoundRecipe({biome:'ruins',classes:['knight'],voices:['v-stone'],seed:'pack',chapter:0})!;
const wave=new Uint8Array(48);wave.set(new TextEncoder().encode('RIFF'),0);wave.set(new TextEncoder().encode('WAVE'),8);
function rig(mode='ok',caps={campaign:400000,day:1000000,month:4000000,concurrency:8}){
 const store=new MemorySfxStore(),media=new MemorySfxMedia(),ledgerStore=new MemoryLedger();
 let now=10000,submits=0;const requests:{url:string;headers:Headers}[]=[],prompts:string[]=[];
 const transport:typeof fetch=async(input,init)=>{
  const url=String(input),headers=new Headers(init?.headers);requests.push({url,headers});
  if(init?.method==='POST'){
   prompts.push(JSON.parse(String(init.body)).prompt);
   submits++;if(mode==='uncertain')throw new Error('Uncertain submit');
   const id='job-'+submits;
   return Response.json({request_id:id,status_url:'https://queue.fal.run/fal-ai/mmaudio-v2/requests/'+id+'/status',response_url:mode==='bad-url'?'https://attacker.example/key':'https://queue.fal.run/fal-ai/mmaudio-v2/requests/'+id});
  }
  if(url.endsWith('/status'))return Response.json({status:'COMPLETED'});
  if(url.startsWith('https://queue.fal.run/'))return Response.json({audio:{url:'https://v3.fal.media/files/sound.wav'}});
  assert.equal(headers.has('authorization'),false);
  return mode==='oversize'?new Response(new Uint8Array(MAX_SFX_BYTES+1)):new Response(mode==='corrupt'?new TextEncoder().encode('<html>'):wave);
 };
 const ledger=new BudgetLedger(ledgerStore,caps,()=>now);
 const make=(mediaStore:MemorySfxMedia|null=media,settings=config)=>new SfxService(store,ledger,mediaStore,settings,transport,()=>now);
 return {store,media,ledgerStore,requests,prompts,make,tick:()=>now+=4000,submits:()=>submits};
}
test('themed FAL effects use approved prompts, a separate cache, and the existing job count',async()=>{
 const r=rig(),service=r.make();
 const themed={...recipe,soundTheme:'fart' as const};
 const read=await service.prepare('room-A',themed,false);
 assert.equal(r.submits(),0);
 const normal=await service.prepare('room-A',recipe,true);
 assert.notEqual(read.id,normal.id);
 const before=r.submits();
 for(let i=0;i<15;i++){
  r.tick();
  if((await service.prepare('room-A',themed,true)).state==='ready')break;
 }
 assert.equal(r.submits()-before,planSounds(recipe).length);
 assert.ok(r.prompts.slice(before).every(p=>p.includes('fart')&&p.includes('No speech, no music')));
});
test('queued packs resume across service restart, retain one bill per asset and store durable application URLs',async()=>{
 const r=rig();let manifest=await r.make().prepare('room-A',recipe,true);
 assert.equal(manifest.state,'preparing');assert.equal(r.submits(),2);
 for(let i=0;i<15&&manifest.state==='preparing';i++){r.tick();manifest=await r.make().prepare('room-A',recipe,true);}
 assert.equal(manifest.state,'ready');assert.equal(r.submits(),planSounds(recipe).length);
 assert.ok(Object.values(manifest.clips).every(url=>url.startsWith('/api/audio/clips/')));
 assert.equal(r.media.files.size,planSounds(recipe).length);
 const total=r.submits();await r.make().prepare('room-B',recipe,true);assert.equal(r.submits(),total);
 const ledger=await r.ledgerStore.read();assert.ok(Object.values(ledger.entries).every(e=>e.reserved===4000&&e.status==='done'));
 assert.ok(!JSON.stringify(ledger).includes(config.FAL_KEY));assert.ok(!JSON.stringify(manifest).includes('fal.run'));
 // Persisted assets remain readable with paid generation disabled.
 const cached=await r.make(r.media,{...config,FAL_ENABLE_PAID:'DISABLED'}).prepare('room-A',recipe,false);
 assert.deepEqual(cached.clips,manifest.clips);
});

test('concurrent preparation and read-only party visits do not submit duplicate work',async()=>{
 const r=rig();await Promise.all([r.make().prepare('same-room',recipe,true),r.make().prepare('same-room',recipe,true)]);
 const ids=[...r.store.assets.values()].map(a=>a.requestId);assert.equal(new Set(ids).size,ids.length);
 const before=r.submits();r.tick();await r.make().prepare('same-room',recipe,false);assert.equal(r.submits(),before);
});

test('missing storage, key, consent or allowance never sends a billable request',async()=>{
 for(const mode of ['storage','key','flag','choice','budget']){
  const r=rig('ok',mode==='budget'?{campaign:1,day:1,month:1,concurrency:8}:undefined);
  const service=r.make(mode==='storage'?null:r.media,{...config,...(mode==='key'?{FAL_KEY:''}:{}),...(mode==='flag'?{FAL_ENABLE_PAID:'DISABLED'}:{})});
  await service.prepare('scope',recipe,mode!=='choice');assert.equal(r.submits(),0);
 }
});

test('uncertain submissions and hostile queue URLs are permanently held without resubmission',async()=>{
 for(const mode of ['uncertain','bad-url']){
  const r=rig(mode);for(let i=0;i<8;i++){r.tick();await r.make().prepare('scope',recipe,true);}
  assert.equal(r.submits(),planSounds(recipe).length);
  assert.ok([...r.store.assets.values()].every(a=>a.state==='unknown'));
  assert.ok(Object.values((await r.ledgerStore.read()).entries).every(e=>e.reserved>0&&e.status==='done'));
  assert.ok(r.requests.every(request=>request.url.startsWith('https://queue.fal.run/')));
 }
 assert.equal(providerQueueUrl('https://queue.fal.run.attacker.example/fal-ai/mmaudio-v2/requests/x','x'),null);
 assert.equal(providerQueueUrl('https://queue.fal.run/fal-ai/mmaudio-v2/requests/other','x'),null);
});

test('oversized or corrupt audio never enters durable storage and never regenerates',async()=>{
 for(const mode of ['oversize','corrupt']){
  const r=rig(mode);for(let i=0;i<15;i++){r.tick();await r.make().prepare('scope',recipe,true);}
  assert.equal(r.media.files.size,0);assert.equal(r.submits(),planSounds(recipe).length);
  assert.ok([...r.store.assets.values()].every(a=>a.state==='failed'));
 }
});

test('interrupted reservations are held without new model jobs and release pending concurrency conservatively',async()=>{
 const r=rig();await r.make().prepare('scope',recipe,true);
 for(const asset of r.store.assets.values())await r.store.saveAsset({...asset,state:'reserved',createdAt:-100000});
 await r.make().prepare('scope',recipe,false);
 assert.equal(r.submits(),2);assert.ok([...r.store.assets.values()].every(a=>a.state==='unknown'));
 assert.ok(Object.values((await r.ledgerStore.read()).entries).every(e=>e.status==='done'&&e.reserved>0));
});
