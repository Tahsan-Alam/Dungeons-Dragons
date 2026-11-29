import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Miniflare,createFetchMock} from 'miniflare';
import {readFileSync} from 'node:fs';

const input={scope:'route-area',enabled:true,prompt:'A wooden chest creaks open.',duration:3};
const bundle=()=>build({stdin:{contents:`import {POST} from './app/api/audio/effects/route.ts';export default {fetch:POST};`,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'browser',external:['cloudflare:workers']});

test('fal route uses D1 reservations and device access without requiring OpenAI credentials',async()=>{
 const code=await bundle(),mock=createFetchMock();mock.disableNetConnect();
 mock.get('https://fal.run').intercept({path:'/fal-ai/mmaudio-v2/text-to-audio',method:'POST',headers:{authorization:'Key worker-fal-key'}})
  .reply(200,JSON.stringify({audio:{url:'https://v3.fal.media/files/test/chest.flac',content_type:'audio/flac'}}),{headers:{'x-fal-request-id':'mock-fal-request'}});
 const mf=new Miniflare({modules:true,script:code.outputFiles[0].text,compatibilityDate:'2026-05-15',fetchMock:mock,d1Databases:['DB'],
  bindings:{FAL_KEY:'worker-fal-key',FAL_MODE:'mmaudio',FAL_ENABLE_PAID:'I_ACCEPT_FAL_CHARGES',AI_MODE:'fixture'}});
 try {
  const db=await mf.getD1Database('DB');
  for(const file of ['0000_wealthy_ben_grimm.sql','0001_ai_ledger.sql'])
   for(const sql of readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8').split(';').map(x=>x.replace('--> statement-breakpoint','').trim()).filter(Boolean))await db.prepare(sql).run();
  const post=(data:unknown,origin='http://localhost',cookie='')=>mf.dispatchFetch('http://localhost/api/audio/effects',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,Cookie:cookie},body:JSON.stringify(data)});
  assert.equal((await post(input,'https://other.example')).status,403);
  assert.equal((await post({...input,duration:31})).status,400);
  const disabled=await post(input,'http://localhost','painted-realms-ai-preference=off');
  assert.equal(disabled.status,403);assert.equal((await disabled.json() as {code:string}).code,'AI_DISABLED');
  const fixture=await post({...input,enabled:false});assert.equal((await fixture.json() as {source:string}).source,'fixture');
  assert.equal(await db.prepare('SELECT payload FROM ai_ledger').first(),null);
  const generated=await post(input);assert.equal(generated.status,200,JSON.stringify(await db.prepare('SELECT payload FROM ai_ledger').first()));
  const clip=await generated.json() as {source:string;requestId:string};
  assert.equal(clip.source,'fal');assert.equal(clip.requestId,'mock-fal-request');assert.ok(!JSON.stringify(clip).includes('worker-fal-key'));
  assert.deepEqual(await(await post(input)).json(),clip);
  const ledger=JSON.parse((await db.prepare('SELECT payload FROM ai_ledger').first<{payload:string}>())!.payload);
  assert.equal(Object.keys(ledger.entries).length,1);assert.equal((Object.values(ledger.entries)[0] as {reserved:number}).reserved,6000);
  mock.assertNoPendingInterceptors();
 }finally{await mf.dispose();}
});

test('fal route is fixture-only unless separately enabled, and requires durable storage for paid work',async()=>{
 const code=await bundle();
 const configurations:Record<string,string>[]=[{},{FAL_KEY:'unused-key'},{FAL_KEY:'unused-key',FAL_MODE:'mmaudio',FAL_ENABLE_PAID:'I_ACCEPT_FAL_CHARGES'}];
 for(const extra of configurations){
  const mock=createFetchMock();mock.disableNetConnect();
  const mf=new Miniflare({modules:true,script:code.outputFiles[0].text,compatibilityDate:'2026-05-15',fetchMock:mock,bindings:extra});
  try {
   const post=(data:unknown)=>mf.dispatchFetch('http://localhost/api/audio/effects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
   assert.equal((await(await post({...input,enabled:false})).json() as {source:string}).source,'fixture');
   assert.equal((await post(input)).status,503);
  }finally{await mf.dispose();}
 }
});
