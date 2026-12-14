import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Miniflare,createFetchMock} from 'miniflare';
import {readFileSync,readdirSync} from 'node:fs';
import {chooseWorldTheme} from '../game/world-theme.ts';

const story={title:'The Glass Harbour',synopsis:'A harbour of glass towers where the tide sings.',timeline:'After the storm',world:'Veyra',
 locations:['The Bellhouse','Glass Docks'],biome:'coast',encounters:[{chapter:1,enemies:[{name:'Glass Wolf',art:'wolf',role:'melee'}],event:null}]};
type Status={worldArtEnabled:boolean;worldArtAvailable:boolean;worldImagesPerDay:number|null};
type Result={art:{scene:{kind:string;id?:string};creatures:Record<string,{kind:string}>;sheet?:string};painted:number;reused:number};

test('the world-art route chooses for free, paints only with World art switched on, and the library survives',async()=>{
 const bundle=await build({stdin:{contents:`import {POST} from './app/api/ai/world-art/route.ts';import {POST as access,GET as status} from './app/api/ai/access/route.ts';
  export default {fetch(request){const path=new URL(request.url).pathname;return path==='/api/ai/access'?(request.method==='GET'?status(request):access(request)):POST(request)}};`,resolveDir:process.cwd()},
  bundle:true,write:false,format:'esm',platform:'browser',external:['cloudflare:workers']});
 const mock=createFetchMock();mock.disableNetConnect();
 let painted=0;
 mock.get('https://fal.run').intercept({path:'/fal-ai/flux-lora',method:'POST',headers:{authorization:'Key fal-worker-only'}})
  .reply(200,()=>JSON.stringify({images:[{url:`https://v3.fal.media/files/w${++painted}.jpg`}],has_nsfw_concepts:[false]})).times(5);
 for(const n of [1,2,3,4,5])mock.get('https://v3.fal.media').intercept({path:`/files/w${n}.jpg`}).reply(200,new Uint8Array([255,216,255,n]),{headers:{'content-type':'image/jpeg'}});
 const bindings={FAL_KEY:'fal-worker-only',FAL_LORA_URL:'https://v3b.fal.media/files/b/x/pytorch_lora_weights.safetensors',AI_ENABLE_IMAGES:'I_ACCEPT_PAID_IMAGES'};
 const mf=new Miniflare({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-05-15',fetchMock:mock,d1Databases:['DB'],bindings});
 try{
  const db=await mf.getD1Database('DB');
  for(const file of readdirSync(new URL('../drizzle/',import.meta.url)).filter(f=>f.endsWith('.sql')).sort())
   for(const sql of readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8').split(';').map(x=>x.replace(/--> statement-breakpoint/g,'').trim()).filter(Boolean))await db.prepare(sql).run();
  const post=(body:unknown,cookie?:string)=>mf.dispatchFetch('http://localhost/api/ai/world-art',{method:'POST',headers:{Origin:'http://localhost','Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)});
  const prepare=(requestId:string,cookie?:string)=>post({action:'prepare',brief:'A coastal city of glass towers called Veyra',story,personality:'compassionate',generate:true,requestId},cookie);

  // World art is off until a player switches it on: the same request only chooses.
  const before=await(await mf.dispatchFetch('http://localhost/api/ai/access')).json() as Status;
  assert.deepEqual([before.worldArtEnabled,before.worldArtAvailable,before.worldImagesPerDay],[false,false,null]);
  const chosen=await prepare('world-worker-1');assert.equal(chosen.status,200);
  const free=await chosen.json() as Result;assert.equal(free.art.scene.kind,'curated');assert.equal(free.painted,0);assert.equal(painted,0);

  const on=await mf.dispatchFetch('http://localhost/api/ai/access',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'feature',feature:'world',enabled:true})});
  const cookie=on.headers.get('set-cookie')!.split(';')[0],state=await on.json() as Status;
  assert.deepEqual([state.worldArtEnabled,state.worldArtAvailable],[true,true]);
  // AI switched off on the device still wins.
  const offDevice=await(await prepare('world-worker-2',`${cookie}; painted-realms-ai-preference=off`)).json() as Result;assert.equal(offDevice.painted,0);

  // Independent requests through the Worker share D1, not an in-process map.
  const [result,other]=(await Promise.all(['world-worker-3','world-worker-concurrent'].map(async id=>
   (await prepare(id,cookie)).json() as Promise<Result>))).sort((a,b)=>b.painted-a.painted);
  assert.equal(painted,2);assert.equal(other.reused,2);assert.equal(other.painted,0);
  assert.deepEqual(other.art,result.art);
  assert.equal(await db.prepare("SELECT COUNT(*) AS n FROM world_assets WHERE use_count=2 AND last_used>=created_at").first('n'),2);
  assert.equal(result.painted,2,'the scene and the one creature');assert.equal(result.art.scene.kind,'painted');assert.equal(result.art.creatures['Glass Wolf'].kind,'painted');
  const rows=await db.prepare('SELECT kind, status, personality FROM world_assets ORDER BY kind').all<{kind:string;status:string;personality:string}>();
  assert.deepEqual(rows.results,[{kind:'creature',status:'ready',personality:'compassionate'},{kind:'scene',status:'ready',personality:'compassionate'}]);

  // The next player's world like it is chosen from the library, painting nothing, even with World art off.
  const reused=await(await prepare('world-worker-4')).json() as Result;
  assert.equal(reused.reused,2);assert.equal(reused.painted,0);assert.deepEqual(reused.art,result.art);

  // Keep names and setting constant so only the art direction distinguishes
  // the new sheet, landscape and creature from their original counterparts.
  const themed={action:'prepare',brief:'A coastal city of glass towers called Veyra',
   story:{...story,visualTheme:chooseWorldTheme('Candy-themed world')},personality:'compassionate',generate:true};
  const candy=await(await post({...themed,requestId:'worker-candy-1'},cookie)).json() as Result;
  assert.equal(candy.painted,3);
  assert.ok(candy.art.sheet);assert.notEqual(candy.art.sheet,candy.art.scene.id);
  const cached=await(await post({...themed,requestId:'worker-candy-2'})).json() as Result;
  assert.equal(cached.reused,3);assert.deepEqual(cached.art,candy.art);

  // A browser whose style check failed takes the painting out of the library.
  const reject=await post({action:'reject',id:result.art.scene.id});assert.equal(reject.status,200);assert.deepEqual(await reject.json(),{rejected:true});
  const after=await(await prepare('world-worker-5')).json() as Result;assert.equal(after.art.scene.kind,'curated');
  assert.equal((await post({action:'prepare',brief:'x',story:{...story,biome:'moon'},personality:'steady',generate:false,requestId:'world-worker-6'})).status,400);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM world_paint_jobs WHERE image_id=?').bind(result.art.scene.id!).first('n'),0);
  mock.assertNoPendingInterceptors();
 }finally{await mf.dispose();}
});
