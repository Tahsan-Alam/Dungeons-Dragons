import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Miniflare,createFetchMock} from 'miniflare';
import {readFileSync,readdirSync} from 'node:fs';
import {sfxDigest} from './sfx-service.ts';

async function prepareAudioDatabase(mf:Miniflare){
 const db=await mf.getD1Database('DB');
 for(const name of readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort()){
  const statements=readFileSync('drizzle/'+name,'utf8').split(';').map(s=>s.replace('--> statement-breakpoint','').trim()).filter(Boolean);
  for(const sql of statements)await db.prepare(sql).run();
 }
 return db;
}

test('the sound settings and chapter endpoint require the hosted audio bucket for live effects',async()=>{
 const hosting=JSON.parse(readFileSync('.openai/hosting.json','utf8'));
 assert.equal(hosting.r2,'SFX_BUCKET');
 const bundle=await build({stdin:{contents:`
 import {GET as status} from './app/api/ai/access/route.ts';
 import {GET as capabilities} from './app/api/audio/prepare/route.ts';
 export default {fetch(request){return new URL(request.url).pathname==='/api/ai/access'?status(request):capabilities()}};
 `,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'browser',external:['cloudflare:workers']});
 for(const hasBucket of [false,true]){
  const mock=createFetchMock();mock.disableNetConnect();
  const mf=new Miniflare({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-05-15',fetchMock:mock,d1Databases:[hosting.d1],r2Buckets:hasBucket?[hosting.r2]:[],
   bindings:{FAL_KEY:'worker-sfx-test',FAL_MODE:'mmaudio',FAL_ENABLE_PAID:'I_ACCEPT_FAL_CHARGES'}});
  try{
   await prepareAudioDatabase(mf);
   const access=await mf.dispatchFetch('http://localhost/api/ai/access');
   assert.equal(access.status,200);
   assert.equal((await access.json() as {configured:{effects:boolean}}).configured.effects,hasBucket);
   const prepare=await mf.dispatchFetch('http://localhost/api/audio/prepare');
   assert.deepEqual(await prepare.json(),{available:hasBucket,fixture:false});
  }finally{await mf.dispose();}
 }
});

test('chapter API validates room seats, restricts creation to host, persists jobs/assets and serves immutable audio without keys',async()=>{
 const bundle=await build({stdin:{contents:`
 import {POST as prepare,GET as capabilities} from './app/api/audio/prepare/route.ts';
 import {GET as clip} from './app/api/audio/clips/[id]/route.ts';
 import {POST as create} from './app/api/rooms/route.ts';
 import {POST as join} from './app/api/rooms/join/route.ts';
 import {POST as command} from './app/api/rooms/[code]/route.ts';
 export default {fetch(request){const path=new URL(request.url).pathname;
 if(path==='/api/audio/prepare')return request.method==='GET'?capabilities():prepare(request);
 if(path.startsWith('/api/audio/clips/'))return clip(request,{params:Promise.resolve({id:path.split('/').at(-1)})});
 if(path==='/api/rooms')return create(request);if(path==='/api/rooms/join')return join(request);
 return command(request,{params:Promise.resolve({code:path.split('/').at(-1)})});}};
 `,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'browser',external:['cloudflare:workers']});
 const mock=createFetchMock();mock.disableNetConnect();let submits=0;
 mock.get('https://queue.fal.run').intercept({path:'/fal-ai/mmaudio-v2/text-to-audio',method:'POST',headers:{authorization:'Key worker-sfx-test'}})
 .reply(()=>{const id='job-'+(++submits);return {statusCode:200,data:JSON.stringify({request_id:id,status_url:'https://queue.fal.run/fal-ai/mmaudio-v2/requests/'+id+'/status',response_url:'https://queue.fal.run/fal-ai/mmaudio-v2/requests/'+id})};}).persist();
 mock.get('https://queue.fal.run').intercept({path:/\/status$/,method:'GET'}).reply(200,JSON.stringify({status:'COMPLETED'})).persist();
 mock.get('https://queue.fal.run').intercept({path:/\/requests\/job-\d+$/,method:'GET'}).reply(200,JSON.stringify({audio:{url:'https://v3.fal.media/files/mock.mp3'}})).persist();
 const audio=readFileSync('public/audio/sfx/hit-1.mp3');
 mock.get('https://v3.fal.media').intercept({path:'/files/mock.mp3',method:'GET'}).reply(200,audio,{headers:{'content-type':'audio/mpeg'}}).persist();
 const mf=new Miniflare({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-05-15',fetchMock:mock,d1Databases:['DB'],r2Buckets:['SFX_BUCKET'],bindings:{FAL_KEY:'worker-sfx-test',FAL_MODE:'mmaudio',FAL_ENABLE_PAID:'I_ACCEPT_FAL_CHARGES',AI_MODE:'fixture'}});
 type RoomReply={room:{code:string;version:number};session:{token:string}};
 try{
  const db=await prepareAudioDatabase(mf);
  const post=(path:string,body:unknown,token?:string,origin='http://localhost',cookie='')=>mf.dispatchFetch('http://localhost'+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,Cookie:cookie,...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
  const host=await(await post('/api/rooms',{name:'Host',heroClass:'knight',options:{rules:'simple',biome:'woodland',seed:'sfx-worker',narrator:'warm',companions:0}})).json() as RoomReply;
  const member=await(await post('/api/rooms/join',{code:host.room.code,name:'Friend',heroClass:'mage'})).json() as RoomReply;
  const path='/api/rooms/'+host.room.code;
  const readyMember=await(await post(path,{requestId:'member-ready',version:member.room.version,command:{type:'ready',ready:true}},member.session.token)).json() as RoomReply;
  const readyHost=await(await post(path,{requestId:'host-ready',version:readyMember.room.version,command:{type:'ready',ready:true}},host.session.token)).json() as RoomReply;
  const started=await post(path,{requestId:'start-audio',version:readyHost.room.version,command:{type:'start'}},host.session.token);assert.equal(started.status,200);
  const input={room:host.room.code,generate:true,recipe:{arbitrary:'untrusted'}};
  assert.equal((await post('/api/audio/prepare',input)).status,401);
  assert.equal((await post('/api/audio/prepare',input,member.session.token)).status,403);
  assert.equal((await post('/api/audio/prepare',input,host.session.token,'https://other.example')).status,403);
  assert.equal((await post('/api/audio/prepare',input,host.session.token,'http://localhost','painted-realms-ai-preference=off')).status,403);
  assert.equal(submits,0);
  const prepared=await post('/api/audio/prepare',input,host.session.token);assert.equal(prepared.status,200);const manifest=await prepared.json() as {id:string;state:string;clips:Record<string,string>};
  assert.equal(submits,2);assert.equal(manifest.state,'preparing');assert.ok(!JSON.stringify(manifest).includes('worker-sfx-test'));
  const ledger=await db.prepare('SELECT payload FROM ai_ledger WHERE id=1').first<{payload:string}>();
  const receipts=Object.values(JSON.parse(ledger!.payload).entries) as {payer:string}[];
  assert.equal(receipts.length,2);
  for(const receipt of receipts)assert.match(receipt.payer,/^fal:[a-f0-9]{32}$/);
  // A party member can finish already submitted work without initiating new jobs.
  await db.prepare('UPDATE sfx_assets SET poll_after=0').run();
  const shared=await(await post('/api/audio/prepare',{room:host.room.code,generate:false},member.session.token)).json() as typeof manifest;
  assert.equal(shared.id,manifest.id);assert.equal(submits,2);assert.ok(Object.keys(shared.clips).length>0);
  const url=Object.values(shared.clips)[0],response=await mf.dispatchFetch('http://localhost'+url);
  assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'audio/mpeg');assert.match(response.headers.get('cache-control')!,/immutable/);
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()),new Uint8Array(audio));
  assert.equal((await mf.dispatchFetch('http://localhost/api/audio/clips/'+await sfxDigest('missing'))).status,404);
 }finally{await mf.dispose();}
});

test('fixture preparation works without credentials, database or object storage and has no network access',async()=>{
 const bundle=await build({stdin:{contents:`import {POST} from './app/api/audio/prepare/route.ts';export default {fetch:POST};`,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'browser',external:['cloudflare:workers']});
 const mock=createFetchMock();mock.disableNetConnect();
 const mf=new Miniflare({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-05-15',fetchMock:mock});
 try{
  const response=await mf.dispatchFetch('http://localhost/api/audio/prepare',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({adventure:'a'.repeat(8)+'-'+'b'.repeat(4)+'-cccc-dddd-'+'e'.repeat(12),generate:true,recipe:{biome:'woodland',classes:['knight'],voices:['v-imp'],chapter:0,seed:'fixture'}})});
  assert.equal(response.status,200);assert.equal((await response.json() as {source:string}).source,'fixture');
 }finally{await mf.dispose();}
});
