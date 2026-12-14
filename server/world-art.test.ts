import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BudgetLedger,MemoryLedger} from './ai-ledger.ts';
import {MemoryImageStore} from './ai-image.ts';
import {MAX_NEW_CREATURES,MemoryAssetLibrary,parseWorldArtRequest,prepareWorldArt,rejectWorldAsset,type WorldArtRequest} from './world-art.ts';
import type {StoryBlueprint} from '../game/creation.ts';
import {COLOUR_RULE} from '../game/world-art.ts';
import {worldPresentation} from '../game/creation.ts';

const env={FAL_KEY:'fal-test-only',FAL_LORA_URL:'https://v3b.fal.media/files/b/lora/pytorch_lora_weights.safetensors',AI_ENABLE_IMAGES:'I_ACCEPT_PAID_IMAGES'};
const story:StoryBlueprint={title:'The Glass Harbour',synopsis:'A harbour of glass towers where the tide sings.',timeline:'After the storm',world:'Veyra',
 locations:['The Bellhouse','Glass Docks'],biome:'coast',
 encounters:[{chapter:1,enemies:[{name:'Glass Wolf',art:'wolf',role:'melee'},{name:'Tide Imp',art:'tide-imp',role:'ranged'}],event:null},
  {chapter:2,enemies:[{name:'Bell Wraith',art:'ink-wisp',role:'ranged'},{name:'Salt Crab',art:'crab-knight',role:'melee'}],event:null}]};
const request=(over:Partial<WorldArtRequest>={}):WorldArtRequest=>({brief:'A coastal city of glass towers called Veyra',story,personality:'severe',generate:true,requestId:'world-0001',...over});

/** A fake fal: each painting returns a different small JPEG. Records the prompts it was sent. */
function fakeFal(options:{status?:number;nsfw?:boolean}={}){
 const prompts:string[]=[],calls:string[]=[],bodies:{loras:{scale:number}[]}[]=[];let n=0;
 const fetcher=(async(url:string,init?:RequestInit)=>{
  calls.push(url);
  if(url.includes('/v1/moderations'))return Response.json({results:[{flagged:false}]});
  if(url==='https://fal.run/fal-ai/flux-lora'){
   const sent=JSON.parse(String(init!.body));prompts.push(sent.prompt);bodies.push(sent);
   if(options.status)return new Response('no',{status:options.status});
   return Response.json({images:[{url:`https://v3.fal.media/files/p${++n}.jpg`}],has_nsfw_concepts:[!!options.nsfw]});
  }
  return new Response(new Uint8Array([0xff,0xd8,0xff,Number(url.match(/p(\d+)/)?.[1]??0)]),{headers:{'content-type':'image/jpeg'}});
 }) as unknown as typeof fetch;
 return {fetcher,prompts,calls,bodies};
}
const deps=(fal:ReturnType<typeof fakeFal>,library=new MemoryAssetLibrary(),allowance=99)=>{
 let left=allowance;
 return {library,deps:{env,ledger:new BudgetLedger(new MemoryLedger()),store:new MemoryImageStore(),library,fetcher:fal.fetcher,allow:async()=>left-->0}};
};

test('with World art off, art is only chosen: nothing is painted or charged',async()=>{
 const fal=fakeFal(),{deps:d}=deps(fal);
 const result=await prepareWorldArt(request({generate:false}),d);
 assert.deepEqual(result.art.scene,{kind:'curated',key:'saltreach'});
 assert.equal(result.painted,0);assert.equal(fal.calls.length,0);
});

test('with World art on, the missing scene and creatures are painted in the fixed style, filed in the library and used',async()=>{
 const fal=fakeFal(),{deps:d,library}=deps(fal);
 const result=await prepareWorldArt(request(),d);
 assert.equal(result.painted,1+MAX_NEW_CREATURES);
 assert.equal(result.art.scene.kind,'painted');assert.equal((result.art.scene as {fallback:string}).fallback,'saltreach');
 const creatures=Object.entries(result.art.creatures);
 assert.equal(creatures.filter(([,c])=>c.kind==='painted').length,MAX_NEW_CREATURES,'at most three new creatures per world');
 assert.deepEqual(result.art.creatures['Salt Crab'],{kind:'curated',key:'crab-knight'},'the fourth keeps its curated art');
 for(const prompt of fal.prompts){assert.ok(prompt.startsWith('PRSTYLE, ')&&prompt.indexOf(COLOUR_RULE)>prompt.length/3,'the player\'s request leads; the colour rule follows');assert.match(prompt,/cold light and long shadows/,'the severe mood');}
 assert.match(fal.prompts[0],/coastal city of glass towers called Veyra/,'the scene is painted from the player’s brief');
 assert.ok(fal.bodies.every(b=>b.loras[0].scale<1),'the LoRA is turned down so the description decides the body');
 assert.ok(fal.prompts.some(p=>/a fantasy creature called Glass Wolf/.test(p)));
 const rows=await library.list();
 assert.equal(rows.length,1+MAX_NEW_CREATURES);
 assert.ok(rows.find(r=>r.kind==='creature'&&r.tags.includes('wolf')&&r.tags.includes('glass')));
 assert.ok(rows.every(r=>r.personality==='severe'));
});

test('a world-wide palette reaches every painting despite a separate landscape and specific creature plans',async()=>{
 const fal=fakeFal(),{deps:d,library}=deps(fal);
 const plan={...story,landscape:'A harbour of glass towers.'};
 const pink=worldPresentation(plan,'Make the world entirely pink');
 const first=await prepareWorldArt(request({story:pink}),d);
 assert.equal(first.painted,1+MAX_NEW_CREATURES);
 assert.match(fal.prompts[0],/A harbour of glass towers.*shades of pink throughout the entire landscape/);
 for(const prompt of fal.prompts.slice(1))assert.match(prompt,/shades of pink throughout the creature.*plain white background/);
 const original=await library.list();
 assert.ok(original.every(asset=>asset.tags.includes('palette:pink')));
 // The same illustration can be recoloured locally, without mutating its library
 // entry or leaking the pink paint into a later tale with ordinary colours.
 const purple=await prepareWorldArt(request({generate:false,story:{...plan,worldColor:'purple'}}),d);
 assert.equal(purple.reused,first.painted);
 assert.deepEqual(purple.art,first.art);
 const plain=await prepareWorldArt(request({generate:false,story:plan}),d);
 assert.equal(plain.reused,0);
 assert.deepEqual(await library.list(),original);
 assert.equal(fal.prompts.length,first.painted);
});

test('a later world like it reuses the library at no cost',async()=>{
 const fal=fakeFal(),{deps:d,library}=deps(fal);
 const first=await prepareWorldArt(request(),d);
 const again=fakeFal(),second=await prepareWorldArt(request({requestId:'world-0002',brief:'Glass towers over a harbour city'}),{...d,library,fetcher:again.fetcher});
 assert.equal(second.art.scene.kind,'painted');assert.equal((second.art.scene as {id:string}).id,(first.art.scene as {id:string}).id);
 assert.deepEqual(second.art.creatures['Glass Wolf'],first.art.creatures['Glass Wolf']);
 assert.equal(second.reused,1+MAX_NEW_CREATURES);
 // Only the one creature nothing fits is painted now.
 assert.equal(second.painted,1);assert.equal(again.prompts.length,1);assert.match(again.prompts[0],/Salt Crab/);
});

test('the daily allowance stops painting partway; the rest keeps curated art',async()=>{
 const fal=fakeFal(),{deps:d}=deps(fal,new MemoryAssetLibrary(),2);
 const result=await prepareWorldArt(request(),d);
 assert.equal(result.painted,2);assert.match(result.note??'',/allowance ran out partway/);
 const none=await prepareWorldArt(request({requestId:'world-0003'}),deps(fakeFal(),new MemoryAssetLibrary(),0).deps);
 assert.equal(none.painted,0);assert.match(none.note??'',/allowance is used up/);
});

test('borrowed names, an unconfigured server and painter failures fall back to curated art without error',async()=>{
 const borrowed=fakeFal();
 const b=await prepareWorldArt(request({brief:'Hogwarts by the sea'}),deps(borrowed).deps);
 assert.equal(b.painted,0);assert.match(b.note??'',/belongs to another story/);assert.ok(!borrowed.calls.some(u=>u.includes('fal.run')));
 const off=await prepareWorldArt(request(),{...deps(fakeFal()).deps,env:{}});
 assert.equal(off.painted,0);assert.match(off.note??'',/not set up/);
 const down=await prepareWorldArt(request(),deps(fakeFal({status:500})).deps);
 assert.equal(down.painted,0);assert.deepEqual(down.art.scene,{kind:'curated',key:'saltreach'});assert.match(down.note??'',/couldn’t be painted/);
 const unsafe=await prepareWorldArt(request(),deps(fakeFal({nsfw:true})).deps);
 assert.equal(unsafe.painted,0,'pictures the safety checker flags are never used');
});

test('a retried request is never painted twice',async()=>{
 const fal=fakeFal(),{deps:d}=deps(fal);
 const first=await prepareWorldArt(request(),d);
 const library=new MemoryAssetLibrary();
 const second=await prepareWorldArt(request(),{...d,library});
 assert.deepEqual(second.art,first.art);assert.equal(fal.prompts.length,1+MAX_NEW_CREATURES,'the same request id reuses its paid paintings');
});

test('requests are checked, and a failed style check takes a painting out of the library',async()=>{
 assert.equal(parseWorldArtRequest({brief:'x',story,personality:'grumpy',generate:true,requestId:'world-0001'}),null);
 assert.equal(parseWorldArtRequest({brief:'<script>',story,personality:'steady',generate:true,requestId:'world-0001'}),null);
 assert.equal(parseWorldArtRequest({brief:'',story:{...story,biome:'moon'},personality:'steady',generate:true,requestId:'world-0001'}),null);
 const parsed=parseWorldArtRequest({brief:'',story:{...story,art:{scene:{kind:'curated',key:'reach'},creatures:{}}},personality:'steady',generate:false,requestId:'world-0001'});
 assert.ok(parsed);assert.equal('art' in parsed.story,false,'old art on the story is ignored; it is chosen again');
 const library=new MemoryAssetLibrary();await library.add({id:'a'.repeat(32),kind:'scene',tags:['glass'],personality:null,subject:'x'});
 assert.deepEqual(await rejectWorldAsset('a'.repeat(32),library),{rejected:true});
 assert.deepEqual(await library.list(),[]);
 assert.deepEqual(await rejectWorldAsset('a'.repeat(32),library),{rejected:false});
 await assert.rejects(rejectWorldAsset('../etc',library));
});

test('a library that cannot be read or written never blocks a world',async()=>{
 const broken={list:async()=>{throw new Error('no such table: world_assets')},add:async()=>{throw new Error('no such table')},reject:async()=>false};
 const fal=fakeFal(),result=await prepareWorldArt(request(),{...deps(fal).deps,library:broken});
 assert.equal(result.painted,1+MAX_NEW_CREATURES,'paintings are still used');
 const chosen=await prepareWorldArt(request({generate:false,requestId:'world-0009'}),{...deps(fakeFal()).deps,library:broken});
 assert.deepEqual(chosen.art.scene,{kind:'curated',key:'saltreach'});
});

test('a blob asked for in the brief is painted as a blob and filed under that shape',async()=>{
 const slimeStory={...story,encounters:[{chapter:1,enemies:[{name:'Prism Slime',art:'sealwax-ooze' as const,role:'melee' as const}],event:null}]};
 const fal=fakeFal(),{deps:d,library}=deps(fal);
 await prepareWorldArt(request({story:slimeStory,brief:'A moon world. The prism slime is an iridescent blob with two eyes and an antenna.'}),d);
 const creature=fal.prompts.find(p=>/Prism Slime/.test(p))!;
 assert.match(creature,/iridescent blob with two eyes and an antenna/);assert.match(creature,/not humanoid/);
 const row=(await library.list()).find(r=>r.kind==='creature')!;
 assert.ok(row.tags.includes('shape:blob'));
});
﻿
test('specific creatures never borrow another cast member’s picture or a stale colour variant',async()=>{
 const fal=fakeFal(),{deps:d,library}=deps(fal);
 const world:StoryBlueprint={...story,landscape:'A violet city of stone arches',encounters:[{chapter:1,event:null,enemies:[
  {name:'Fire Spirit',role:'ranged',art:'mirewisp',appearance:'A floating red flame with two round gold eyes, no wings'},
  {name:'Ice Spirit',role:'ranged',art:'ink-wisp',appearance:'A blue crystal with four wings'},
 ]}]};
 const brief='The Fire Spirit has orange eyes. The Ice Spirit has wings.';
 const first=await prepareWorldArt(request({brief,story:world}),d);
 const fire=fal.prompts.find(p=>p.includes('called Fire Spirit'))!;
 assert.match(fire,/floating red flame with two round gold eyes, no wings/);
 assert.doesNotMatch(fire,/winged creature|blob shape|orange|crystal|Ice Spirit/);
 assert.match(fal.prompts[0],/violet city/);
 assert.doesNotMatch(fal.prompts[0],/eyes|Spirit/);
 assert.notDeepEqual(first.art.creatures['Fire Spirit'],first.art.creatures['Ice Spirit']);
 assert.equal(first.painted,3);
 const next=structuredClone(world);
 next.encounters![0].enemies[0].appearance='A floating green flame with three gold eyes';
 const second=await prepareWorldArt(request({brief,story:next,requestId:'changed-0002'}),{...d,library});
 assert.equal(second.reused,2);assert.equal(second.painted,1);
 assert.match(fal.prompts.at(-1)!,/green flame with three gold eyes/);
 assert.deepEqual(second.art.creatures['Ice Spirit'],first.art.creatures['Ice Spirit']);
 assert.notDeepEqual(second.art.creatures['Fire Spirit'],first.art.creatures['Fire Spirit']);
});

test('world painter accepts the editor limit and validates appearance as bounded plain text',()=>{
 const raw={...request(),brief:'x'.repeat(1600)};
 assert.ok(parseWorldArtRequest(raw));
 assert.equal(parseWorldArtRequest({...raw,brief:raw.brief+'x'}),null);
 const invalid=structuredClone(raw);
 invalid.story.encounters![0].enemies[0].appearance='<script>';
 assert.equal(parseWorldArtRequest(invalid),null);
 invalid.story.encounters![0].enemies[0].appearance='x'.repeat(161);
 assert.equal(parseWorldArtRequest(invalid),null);
 assert.equal(parseWorldArtRequest({...raw,story:{...story,landscape:'<script>'}}),null);
});
