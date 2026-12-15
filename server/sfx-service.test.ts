import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BudgetLedger,MemoryLedger} from './ai-ledger.ts';
import {MemorySfxStore,MemorySfxMedia} from './sfx-store.ts';
import {SfxService,MAX_SFX_BYTES,providerQueueUrl} from './sfx-service.ts';
import {GameAI} from './ai-service.ts';
import {creationFixture,type CreationRequest} from '../game/creation.ts';
import {GAME_MASTERS,HEROES} from '../game/presets.ts';
import {createGame} from '../game/engine.ts';
import {DEFAULT_OPTIONS} from '../game/types.ts';
import {parseSoundRecipe,planSounds,recipeForGame} from '../game/sound-pack.ts';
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
 assert.ok(Object.values(manifest.clips).every(url=>url?.startsWith('/api/audio/clips/')));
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

async function finishPack(r:ReturnType<typeof rig>,scope:string,context:typeof recipe){
 for(let i=0;i<20;i++){
  r.tick();
  const manifest=await r.make().prepare(scope,context,true);
  if(manifest.state!=='preparing')return manifest;
 }
 throw Error('Pack did not settle');
}

test('cross-world cache serves matching directions and submits only a changed request',async()=>{
 const r=rig();
 const soundPlan={prompt:'Crackling glass and ice',requests:[{cue:'chest' as const,prompt:'Two high duck quacks'}]};
 const first=await finishPack(r,'room-A',{...recipe,soundPlan});
 assert.equal(first.state,'ready');
 assert.match(r.prompts[0],/^Two high duck quacks/);
 assert.doesNotMatch(r.prompts[0],/glass|chest/);
 assert.ok(r.prompts.slice(1).every(p=>p.includes('Crackling glass and ice')));
 const count=r.submits(),network=r.requests.length;
 const another={...recipe,chapter:1,seed:'entirely different',soundPlan:{...soundPlan,prompt:'crackling GLASS and ice.',requests:[{cue:'chest' as const,prompt:'2 high duck quacks'}]}};
 const reused=await finishPack(r,'solo-B',another);
 assert.deepEqual(reused.clips,first.clips);
 assert.equal(r.requests.length,network);
 const changed=await finishPack(r,'solo-C',{...another,soundPlan:{...soundPlan,requests:[{cue:'chest',prompt:'Two low duck quacks'}]}});
 assert.equal(changed.state,'ready');
 assert.notEqual(changed.clips['chest-open'],first.clips['chest-open']);
 assert.equal(changed.clips.hit,first.clips.hit);
 assert.equal(r.submits(),count+1);
 assert.match(r.prompts.at(-1)!,/low duck/);
 assert.equal(Object.keys((await r.ledgerStore.read()).entries).length,count+1);
});

test('identical explicit sounds reuse a single job, even across different events and an in-flight pack',async()=>{
 const r=rig();
 const first={...recipe,soundPlan:{prompt:'Rusty gears',requests:[{cue:'all' as const,prompt:'A bicycle bell'},{cue:'steps' as const,prompt:'Soft rubber squeak'}]}};
 const second={...first,seed:'other',soundPlan:{prompt:'Wind',requests:[{cue:'all' as const,prompt:'One bike bell'},{cue:'hit' as const,prompt:'Soft rubber squeak'}]}};
 await Promise.all([r.make().prepare('A',first,true),r.make().prepare('B',second,true)]);
 const a=await finishPack(r,'A',first),b=await finishPack(r,'B',second);
 assert.equal(a.state,'ready');assert.equal(b.state,'ready');
 assert.equal(r.submits(),2);
 assert.equal(a.clips['step-soft'],b.clips.hit);
 assert.equal(a.clips.all,b.clips.all);
});

test('a missing R2 object alone gets a replacement while other clips and receipts stay intact',async()=>{
 const r=rig();
 const first=await finishPack(r,'A',recipe);
 const count=r.submits(),id=first.clips.hit!.split('/').at(-1)!;
 r.media.files.delete(id);
 const read=await r.make().prepare('B',recipe,false);
 assert.equal(read.clips.hit,undefined);
 assert.equal(r.submits(),count);
 const repaired=await finishPack(r,'B',recipe);
 assert.equal(repaired.state,'ready');
 assert.notEqual(repaired.clips.hit,first.clips.hit);
 assert.equal(repaired.clips.gateway,first.clips.gateway);
 assert.ok((await r.ledgerStore.read()).entries['sfx:'+id]);
 assert.deepEqual((await finishPack(r,'A',recipe)).clips,repaired.clips);
 assert.equal(r.submits(),count+1);
});

test('ten new jobs per chapter are enforced across concurrent recipe changes and cache hits are free',async()=>{
 const r=rig();
 const pack=(prompt:string)=>({...recipe,soundPlan:{prompt,requests:[]}});
 const cached=await finishPack(r,'other',pack('Night wind'));
 assert.equal(cached.state,'ready');
 const prior=r.submits();
 await finishPack(r,'A',pack('Night wind'));
 await Promise.all(['Ice','Steam','Fire'].map(p=>finishPack(r,'A',pack(p))));
 assert.equal(r.submits()-prior,10);
 assert.equal((await finishPack(r,'A',pack('Stone'))).state,'partial');
 assert.equal(r.submits()-prior,10);
 assert.deepEqual((await finishPack(r,'A',pack('Night wind'))).clips,cached.clips);
 const nextChapter=await finishPack(r,'A',{...pack('Stone'),chapter:1});
 assert.equal(nextChapter.state,'ready');
 assert.ok(r.submits()>prior+10);
});

test('an approved Luna world reaches MMAudio through the game without sending the private brief or player',async()=>{
 const narrator=GAME_MASTERS[0].profile,hero={...HEROES[0].profile,name:'Avery'};
 const request:CreationRequest={action:'story',scope:'ice',requestId:'one',enabled:true,narrator,traits:{},history:[],
  prompt:'Avery is looking for the private city of Palewick under a frozen lake. Footsteps should sound like a rubber duck.',message:''};
 const soundPlan={prompt:'Bright crackling ice echoes',requests:[{cue:'steps',prompt:'A rubber duck squeaking'}]};
 const ai=new GameAI({mode:'openai',enabled:'I_ACCEPT_SMALL_API_CHARGES',key:'mock-only'},new BudgetLedger(new MemoryLedger()),async()=>{
  const story={...creationFixture(request).story,soundPlan};
  return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({reply:'An icy city.',story})}]}]});
 });
 const r=rig(),draft=await ai.createDraft(request);
 assert.equal(draft.source,'openai');
 assert.equal(r.submits(),0);
 const game=createGame([{id:'you',...hero,bot:false}],{...DEFAULT_OPTIONS,creation:{story:draft.story!,narrator,hero}});
 const context=parseSoundRecipe(JSON.parse(JSON.stringify(recipeForGame(game,['v-imp']))))!;
 const pack=await finishPack(r,'solo-test',context);
 assert.equal(pack.state,'ready');
 assert.ok(pack.clips['step-soft']);
 assert.match(r.prompts[0],/^A rubber duck squeaking/);
 assert.ok(r.prompts.slice(1).every(prompt=>prompt.includes('Bright crackling ice echoes')));
 assert.doesNotMatch(r.prompts.join(' '),/Avery|Palewick|private city/);
});

test('fresh jobs enter the queue before polling, but close acoustic matches cost no extra jobs',async()=>{
 const r=rig();
 const soundPlan={prompt:'Frosty wind',requests:[{cue:'enemy-hurt' as const,enemy:'Bramble',prompt:'A high-pitched yelp'}]};
 const base={...recipe,soundPlan};
 await r.make().prepare('room',base,true);
 assert.equal(r.submits(),2);
 await r.make().prepare('room',base,true);
 assert.equal(r.submits(),4);
 assert.ok(r.requests.every(q=>!q.url.endsWith('/status')));
 const first=await finishPack(r,'room',base);
 assert.equal(first.state,'ready');
 const count=r.submits();
 const near={...base,seed:'other',soundPlan:{...soundPlan,requests:[{cue:'enemy-hurt' as const,enemy:'Bramble',prompt:'The sound of one high pitched yelp.'}]}};
 assert.deepEqual((await finishPack(r,'other',near)).clips,first.clips);
 assert.equal(r.submits(),count);
 const altered=await finishPack(r,'third',{...near,biome:'coast',voices:['v-wolf']});
 assert.equal(altered.state,'ready');
 assert.notEqual(altered.clips['enemy-steps'],first.clips['enemy-steps']);
 assert.notEqual(altered.clips['enemy-attack'],first.clips['enemy-attack']);
 assert.notEqual(altered.clips['step-soft'],first.clips['step-soft']);
 assert.equal(altered.clips.hit,first.clips.hit);
 assert.equal(r.submits()-count,4);
});
