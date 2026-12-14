import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Miniflare,createFetchMock} from 'miniflare';
import {readFileSync} from 'node:fs';
import {creationFixture} from '../game/creation.ts';
import {gameMasterProfile} from '../game/game-master.ts';
import type {CreationRequest,StoryBlueprint} from '../game/creation.ts';
type RouteResult={configured:Record<string,boolean>;passwordRequired:boolean;unlocked:boolean;code?:string;source?:string;story:StoryBlueprint};

test('password-free creation reaches the provider; device opt-out, origin, voice and cache boundaries remain enforced',async()=>{
 const bundle=await build({stdin:{contents:`
  import {POST as create} from './app/api/quest/create/route.ts';
  import {GET as live} from './app/api/quest/live/route.ts';
  import {GET,POST} from './app/api/ai/access/route.ts';
  import {GET as usage} from './app/api/ai/usage/route.ts';
  export default {fetch(request){const path=new URL(request.url).pathname;return path==='/api/ai/usage'?usage(request):path==='/api/ai/access'?(request.method==='GET'?GET(request):POST(request)):path==='/api/quest/live'?live(request):create(request)}};
 `,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'browser',external:['cloudflare:workers']});
 const input:CreationRequest={action:'story',scope:'open-creator',requestId:'one',enabled:true,prompt:'A library at the edge of the stars.',message:'',narrator:gameMasterProfile('steady'),traits:{},history:[]};
 const fixture=creationFixture(input),mock=createFetchMock();mock.disableNetConnect();
 mock.get('https://api.openai.com').intercept({path:'/v1/responses',method:'POST',headers:{authorization:'Bearer mock-open-key'}}).reply(200,JSON.stringify({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({reply:'A realm among the stars.',story:fixture.story})}]}],usage:{input_tokens:200,output_tokens:300}}));
 const mf=new Miniflare({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-05-15',fetchMock:mock,d1Databases:['DB'],bindings:{OPENAI_API_KEY:'mock-open-key',AI_MODE:'openai',AI_ENABLE_PAID:'I_ACCEPT_SMALL_API_CHARGES',AI_ENABLE_AUDIO:'I_ACCEPT_PAID_AUDIO',AI_ACCESS_PASSWORD_HASH:'unused-legacy-hash'}});
 try{
  const db=await mf.getD1Database('DB');
  // Open mode does not even need the legacy session tables.
  for(const file of ['0000_wealthy_ben_grimm.sql','0001_ai_ledger.sql'])for(const sql of readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8').split(';').map(x=>x.replace('--> statement-breakpoint','').trim()).filter(Boolean))await db.prepare(sql).run();
  const post=(path:string,data:unknown,cookie?:string,origin='http://localhost')=>mf.dispatchFetch('http://localhost'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(data)});
  const status=await(await mf.dispatchFetch('http://localhost/api/ai/access')).json() as RouteResult;
  assert.deepEqual(status.configured,{adventures:true,voice:true,speech:true,portraits:false,worldArt:false,effects:false});
  assert.equal(status.passwordRequired,false);assert.equal(status.unlocked,true);assert.ok(!JSON.stringify(status).includes('mock-open-key'));
  assert.equal((await mf.dispatchFetch('http://localhost/api/quest/live')).status,200);
  const upgrade=await mf.dispatchFetch('http://localhost/api/quest/live',{headers:{Origin:'http://localhost',Upgrade:'websocket'}});
  assert.equal(upgrade.status,101);upgrade.webSocket!.accept();upgrade.webSocket!.close(1000);
  const disable=await post('/api/ai/access',{action:'disable'}),cookie=disable.headers.get('set-cookie')!.split(';')[0];
  const disabled=await disable.json() as RouteResult;
  assert.equal(disabled.unlocked,false);assert.deepEqual(disabled.configured,status.configured);
  assert.equal((await(await mf.dispatchFetch('http://localhost/api/ai/access',{headers:{Cookie:cookie}})).json() as RouteResult).unlocked,false);
  const blocked=await post('/api/quest/create',input,cookie);assert.equal(blocked.status,403);assert.equal((await blocked.json() as RouteResult).code,'AI_DISABLED');
  assert.equal((await mf.dispatchFetch('http://localhost/api/quest/live',{headers:{Cookie:cookie}})).status,403);
  assert.equal((await post('/api/quest/create',input,undefined,'https://other.example')).status,403);
  assert.equal((await post('/api/ai/access',{action:'enable'},cookie,'https://other.example')).status,403);
  assert.equal((await(await post('/api/quest/create',{...input,enabled:false})).json() as RouteResult).source,'fixture');
  assert.equal(await db.prepare('SELECT payload FROM ai_ledger').first(),null);
  const enable=await post('/api/ai/access',{action:'enable'},cookie),onCookie=enable.headers.get('set-cookie')!.split(';')[0];
  assert.equal((await enable.json() as RouteResult).unlocked,true);
  const url='http://localhost/api/ai/usage',handshake=await mf.dispatchFetch(url);
  assert.deepEqual(await handshake.json(),{needsCookie:true});
  const guest=handshake.headers.get('set-cookie')!.split(';')[0];
  const response=await post('/api/quest/create',input,onCookie+'; '+guest);assert.equal(response.status,200);const result=await response.json() as RouteResult;assert.equal(result.source,'openai');assert.equal(result.story.world,fixture.story!.world);
  assert.deepEqual(await(await post('/api/quest/create',input)).json(),result);
  const stored=await db.prepare('SELECT payload FROM ai_ledger').first<{payload:string}>();assert.ok(stored);
  const ledger=JSON.parse(stored.payload);
  assert.equal(Object.keys(ledger.entries).length,1);assert.ok((Object.values(ledger.entries)[0] as {reserved:number}).reserved>0);
  const usage=await mf.dispatchFetch(url,{headers:{Cookie:guest}});
  assert.equal(usage.headers.get('cache-control'),'no-store, private');
  const snapshot=await usage.json() as {asOf:number};
  assert.ok(Number.isSafeInteger(snapshot.asOf));
  assert.deepEqual(snapshot,{asOf:snapshot.asOf,available:true,openai:{used:350,held:0,limit:5000000},fal:{used:0,held:0,limit:2000000},
   shared:{day:{used:350,held:0,limit:1000000},month:{used:350,held:0,limit:4000000}}});
  const other=await mf.dispatchFetch(url+'?payer='+guest.split('=')[1],{headers:{Cookie:'painted-realms-player='+'0'.repeat(32)}});
  assert.equal((await other.json() as {openai:{used:number}}).openai.used,0);
  assert.deepEqual(await db.prepare('SELECT payload FROM ai_ledger').first(),stored);
  mock.assertNoPendingInterceptors();
 }finally{await mf.dispose();}
});
