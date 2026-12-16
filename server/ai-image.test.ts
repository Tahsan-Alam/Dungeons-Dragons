import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BudgetLedger,MemoryLedger} from './ai-ledger.ts';
import {MemoryImageStore,heroPaintPrompt,imageProvider,imagesConfigured,imagesPerPlayerDay,paintPicture,parsePaintRequest,type HeroPaintRequest} from './ai-image.ts';
import {paintingReferences} from '../scripts/painting-references.mjs';
import sharp from 'sharp';

const env={FAL_KEY:'fal-test-only',FAL_LORA_URL:'https://v3b.fal.media/files/b/lora/pytorch_lora_weights.safetensors',AI_ENABLE_IMAGES:'I_ACCEPT_PAID_IMAGES'};
const request:HeroPaintRequest={kind:'hero',heroClass:'ranger',description:'a retired lighthouse keeper with a lantern',requestId:'paint-0001'};
const jpeg=(n:number)=>new Uint8Array([0xff,0xd8,0xff,n,1,2,3]);

const openai={AI_ENABLE_IMAGES:'I_ACCEPT_PAID_IMAGES',AI_MODE:'openai',AI_ENABLE_PAID:'I_ACCEPT_SMALL_API_CHARGES',OPENAI_API_KEY:'openai-test-only'};
test('OpenAI painting requires explicit switches and never retries with a different provider',async()=>{
 assert.equal(imageProvider({...openai,AI_ENABLE_PAID:'DISABLED'}),null);
 assert.equal(imageProvider({...openai,AI_MODE:'fixture'}),null);
 assert.equal(imageProvider({...openai,AI_ENABLE_IMAGES:undefined}),null);
 assert.equal(imageProvider({...openai,...env}),'openai');
 assert.equal(imageProvider({...openai,...env,AI_IMAGE_PROVIDER:'fal'}),'fal');
 assert.equal(imageProvider({...openai,...env,AI_IMAGE_PROVIDER:'unknown'}),null);
 assert.equal(imageProvider({...openai,AI_IMAGE_PROVIDER:'fal'}),null);
});

test('OpenAI takes one bundled reference and a bounded request, caches a receipt and fails closed',async t=>{
 const samples=await paintingReferences();
 Object.assign(globalThis,{__PAINT_STYLES__:samples});
 t.after(()=>{Reflect.deleteProperty(globalThis,'__PAINT_STYLES__')});
 const memory=new MemoryLedger(),store=new MemoryImageStore(),ledger=new BudgetLedger(memory);
 const calls:FormData[]=[];
 let reply:()=>Response=()=>Response.json({data:[{b64_json:'/9j/AAH/2Q=='}],usage:{input_tokens:150,output_tokens:256}});
 const fetcher:typeof fetch=async(url,init)=>{
  if(String(url).endsWith('/moderations'))return Response.json({results:[{flagged:false}]});
  assert.equal(url,'https://api.openai.com/v1/images/edits');
  assert.equal(new Headers(init?.headers).get('authorization'),'Bearer openai-test-only');
  assert.ok(init?.body instanceof FormData);
  calls.push(init.body);
  return reply();
 };
 const deps={env:{...env,...openai},store,ledger,fetcher};
 const master={kind:'master' as const,description:'A violet fire spirit with three gold eyes',requestId:'master-0001'};
 const result=await paintPicture(master,deps);
 assert.deepEqual(await paintPicture(master,deps),result);
 assert.equal(calls.length,1);
 assert.equal(calls[0].get('model'),'gpt-image-2.6-flare');
 assert.equal(calls[0].get('n'),'1');
 assert.equal(calls[0].get('output_format'),'jpeg');
 assert.equal(calls[0].get('quality'),'low');
 assert.equal(calls[0].get('size'),'896x896');
 assert.match(String(calls[0].get('prompt')),/violet fire spirit with three gold eyes/);
 const style=calls[0].get('image') as File;
 assert.equal(style.type,'image/webp');
 assert.equal((await sharp(await style.arrayBuffer()).metadata()).width,512);
 assert.equal((await store.get(result.images[0]))?.contentType,'image/jpeg');
 assert.deepEqual((await memory.read()).entries['paint:master:master-0001'].usage,{input:150,output:256});
 assert.equal((await memory.read()).entries['paint:master:master-0001'].settled,17_760);
 await paintPicture(request,deps);
 assert.equal(calls[1].get('size'),'768x1024');
 assert.match(String(calls[1].get('prompt')),/lighthouse keeper/);
 reply=()=>Response.json({error:{code:'moderation_blocked'}},{status:400});
 const rejected={...master,requestId:'bad-0001'};
 await assert.rejects(paintPicture(rejected,deps),{code:'PAINT_REJECTED'});
 await assert.rejects(paintPicture(rejected,deps),{code:'PAINT_UNAVAILABLE'});
 assert.equal(calls.length,3);
 reply=()=>Response.json({data:[{b64_json:'PGh0bWw+'}]});
 await assert.rejects(paintPicture({...master,requestId:'bad-0002'},deps),{code:'PAINT_EMPTY'});
 assert.equal(store.rows.size,1);
});

function fakeFal(options:{nsfw?:boolean[];urls?:string[];status?:number;flagged?:boolean}={}){
 const calls:{url:string;init?:RequestInit}[]=[];
 const fetcher=(async(url:string,init?:RequestInit)=>{
  calls.push({url,init});
  if(url.includes('/v1/moderations'))return Response.json({results:[{flagged:!!options.flagged}]});
  if(url==='https://fal.run/fal-ai/flux-lora')return options.status?new Response('no',{status:options.status}):Response.json({images:(options.urls??['https://v3.fal.media/files/a.jpg','https://v3.fal.media/files/b.jpg']).map(u=>({url:u})),has_nsfw_concepts:options.nsfw??[false,false]});
  const n=url.endsWith('a.jpg')?1:2;
  return new Response(jpeg(n),{headers:{'content-type':'image/jpeg'}});
 }) as unknown as typeof fetch;
 return {fetcher,calls};
}

test('a paint request is the player description (required, up to 3,000 characters for heroes); other fields are ignored',()=>{
 const raw={...request} as Record<string,unknown>;
 assert.deepEqual(parsePaintRequest(raw),request);
 assert.deepEqual(parsePaintRequest({...raw,presentation:'feminine'}),{...request,presentation:'feminine'});
 assert.equal(parsePaintRequest({...raw,presentation:'untrusted prompt'}),null);
 assert.match(heroPaintPrompt({...request,presentation:'masculine'}),/masculine appearance, a retired lighthouse keeper/);
 assert.equal(heroPaintPrompt({...request,presentation:'any'}),heroPaintPrompt(request));
 assert.deepEqual(parsePaintRequest({...raw,name:'Mother Ash',form:'owl',color:'#000000'}),request);
 assert.equal(parsePaintRequest({...raw,description:'x'.repeat(200)})?.description.length,200);
 assert.equal(parsePaintRequest({...raw,description:'x'.repeat(3000)})?.description.length,3000);
 assert.equal(parsePaintRequest({...raw,description:'x'.repeat(3001)}),null);
 assert.equal(parsePaintRequest({...raw,kind:'master',description:'x'.repeat(3001)}),null);
 assert.equal(parsePaintRequest({...raw,description:''}),null);
 assert.equal(parsePaintRequest({...raw,description:'ab'}),null);
 assert.equal(parsePaintRequest({...raw,description:'<script>'}),null);
 assert.equal(parsePaintRequest({...raw,requestId:'x'}),null);
 assert.equal(parsePaintRequest({...raw,kind:'gm'}),null);
 assert.equal(parsePaintRequest({...raw,kind:undefined}),null);
});

test('the prompt wraps the player words in the style trigger and the framing the cut-out needs',()=>{
 const prompt=heroPaintPrompt(request);
 assert.equal(prompt.indexOf('PRSTYLE, a retired lighthouse keeper with a lantern, a fantasy hero, a ranger in a hood and cloak with a longbow and a quiver, '),0,'the player\'s description leads');
 assert.match(prompt,/feet visible/);assert.match(prompt,/plain white background/);assert.match(prompt,/muted harmonious palette$/,'the colour rule comes last');
});

test('painting needs the owner to switch it on and a daily allowance',()=>{
 assert.equal(imagesConfigured({}),false);
 assert.equal(imagesConfigured({...env,AI_ENABLE_IMAGES:'yes'}),false);
 assert.equal(imagesConfigured({...env,FAL_LORA_URL:'https://example.com/lora.safetensors'}),false);
 assert.equal(imagesConfigured(env),true);
 assert.equal(imagesPerPlayerDay({}),null);assert.equal(imagesPerPlayerDay({AI_IMAGES_PER_PLAYER_DAY:'40'}),12);assert.equal(imagesPerPlayerDay({AI_IMAGES_PER_PLAYER_DAY:'-1'}),0);
});

test('an unconfigured server never calls the painter',async()=>{
 const {fetcher,calls}=fakeFal();
 await assert.rejects(paintPicture(request,{env:{},ledger:new BudgetLedger(new MemoryLedger()),store:new MemoryImageStore(),fetcher}),{code:'PAINT_UNAVAILABLE'});
 assert.equal(calls.length,0);
});

test('a paint reserves the cost, calls fal with the LoRA for one picture, stores it and is never charged twice',async()=>{
 const {fetcher,calls}=fakeFal(),store=new MemoryImageStore(),ledger=new BudgetLedger(new MemoryLedger());
 const result=await paintPicture(request,{env,ledger,store,fetcher});
 assert.equal(result.images.length,1);assert.match(result.images[0],/^[a-f0-9]{32}$/);
 const fal=calls.find(c=>c.url==='https://fal.run/fal-ai/flux-lora')!;
 assert.equal((fal.init!.headers as Record<string,string>).authorization,'Key fal-test-only');
 const body=JSON.parse(String(fal.init!.body));
 assert.equal(body.loras[0].path,env.FAL_LORA_URL);assert.equal(body.num_images,1);assert.equal(body.enable_safety_checker,true);
 assert.equal((await store.get(result.images[0]))?.contentType,'image/jpeg');
 const again=await paintPicture(request,{env,ledger,store,fetcher});
 assert.deepEqual(again,result);assert.equal(calls.filter(c=>c.url.includes('fal.run')).length,1);
});

test('pictures the safety checker flags, or from anywhere but fal, are dropped',async()=>{
 const flagged=fakeFal({nsfw:[true]});
 await assert.rejects(paintPicture({...request,requestId:'paint-0002'},{env,ledger:new BudgetLedger(new MemoryLedger()),store:new MemoryImageStore(),fetcher:flagged.fetcher}),{code:'PAINT_EMPTY'});
 const none=fakeFal({urls:['https://example.com/a.jpg']});
 await assert.rejects(paintPicture({...request,requestId:'paint-0003'},{env,ledger:new BudgetLedger(new MemoryLedger()),store:new MemoryImageStore(),fetcher:none.fetcher}),{code:'PAINT_EMPTY'});
});

test('a flagged description is refused before anything is reserved or painted',async()=>{
 const {fetcher,calls}=fakeFal({flagged:true}),memory=new MemoryLedger();
 await assert.rejects(paintPicture(request,{env:{...env,OPENAI_API_KEY:'sk-test'},ledger:new BudgetLedger(memory),store:new MemoryImageStore(),fetcher}),{code:'PAINT_REJECTED'});
 assert.ok(!calls.some(c=>c.url.includes('fal.run')));
 assert.deepEqual((await memory.read()).entries,{});
});

test('the shared allowance stops painting when it runs out',async()=>{
 const {fetcher,calls}=fakeFal();
 const ledger=new BudgetLedger(new MemoryLedger(),{campaign:400_000,day:30_000,month:4_000_000,concurrency:8});
 await assert.rejects(paintPicture(request,{env,ledger,store:new MemoryImageStore(),fetcher}),{code:'PAINT_ALLOWANCE'});
 assert.equal(calls.length,0);
});

test('a failed paint keeps its reservation and is not retried blindly',async()=>{
 const {fetcher}=fakeFal({status:500}),memory=new MemoryLedger(),ledger=new BudgetLedger(memory);
 await assert.rejects(paintPicture(request,{env,ledger,store:new MemoryImageStore(),fetcher}),{code:'PAINT_UNAVAILABLE'});
 const receipt=(await memory.read()).entries['paint:paint-0001'];
 assert.equal(receipt.status,'done');assert.equal(receipt.diagnostic?.outcome,'fal 500');
 await assert.rejects(paintPicture(request,{env,ledger,store:new MemoryImageStore(),fetcher}),{code:'PAINT_UNAVAILABLE'});
});

test('a description naming a character from another story is refused before anything is reserved',async()=>{
 const {fetcher,calls}=fakeFal(),memory=new MemoryLedger();
 await assert.rejects(paintPicture({...request,description:'Avatar the last airbender'},{env,ledger:new BudgetLedger(memory),store:new MemoryImageStore(),fetcher}),{code:'PAINT_BORROWED'});
 assert.equal(calls.length,0);assert.deepEqual((await memory.read()).entries,{});
});

test('a hero paint request names a class, and the class sets the gear in the prompt',()=>{
 const hero=parsePaintRequest({kind:'hero',name:'Tamsin',heroClass:'ranger',color:'#b2c877',description:'freckles and a fox-fur collar',requestId:'hero-0001'});
 assert.deepEqual(hero,{kind:'hero',heroClass:'ranger',description:'freckles and a fox-fur collar',requestId:'hero-0001'});
 assert.equal(parsePaintRequest({kind:'hero',heroClass:'wizard',description:'freckles',requestId:'hero-0001'}),null);
 assert.equal(parsePaintRequest({kind:'villain',description:'freckles',requestId:'hero-0001'}),null);
 const prompt=heroPaintPrompt(hero as Parameters<typeof heroPaintPrompt>[0]);
 assert.match(prompt,/^PRSTYLE, freckles and a fox-fur collar, a fantasy hero, a ranger in a hood and cloak with a longbow and a quiver, full body/);
});
test('a Game Master uses a square portrait, the existing painting ledger and a separate receipt from a hero',async()=>{
 const {fetcher,calls}=fakeFal(),store=new MemoryImageStore(),ledger=new BudgetLedger(new MemoryLedger());
 const raw={...request,kind:'master',description:'A clown in a velvet hat.\n'+'x'.repeat(2950)+' with a gold brooch'};
 const master=parsePaintRequest(raw);
 assert.ok(master&&master.kind==='master');
 assert.equal('heroClass' in master,false);
 assert.equal(parsePaintRequest({...raw,description:'<svg>'}),null);
 const painted=await paintPicture(master,{env,ledger,store,fetcher});
 assert.match(painted.images[0],/^[a-f0-9]{32}$/);
 assert.deepEqual(await paintPicture(master,{env,ledger,store,fetcher}),painted);
 await paintPicture(request,{env,ledger,store,fetcher});
 const paints=calls.filter(call=>call.url.includes('fal.run'));
 assert.equal(paints.length,2);
 const params=JSON.parse(String(paints[0].init?.body));
 assert.match(params.prompt,/A clown in a velvet hat.*gold brooch.*storyteller/);
 assert.equal(params.enable_safety_checker,true);
 assert.equal(params.image_size.width,params.image_size.height);
 assert.ok(params.image_size.width*params.image_size.height<=1_000_000);
});
test('a hero is painted through the same checks and ledger',async()=>{
 const {fetcher,calls}=fakeFal();
 const result=await paintPicture({kind:'hero',heroClass:'mage',description:'a tall mage with a grey beard',requestId:'hero-0002'},{env,ledger:new BudgetLedger(new MemoryLedger()),store:new MemoryImageStore(),fetcher});
 assert.equal(result.images.length,1);
 assert.match(JSON.parse(String(calls.find(c=>c.url.includes('fal.run'))!.init!.body)).prompt,/fantasy hero, a mage in a long robe/);
});
﻿
test('a nonhuman hero keeps the requested body, colours and exclusions without contradictory class defaults',()=>{
 const prompt=heroPaintPrompt({...request,heroClass:'mage',description:'A black and white fire spirit named Sol, three gold eyes, no robes, floating.'});
 assert.match(prompt,/black and white fire spirit named Sol, three gold eyes, no robes, floating/);
 assert.doesNotMatch(prompt,/standing|feet|staff|long robe/);
 assert.match(prompt,/plain white background/);
});
