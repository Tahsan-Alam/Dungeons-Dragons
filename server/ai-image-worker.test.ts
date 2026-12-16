import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Miniflare,createFetchMock} from 'miniflare';
import {readFileSync,readdirSync} from 'node:fs';
import {paintingReferences} from '../scripts/painting-references.mjs';

async function migrate(mf:Miniflare){
 const db=await mf.getD1Database('DB');
 for(const file of readdirSync(new URL('../drizzle/',import.meta.url)).filter(f=>f.endsWith('.sql')).sort())
  for(const sql of readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8').split(';').map(x=>x.replace(/--> statement-breakpoint/g,'').trim()).filter(Boolean))await db.prepare(sql).run();
}

test('the Worker submits the OpenAI style sample and serves a saved portrait after painting is disabled',async()=>{
 const bundle=await build({stdin:{contents:`
  import {POST} from './app/api/ai/paint/route.ts';
  import {GET} from './app/api/ai/image/[id]/route.ts';
  import {GET as status} from './app/api/ai/access/route.ts';
  export default {fetch(r){
   const path=new URL(r.url).pathname;
   if(path==='/api/ai/access')return status(r);
   return r.method==='POST'?POST(r):GET(r,{params:Promise.resolve({id:path.split('/').pop()})});
  }};`,resolveDir:process.cwd()},define:{__PAINT_STYLES__:JSON.stringify(await paintingReferences())},
  bundle:true,write:false,format:'esm',platform:'browser',external:['cloudflare:workers']});
 const mock=createFetchMock();mock.disableNetConnect();
 const openai=mock.get('https://api.openai.com');
 openai.intercept({path:'/v1/moderations',method:'POST'}).reply(200,JSON.stringify({results:[{flagged:false}]})).persist();
 openai.intercept({path:'/v1/images/edits',method:'POST',headers:{authorization:'Bearer only-for-tests','content-type':/^multipart\/form-data; boundary=/}})
  .reply(200,JSON.stringify({data:[{b64_json:'/9j/AAH/2Q=='}]})).times(6);
 const bindings={AI_MODE:'openai',AI_ENABLE_PAID:'I_ACCEPT_SMALL_API_CHARGES',OPENAI_API_KEY:'only-for-tests',AI_ENABLE_IMAGES:'I_ACCEPT_PAID_IMAGES',
  AI_CAMPAIGN_MICRO_USD:'2000000',AI_DAY_MICRO_USD:'8000000',AI_MONTH_MICRO_USD:'25000000'};
 const mf=new Miniflare({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-05-15',fetchMock:mock,d1Databases:['DB'],bindings});
 try{
  await migrate(mf);
  const status=await mf.dispatchFetch('http://localhost/api/ai/access');
  const cookie=status.headers.get('set-cookie')!.split(';')[0];
  const access=await status.json() as {imageProvider:string;imagesAvailable:boolean;imagesPerDay:number|null};
  assert.equal(access.imagesPerDay,null);
  assert.equal(access.imageProvider,'openai');assert.equal(access.imagesAvailable,true);
  const post=(i=1)=>mf.dispatchFetch('http://localhost/api/ai/paint',{method:'POST',headers:{'Content-Type':'application/json',cookie},
   body:JSON.stringify(i===1?{kind:'master',requestId:'master-test',description:'A turquoise spirit with three eyes'}:
    {...paint,description:'A young guy that looks like a hairless cat',requestId:'hero-test-'+i})});
  const first=await post();
  assert.equal(first.status,200);
  const result=await first.json() as {images:string[]};
  assert.deepEqual(await (await post()).json(),result);
  for(let i=2;i<=5;i++)assert.equal((await post(i)).status,200);
  const db=await mf.getD1Database('DB');
  const row=await db.prepare('SELECT payload FROM ai_ledger WHERE id=1').first<{payload:string}>();
  const receipts=Object.values(JSON.parse(row!.payload).entries) as {payer:string;reserved:number}[];
  assert.equal(receipts.length,5);
  assert.equal(new Set(receipts.map(r=>r.payer)).size,1);
  assert.match(receipts[0].payer,/^openai:[a-f0-9]{32}$/);
  assert.equal(receipts.reduce((total,r)=>total+r.reserved,0),200_000);
  // Simulate prior usage worth 119 more portraits. The 125th fits exactly,
  // the 126th must be blocked before submission, and reuse is still free.
  const ledger=JSON.parse(row!.payload);
  ledger.entries.prior={...receipts[0],reserved:119*40_000,campaign:'other-adventure'};
  await db.prepare('UPDATE ai_ledger SET payload=? WHERE id=1').bind(JSON.stringify(ledger)).run();
  assert.equal((await post(125)).status,200);
  const over=await post(126);
  assert.equal((await over.json() as {code:string}).code,'PAINT_ALLOWANCE');
  assert.deepEqual(await (await post()).json(),result);
  const stored=await mf.dispatchFetch('http://localhost/api/ai/image/'+result.images[0],{headers:{Cookie:'painted-realms-ai-paint=off'}});
  assert.equal(stored.status,200);assert.equal(stored.headers.get('content-type'),'image/jpeg');
 }finally{await mf.dispose()}
});

const paint={kind:'hero',heroClass:'ranger',description:'an old sea captain with a parrot',requestId:'paint-worker-1'};
test('the paint route keeps to the switch, the daily allowance and serves stored pictures',async()=>{
 const bundle=await build({stdin:{contents:`import {POST} from './app/api/ai/paint/route.ts';import {GET} from './app/api/ai/image/[id]/route.ts';
  import {POST as changeAccess} from './app/api/ai/access/route.ts';
  export default {fetch(request){const path=new URL(request.url).pathname;if(path==='/api/ai/access')return changeAccess(request);const m=path.match(/^\\/api\\/ai\\/image\\/([^/]+)$/);return m?GET(request,{params:Promise.resolve({id:m[1]})}):POST(request)}};`,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'browser',external:['cloudflare:workers']});
 const mock=createFetchMock();mock.disableNetConnect();
 const reply=()=>JSON.stringify({images:[{url:'https://v3.fal.media/files/one.jpg'}],has_nsfw_concepts:[false]});
 mock.get('https://fal.run').intercept({path:'/fal-ai/flux-lora',method:'POST',headers:{authorization:'Key fal-worker-only'}}).reply(200,reply()).times(4);
 mock.get('https://v3.fal.media').intercept({path:'/files/one.jpg'}).reply(200,new Uint8Array([255,216,255,1]),{headers:{'content-type':'image/jpeg'}}).times(4);
 const bindings={AI_IMAGES_PER_PLAYER_DAY:'4',FAL_KEY:'fal-worker-only',FAL_LORA_URL:'https://v3b.fal.media/files/b/x/pytorch_lora_weights.safetensors',AI_ENABLE_IMAGES:'I_ACCEPT_PAID_IMAGES'};
 const mf=new Miniflare({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-05-15',fetchMock:mock,d1Databases:['DB'],bindings});
 try{
  await migrate(mf);
  const post=(body:unknown,cookie?:string)=>mf.dispatchFetch('http://localhost/api/ai/paint',{method:'POST',headers:{Origin:'http://localhost','Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)});
  assert.equal((await post({...paint,description:'x'.repeat(3001)})).status,400);
  assert.equal((await post({...paint,kind:'master',description:'x'.repeat(3001)})).status,400);
  assert.equal((await post({...paint,description:''})).status,400);
  const off=await post(paint,'painted-realms-ai-preference=off');assert.equal(off.status,403);
  const paintPreference=(enabled:boolean,cookie?:string)=>mf.dispatchFetch('http://localhost/api/ai/access',{method:'POST',headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify({action:'feature',feature:'paint',enabled})});
  const paintOff=await paintPreference(false);assert.equal(paintOff.status,200);
  const paintCookie=paintOff.headers.get('set-cookie')!.split(';')[0];
  const state=await paintOff.json() as {imagesAvailable:boolean;voiceEnabled:boolean;available:boolean};
  assert.deepEqual([state.imagesAvailable,state.voiceEnabled,state.available],[false,true,true]);
  const optedOut=await post(paint,paintCookie);assert.equal(optedOut.status,403);
  assert.equal((await optedOut.json() as {code:string}).code,'AI_PAINT_DISABLED');
  const paintOn=await paintPreference(true,paintCookie);
  assert.equal(paintOn.status,200);
  const restoredCookie=paintOn.headers.get('set-cookie')!.split(';')[0];
  assert.equal((await paintOn.json() as {imagesAvailable:boolean}).imagesAvailable,true);
  const first=await post(paint,restoredCookie);assert.equal(first.status,200);const {images}=await first.json() as {images:string[]};assert.equal(images.length,1);
  const picture=await mf.dispatchFetch(`http://localhost/api/ai/image/${images[0]}`,{headers:{Cookie:paintCookie}});
  assert.equal(picture.status,200);assert.equal(picture.headers.get('content-type'),'image/jpeg');assert.match(picture.headers.get('cache-control')??'',/immutable/);
  assert.deepEqual([...new Uint8Array(await picture.arrayBuffer())],[255,216,255,1]);
  assert.equal((await mf.dispatchFetch(`http://localhost/api/ai/image/${'0'.repeat(32)}`)).status,404);
  assert.equal((await mf.dispatchFetch('http://localhost/api/ai/image/not-an-id')).status,404);
  // An explicit extra limit still applies to heroes and Game Masters together.
  for(const id of ['paint-worker-2','paint-worker-3','paint-worker-4'])assert.equal((await post({...paint,requestId:id})).status,200);
  const fifth=await post({...paint,requestId:'paint-worker-5'});assert.equal(fifth.status,429);assert.equal((await fifth.json() as {code?:string}).code,'PAINT_DAILY_LIMIT');
  assert.equal((await post({...paint,kind:'gm',requestId:'paint-worker-6'})).status,400);
  mock.assertNoPendingInterceptors();
 }finally{await mf.dispose();}
});

test('an unconfigured server refuses to paint',async()=>{
 const bundle=await build({stdin:{contents:`import {POST} from './app/api/ai/paint/route.ts';export default {fetch:POST};`,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'browser',external:['cloudflare:workers']});
 const mock=createFetchMock();mock.disableNetConnect();
 const mf=new Miniflare({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-05-15',fetchMock:mock,d1Databases:['DB']});
 try{
  await migrate(mf);
  const response=await mf.dispatchFetch('http://localhost/api/ai/paint',{method:'POST',headers:{Origin:'http://localhost','Content-Type':'application/json'},body:JSON.stringify(paint)});
  assert.equal(response.status,503);assert.equal((await response.json() as {code?:string}).code,'PAINT_UNAVAILABLE');
 }finally{await mf.dispose();}
});
