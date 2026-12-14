import assert from 'node:assert/strict';
import test from 'node:test';
import {WorldArtCache} from './world-art-cache.ts';
import {requestWorldArt} from './world-art-view.ts';

test('approval, a portrait and a board share one decode, notifying just the mounted views of that asset',async()=>{
 let decodes=0,portrait=0,board=0;
 const cache=new WorldArtCache(async key=>({key,n:++decodes}),()=>1);
 const approval=cache.get('wolf');
 const leave=cache.watch('wolf',()=>portrait++),hide=cache.watch('wolf',()=>board++);
 leave();
 const image=await approval;
 assert.equal(decodes,1);
 assert.equal(image,cache.peek('wolf'));
 assert.equal(image,await cache.get('wolf'));
 await cache.get('chest');
 assert.deepEqual([portrait,board],[0,1]);
 hide();
});

test('eviction follows recent use and both size limits without reloading mounted assets',async()=>{
 let decodes=0;
 const cache=new WorldArtCache(async key=>({key,n:++decodes}),key=>key==='scene'?2:1,3,2);
 await cache.get('first');await cache.get('second');await cache.get('first');await cache.get('third');
 assert.equal(cache.peek('second'),undefined);
 const off=cache.watch('first',()=>{}),hide=cache.watch('first',()=>{}),close=cache.watch('scene',()=>{});
 await cache.get('scene');
 assert.equal(cache.peek('third'),undefined);
 const exit=cache.watch('sheet',()=>{});
 await cache.get('sheet');
 off();
 for(const key of ['first','scene','sheet'])assert.ok(cache.peek(key));
 assert.equal(decodes,5);
 hide();
 assert.equal(cache.peek('first'),undefined);
 close();exit();
 await cache.get('fourth');
 assert.equal(cache.peek('scene'),undefined);
});

test('failed downloads recover on a later visit, while known malformed art does not loop',async t=>{
 let now=1,tries=0;
 t.mock.method(Date,'now',()=>now);
 const cache=new WorldArtCache<{id:string}>(async id=>{
  if(++tries===1)throw new Error('offline');
  return id==='bad'?'invalid':{id};
 },()=>1);
 assert.equal(await cache.get('retry'),'unavailable');
 assert.equal(await cache.get('retry'),'unavailable');
 assert.equal(tries,1);
 assert.equal(await cache.get('bad'),'invalid');
 now+=31_000;
 assert.deepEqual(await cache.get('retry'),{id:'retry'});
 assert.equal(await cache.get('bad'),'invalid');
 assert.equal(tries,3);
});

test('a local network failure cannot remove a shared painting from everyone’s library',async t=>{
 const actions:string[]=[];
 t.mock.method(globalThis,'fetch',async(_url:string,init:RequestInit)=>{
  actions.push(JSON.parse(String(init.body)).action);
  return Response.json({art:{scene:{kind:'curated',key:'reach'},creatures:{Wolf:{kind:'painted',id:'a'.repeat(32),fallback:'wolf'}}}});
 });
 // No browser image decoder is available in the test process.
 const result=await requestWorldArt({paint:false,personality:'steady',brief:'Wolf',story:{
  world:'Fen',title:'The Fen',biome:'ruins',locations:['Gate'],timeline:'At dusk',synopsis:'Cross the fen.',
 }});
 assert.equal(result.art.creatures.Wolf.kind,'curated');
 assert.match(result.note??'',/could not be loaded/);
 assert.deepEqual(actions,['prepare']);
});
