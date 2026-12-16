import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {BudgetLedger,MemoryLedger} from './ai-ledger.ts';
import {FalAudio,FAL_AUDIO_ENDPOINT,FAL_AUDIO_MODEL,falAudioAvailable,falAudioFixture,falAudioReservation,parseFalAudioInput} from './fal-audio.ts';

const config={FAL_KEY:'test-only-fal-key',FAL_MODE:'mmaudio',FAL_ENABLE_PAID:'I_ACCEPT_FAL_CHARGES'};
const raw={scope:'test-area',enabled:true,prompt:'A wooden shield struck once.',duration:3};
const input=()=>parseFalAudioInput(raw)!;
const audio={url:'https://v3.fal.media/files/test/shield.flac',content_type:'audio/flac'};
const status=(code:string)=>(error:unknown)=>!!error&&typeof error==='object'&&'code'in error&&error.code===code;

test('MMAudio validates documented ranges and excludes browser-controlled endpoints',()=>{
 assert.deepEqual(input(),{...raw,negative_prompt:'speech, music',seed:0,num_steps:25,cfg_strength:4.5});
 assert.equal(falAudioReservation(3),6000);assert.equal(falAudioReservation(1.001),2002);
 for(const change of [{scope:'../room'},{enabled:'true'},{prompt:''},{prompt:'x'.repeat(3001)},{prompt:'bad\ninput'},{duration:0},{duration:31},{duration:NaN},{seed:-1},{seed:65536},{seed:1.5},{num_steps:3},{num_steps:51},{cfg_strength:21},{negative_prompt:'x'.repeat(401)},{endpoint:'https://other.example'},{model:'another-model'}])
  assert.equal(parseFalAudioInput({...raw,...change}),null);
 assert.ok(parseFalAudioInput({...raw,duration:30,seed:65535,num_steps:50,cfg_strength:20}));
 for(const change of [{FAL_KEY:''},{FAL_MODE:'fixture'},{FAL_ENABLE_PAID:'DISABLED'}])assert.equal(falAudioAvailable({...config,...change}),false);
 assert.equal(falAudioAvailable(config),true);
});

test('fixture and disabled configurations never spend or contact fal',async()=>{
 const store=new MemoryLedger(),ledger=new BudgetLedger(store);
 const transport:typeof fetch=async()=>{throw new Error('Must not call fal');};
 const fixture=await new FalAudio({},ledger,transport).generate({...input(),enabled:false});
 assert.deepEqual(fixture,falAudioFixture());
 assert.ok(existsSync(new URL('../public'+fixture.audio.url,import.meta.url)));
 await assert.rejects(new FalAudio({},ledger,transport).generate(input()),status('FAL_UNAVAILABLE'));
 await assert.rejects(new FalAudio(config,ledger,transport).generate({...input(),duration:99}),status('INVALID_SOUND'));
 await assert.rejects(new FalAudio(config,ledger,transport).generate(input(),AbortSignal.abort()),status('FAL_UNAVAILABLE'));
 assert.equal(Object.keys((await store.read()).entries).length,0);
});

test('one bounded server-side call is cached without storing the key or prompt',async()=>{
 const store=new MemoryLedger(),ledger=new BudgetLedger(store);let calls=0;
 const transport:typeof fetch=async(url,options)=>{
  calls++;assert.equal(url,FAL_AUDIO_ENDPOINT);assert.equal(options?.method,'POST');
  assert.equal(new Headers(options?.headers).get('authorization'),'Key test-only-fal-key');
  assert.equal(options?.redirect,'manual');
  assert.deepEqual(JSON.parse(options!.body as string),{prompt:raw.prompt,duration:3,negative_prompt:'speech, music',seed:0,num_steps:25,cfg_strength:4.5});
  return Response.json({audio},{headers:{'x-fal-request-id':'test-request-1'}});
 };
 const service=new FalAudio(config,ledger,transport,()=>1000),clip=await service.generate(input());
 assert.equal(clip.source,'fal');assert.equal(clip.model,FAL_AUDIO_MODEL);assert.equal(clip.requestId,'test-request-1');
 assert.deepEqual(await service.generate({...input(),prompt:'  '+raw.prompt+'  '}),clip);assert.equal(calls,1);
 // Cached clips remain reusable at the service boundary when new generation is off.
 assert.deepEqual(await new FalAudio({},ledger,transport,()=>1000).generate(input()),clip);
 const state=await store.read(),receipt=Object.values(state.entries)[0];
 assert.equal(receipt.reserved,6000);assert.equal(receipt.status,'done');assert.equal(receipt.campaign,'fal-audio:test-area');
 assert.ok(!JSON.stringify(state).includes(config.FAL_KEY));assert.ok(!JSON.stringify(state).includes(raw.prompt));
});

test('simultaneous copies reserve one generation and never resubmit',async()=>{
 const store=new MemoryLedger(),ledger=new BudgetLedger(store);let calls=0,release!:()=>void,started!:()=>void;
 const waiting=new Promise<void>(resolve=>release=resolve),ready=new Promise<void>(resolve=>started=resolve);
 const service=new FalAudio(config,ledger,async()=>{calls++;started();await waiting;return Response.json({audio});});
 const first=service.generate(input());await ready;
 try{await assert.rejects(service.generate(input()),status('FAL_PENDING'));assert.equal(calls,1);}
 finally{release();}
 assert.equal((await first).source,'fal');
});

test('fal reserves against the same site-wide allowance as other AI work',async()=>{
 const store=new MemoryLedger(),ledger=new BudgetLedger(store,{campaign:10000,day:10000,month:10000,concurrency:8});
 await ledger.reserve('existing-text','other-campaign',5000,256);await ledger.finish('existing-text',{});
 let calls=0;const service=new FalAudio(config,ledger,async()=>{calls++;return Response.json({audio});});
 await assert.rejects(service.generate(input()),status('AI_BUDGET_REACHED'));assert.equal(calls,0);
 assert.equal(Object.keys((await store.read()).entries).length,1);
});

test('403 and ambiguous transport failures retain allowance and never retry',async()=>{
 for(const failure of ['locked','timeout']){
  const store=new MemoryLedger(),ledger=new BudgetLedger(store);let calls=0;
  const service=new FalAudio(config,ledger,async()=>{
   calls++;if(failure==='timeout')throw new Error('private transport details');
   return new Response('User is locked: private account details',{status:403});
  });
  for(let i=0;i<2;i++)await assert.rejects(service.generate(input()),status('FAL_UNAVAILABLE'));
  assert.equal(calls,1);
  const receipt=Object.values((await store.read()).entries)[0];
  assert.equal(receipt.reserved,6000);assert.equal(receipt.status,'done');
  assert.equal(receipt.diagnostic?.outcome,failure==='locked'?'account_locked':'transport_error');
  assert.ok(!JSON.stringify(receipt).includes('private'));
 }
});

test('redirects, untrusted URLs, invalid media and oversized responses are rejected once',async()=>{
 const responses=[
  ()=>new Response(null,{status:302,headers:{Location:'https://other.example'}}),
  ()=>Response.json({audio:{url:'https://fal.media.attacker.example/audio.wav'}}),
  ()=>Response.json({audio:{url:'https://private@fal.media/audio.wav'}}),
  ()=>Response.json({audio:{url:'http://fal.media/audio.wav'}}),
  ()=>Response.json({audio:{url:'https://storage.googleapis.com/another-bucket/audio.wav'}}),
  ()=>Response.json({audio:{...audio,content_type:'text/html'}}),
  ()=>new Response('x'.repeat(16385)),
 ];
 for(const response of responses){
  const store=new MemoryLedger();let calls=0;
  const service=new FalAudio(config,new BudgetLedger(store),async()=>{calls++;return response();});
  for(let i=0;i<2;i++)await assert.rejects(service.generate(input()),status('FAL_UNAVAILABLE'));
  assert.equal(calls,1);assert.equal(Object.values((await store.read()).entries)[0].reserved,6000);
 }
});

test('expired provider links do not cause another bill; a new seed is an explicit variation',async()=>{
 const store=new MemoryLedger();let now=0,calls=0;
 const service=new FalAudio(config,new BudgetLedger(store),async()=>{calls++;return Response.json({audio});},()=>now);
 await service.generate(input());now=7*24*60*60*1000;
 await assert.rejects(service.generate(input()),status('FAL_CLIP_EXPIRED'));assert.equal(calls,1);
 await service.generate({...input(),seed:1});assert.equal(calls,2);
});
