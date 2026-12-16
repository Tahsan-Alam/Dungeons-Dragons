import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GameAI} from './ai-service.ts';
import {BudgetLedger,MemoryLedger} from './ai-ledger.ts';
import {aiCaps,aiOutputTokens} from './ai-config.ts';
import {creationFixture} from '../game/creation.ts';
import type {CreationRequest} from '../game/creation.ts';
import {GAME_MASTER_TITLE,gameMasterProfile} from '../game/game-master.ts';
import {DEFAULT_OPTIONS} from '../game/types.ts';

const input:CreationRequest={action:'story',scope:'creation-test',requestId:'first',enabled:true,prompt:'A wandering library on a moon of silver trees.',message:'',narrator:gameMasterProfile('severe','Ink and Ash'),traits:{},history:[]};
const config={mode:'openai',enabled:'I_ACCEPT_SMALL_API_CHARGES',key:'mock-only'};
const envelope=(result:unknown)=>Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(result)}]}],usage:{input_tokens:100,output_tokens:200}});
test('creator sends a different creative cue on reroll and validates AI guides and world-independent heroes',async()=>{
 const cues:string[]=[];
 const ai=new GameAI(config,new BudgetLedger(new MemoryLedger()),async(_url,options)=>{
  const body=JSON.parse(String(options?.body)),context=JSON.parse(body.input);
  cues.push(context.inspiration);
  assert.equal(body.text.format.strict,true);
  if(context.action==='master'){
   assert.equal(context.message,'Pip');
   assert.equal(context.prompt.length,3000);assert.ok(context.prompt.endsWith('bells'));
   assert.ok(body.text.format.schema.properties.master.properties.guise.enum.includes('jester'));
   return envelope({reply:'Try the door with bells!',master:{name:'Pip',guise:'jester',disposition:'mischievous',temperament:'Quietly eccentric'}});
  }
  assert.equal(context.story,undefined);
  return envelope({reply:'Meet Rook.',hero:{name:'Rook',heroClass:'mage',personality:['Bold'],color:'#edcf75',background:'I lost the map.'}});
 });
 const request={...input,action:'master' as const,message:'Pip',prompt:'A clown'.padEnd(2995,'x')+'bells',roll:0};
 const first=await ai.createDraft(request);
 assert.equal(first.master?.temperament,'Quietly eccentric');assert.equal(first.master?.guise,'jester');assert.equal(first.source,'openai');
 assert.deepEqual(await ai.createDraft(request),first);
 assert.equal((await ai.createDraft({...request,requestId:'second',roll:1})).source,'openai');
 assert.equal((await ai.createDraft({...input,action:'hero',requestId:'third',roll:2})).hero?.name,'Rook');
 assert.equal(cues.length,3);assert.equal(new Set(cues).size,3);
});
test('built-in creation counts the entrance in an explicit chapter room total',()=>{
 for(const count of [1,2,3,4]){
  const draft=creationFixture({...input,enabled:false,prompt:`Chapter one has a ${count}-room signal tower.`});
  assert.equal(draft.story?.structures?.[0].recipe.rooms.length,count);
 }
});
test('creation uses the real structured adapter, bounded reservations, deduplication and conversation context',async()=>{
 const store=new MemoryLedger();let calls=0;
 const ai=new GameAI(config,new BudgetLedger(store),async(_url,options)=>{
  calls++;const body=JSON.parse(String(options?.body)),context=JSON.parse(body.input);assert.equal(body.model,'gpt-6-luna');assert.equal(body.text.format.strict,true);assert.equal(body.max_output_tokens,6400);assert.match(context.prompt,/wandering library/);assert.equal(context.history[0].text,'Less cruel, more playful.');
  assert.ok(Object.values((await store.read()).entries)[0].reserved>0);
  const result=creationFixture(input);return envelope({reply:'A path through your library.',story:result.story});
 });
 const request={...input,history:[{role:'player' as const,text:'Less cruel, more playful.'}]};
 const first=await ai.createDraft(request);assert.equal(first.source,'openai');assert.match(first.story!.synopsis,/wandering library/);assert.deepEqual(await ai.createDraft(request),first);assert.equal(calls,1);
 const receipts=Object.values((await store.read()).entries);assert.equal(receipts.length,1);assert.equal(receipts[0].diagnostic!.outcome,'accepted');
});
test('malformed provider recipes and disabled AI return safe drafts without installing arbitrary assets',async()=>{
 let calls=0;const transport:typeof fetch=async()=>{calls++;return envelope({reply:'Oops',story:{...creationFixture(input).story,encounters:[{chapter:1,enemies:[{name:'Unsafe',art:'<svg>',hp:999}],event:null}]}});};
 const ai=new GameAI(config,new BudgetLedger(new MemoryLedger()),transport);assert.equal((await ai.createDraft(input)).source,'fixture');assert.equal(calls,1);
 const disabled=new GameAI({},new BudgetLedger(new MemoryLedger()),transport);assert.equal((await disabled.createDraft({...input,enabled:false})).source,'fixture');assert.equal(calls,1);
});
test('draft issues distinguish context, allowance and validation, without sending raw errors',async()=>{
 const store=new MemoryLedger(),issues:string[]=[];
 let calls=0;
 const transport:typeof fetch=async()=>{calls++;return envelope({reply:'This should not be shown.',story:{}});};
 const failed=(reason:string)=>issues.push(reason);
 const ai=new GameAI(config,new BudgetLedger(store),transport);
 await ai.createDraft({...input,prompt:'x'.repeat(16000)},failed);
 await new GameAI(config,new BudgetLedger(store,{campaign:1,day:1,month:1,concurrency:1}),transport).createDraft(input,failed);
 assert.equal(calls,0);
 await ai.createDraft(input,failed);
 await ai.createDraft(input,failed);
 assert.equal(calls,1);
 assert.deepEqual(issues,['too_large','allowance','invalid_draft','invalid_draft']);
});
test('changing the creation cap permits a fresh attempt with a matching reservation',async()=>{
 const store=new MemoryLedger(),ledger=new BudgetLedger(store);let calls=0;
 const transport:typeof fetch=async(_url,options)=>{
  calls++;
  const payload=JSON.parse(String(options?.body));
  const receipt=Object.values((await store.read()).entries).find(receipt=>receipt.status==='pending')!;
  assert.equal(receipt.reserved,Math.ceil(((new TextEncoder().encode(String(options?.body)).length+2048)*.125+payload.max_output_tokens*.5)*2));
  return payload.max_output_tokens===8000?envelope({reply:'The library awaits.',story:creationFixture(input).story}):Response.json({status:'incomplete'});
 };
 assert.equal((await new GameAI(config,ledger,transport).createDraft(input)).source,'fixture');
 const larger={...config,outputTokens:aiOutputTokens({AI_CREATE_MAX_OUTPUT_TOKENS:'8000'})};
 const ai=new GameAI(larger,ledger,transport);
 assert.equal((await ai.createDraft(input)).source,'openai');
 assert.equal((await ai.createDraft(input)).source,'openai');
 const capped=new BudgetLedger(new MemoryLedger(),aiCaps({AI_CAMPAIGN_MICRO_USD:'7000'}));
 assert.equal((await new GameAI(larger,capped,transport).createDraft(input)).source,'fixture');
 assert.equal(calls,2);
});
test('reviewed creation is installed without a second planning call that could overwrite edits',async()=>{
 let calls=0;const narrator=input.narrator!,story=creationFixture({...input,action:'story',narrator}).story!,hero=creationFixture({...input,action:'heroes',narrator,story}).heroes![0];story.synopsis='My edited synopsis, exactly as approved.';
 const ai=new GameAI(config,new BudgetLedger(new MemoryLedger()),async()=>{calls++;throw Error('Must not plan again');});
 const campaign=await ai.plan('room',{...DEFAULT_OPTIONS,creation:{narrator,story,hero}},[{...hero,id:'you',bot:false}]);assert.equal(campaign.premise,story.synopsis);assert.equal(calls,0);
});
test('Responses commentary is separate from the validated final draft; missing or competing finals fail closed',async()=>{
 const draft=creationFixture(input),text=JSON.stringify({reply:'A world takes shape.',story:draft.story});
 const message=(phase:string,value:string)=>({type:'message',role:'assistant',phase,content:[{type:'output_text',text:value}]});
 const response=(output:unknown[])=>Response.json({status:'completed',output});
 const ai=new GameAI(config,new BudgetLedger(new MemoryLedger()),async()=>response([message('commentary','I will design the world.'),message('final_answer',text)]));
 assert.equal((await ai.createDraft(input)).source,'openai');
 for(const outputs of [[message('commentary',text)],[message('final_answer',text),message('final_answer',text)]]){
  const unsafe=new GameAI(config,new BudgetLedger(new MemoryLedger()),async()=>response(outputs));assert.equal((await unsafe.createDraft(input)).source,'fixture');
 }
});

test('The Game Master revises only the world and returns a version-matched proposal',async()=>{
 const original=creationFixture(input).story!;
 const guide:CreationRequest={...input,action:'guide',focus:'story',draftVersion:7,story:original,message:'Set it on a coast.',guideNarrator:input.narrator};
 const store=new MemoryLedger();let calls=0;
 const draft={...original,biome:'coast'};
 const proposal={baseVersion:7,narrator:null,story:draft,hero:null};
 const ai=new GameAI(config,new BudgetLedger(store),async(_url,options)=>{
  calls++;const payload=JSON.parse(String(options?.body)),context=JSON.parse(payload.input);
  assert.equal(context.draftVersion,7);assert.equal(context.speaker.name,GAME_MASTER_TITLE);assert.ok(!JSON.stringify(context).includes('Ink and Ash'));
  assert.equal(context.speaker.disposition,'severe');assert.match(payload.instructions,/Never discuss your origin/);
  assert.match(context.task,/Preserve the things the player explicitly requested/);
  assert.deepEqual(payload.text.format.schema.properties.guide.properties.proposal.anyOf[0].properties.baseVersion.enum,[7]);
  return envelope({reply:'Here is the coastal draft.',guide:{proposal}});
 });
 const result=await ai.createDraft(guide);
 assert.equal(result.source,'openai');assert.equal(result.guide!.proposal!.story!.biome,'coast');assert.equal(guide.story!.biome,'ruins');
 assert.deepEqual(await ai.createDraft(guide),result);assert.equal(calls,1);
 for(const change of [{baseVersion:6},{narrator:gameMasterProfile('compassionate')}]) {
  const bad=new GameAI(config,new BudgetLedger(new MemoryLedger()),async()=>envelope({reply:'Keep this draft.',guide:{proposal:{...proposal,...change}}}));
  assert.equal((await bad.createDraft(guide)).source,'fixture');
 }
});

test('conflicting model prose about the Game Master falls back to objective-focused narration',async()=>{
 const ai=new GameAI(config,new BudgetLedger(new MemoryLedger()),async()=>envelope({
  reply:'I was created by a sentient computer.',story:creationFixture(input).story,
 }));
 assert.equal((await ai.createDraft(input)).source,'fixture');
});
﻿
test('explicit names beat model suggestions while a vague idea leaves the name open',async()=>{
 const ai=new GameAI(config,new BudgetLedger(new MemoryLedger()),async(_url,options)=>{
  const {action}=JSON.parse(JSON.parse(String(options?.body)).input);
  return envelope({reply:'Here we go.',...(action==='master'
   ?{master:{name:'Puck',guise:'sprite',disposition:'mischievous'}}
   :{hero:{name:'Rune',heroClass:'mage',background:'A silvery glow.',personality:['Kind'],color:'#edcf75'}})});
 });
 const hero={...input,action:'hero' as const,roll:1};
 const specific=await ai.createDraft({...hero,prompt:'A fire spirit named Ember Vale with three blue eyes.'});
 assert.equal(specific.source,'openai');
 assert.equal(specific.hero?.name,'Ember Vale');
 assert.equal((await ai.createDraft({...hero,prompt:'A mysterious traveller with a cat named Nox'})).hero?.name,'Rune');
 assert.equal((await ai.createDraft({...input,action:'master',message:'Saffron',prompt:'A funny storyteller'})).master?.name,'Saffron');
});

test('a single world response carries distinct art directions and later visual edits preserve the encounter',async()=>{
 const prompt='A blue forest. An enemy called Fire Spirit with amber eyes.';
 const draft=creationFixture({...input,prompt}).story!;
 assert.equal(draft.encounters?.[0].enemies[0].name,'Fire Spirit');
 const request={...input,prompt};
 const ai=new GameAI(config,new BudgetLedger(new MemoryLedger()),async(_url,options)=>{
  const payload=JSON.parse(String(options?.body)),ctx=JSON.parse(payload.input);
  const revision=ctx.action==='guide';
  const story={...draft,landscape:'Blue forest',encounters:[{chapter:1,event:null,enemies:[{name:'Ember',role:'ranged',art:'mirewisp',appearance:'A fire spirit with amber eyes'}]}]};
  if(revision){
   story.encounters[0].enemies[0]={name:'Fire Spirit',role:'melee',art:'wolf',appearance:'A fire spirit with violet eyes'};
   return envelope({reply:'Violet it is.',guide:{proposal:{baseVersion:1,narrator:null,hero:null,story}}});
  }
  assert.match(JSON.stringify(payload.text.format.schema),/"appearance"/);
  assert.match(ctx.task,/exact names/);
  return envelope({reply:'Here is the forest.',story});
 });
 const first=await ai.createDraft(request);
 assert.equal(first.source,'openai');
 assert.equal(first.story?.encounters?.[0].enemies[0].name,'Fire Spirit');
 const revised=await ai.createDraft({...request,story:first.story,action:'guide',focus:'story',draftVersion:1,message:'Make its eyes violet.'});
 assert.equal(revised.source,'openai');
 assert.deepEqual(revised.guide?.proposal?.story?.encounters?.[0].enemies[0],{name:'Fire Spirit',role:'ranged',art:'mirewisp',appearance:'A fire spirit with violet eyes'});
 assert.equal(first.story?.encounters?.[0].enemies[0].appearance,'A fire spirit with amber eyes');
});

test('the world writer supplies reusable assets for arbitrary settings and revises them in the same proposal',async()=>{
 const prompt='Everything is made from folded sheet music.';
 const visualTheme={name:'Origami orchestra',motif:'toys',ground:'#423553',water:'#5a4074',accent:'#e69580',highlight:'#ffedcc',
  tree:'folded score with a treble clef crown',wall:'fan-folded pages',rock:'crumpled scraps of music',chest:'accordion with brass clasp'};
 const base=creationFixture({...input,prompt}).story!;
 const ai=new GameAI(config,new BudgetLedger(new MemoryLedger()),async(_url,opts)=>{
  const body=JSON.parse(String(opts?.body)),context=JSON.parse(body.input);
  const {story,guide}=body.text.format.schema.properties;
  const recipe=(story??guide.properties.proposal.anyOf[0].properties.story.anyOf[0]).properties.visualTheme.anyOf[0];
  assert.equal(recipe.additionalProperties,false);
  assert.deepEqual(recipe.required.sort(),Object.keys(visualTheme).sort());
  assert.match(context.task,/visualTheme/);
  if(story)return envelope({reply:'Hear the orchestra.',story:{...base,visualTheme}});
  assert.deepEqual(context.story.visualTheme,visualTheme);
  return envelope({reply:'A new chest.',guide:{proposal:{baseVersion:2,narrator:null,hero:null,
   story:{...base,visualTheme:{...visualTheme,chest:'black lacquer piano case'}}}}});
 });
 const first=await ai.createDraft({...input,prompt});
 assert.equal(first.source,'openai');
 assert.deepEqual(first.story?.visualTheme,visualTheme);
 const edited=await ai.createDraft({...input,action:'guide',focus:'story',draftVersion:2,prompt,
  story:first.story,message:'Make the chest a black lacquer piano case.'});
 assert.equal(edited.source,'openai');
 assert.deepEqual(edited.guide?.proposal?.story?.visualTheme,{...visualTheme,chest:'black lacquer piano case'});
});

test('Luna supplies a bounded MMAudio plan in the world response and preserves it through guided revisions',async()=>{
 const inferred={prompt:'Ice sheets crack with a long glassy ring',requests:[]};
 const requested={...inferred,requests:[{cue:'chest',prompt:'Two high duck quacks'}]};
 const base=creationFixture(input).story!;
 let calls=0;
 const ai=new GameAI(config,new BudgetLedger(new MemoryLedger()),async(_url,options)=>{
  const body=JSON.parse(String(options?.body)),context=JSON.parse(body.input);
  assert.equal(body.model,'gpt-6-luna');
  assert.match(context.task,/MMAudio/);
  assert.match(context.task,/Infer prompt/);
  const schema=body.text.format.schema.properties;
  const story=schema.story??schema.guide.properties.proposal.anyOf[0].properties.story.anyOf[0];
  assert.ok(story.required.includes('soundPlan'));
  assert.equal(story.properties.soundPlan.properties.requests.maxItems,10);
  const targets=story.properties.soundPlan.properties.requests.items;
  assert.ok(targets.required.includes('enemy'));
  for(const cue of ['enemy-steps','enemy-attack','enemy-hurt','boss-warning','check-pass','turn-yours','structure-enter']){
   assert.ok(targets.properties.cue.enum.includes(cue));
  }
  assert.match(context.task,/all ONLY/);
  calls++;
  if(context.action==='story')return envelope({reply:'An ice palace.',story:{...base,soundPlan:inferred}});
  assert.deepEqual(context.story.soundPlan,inferred);
  assert.match(context.message,/quacks/);
  return envelope({reply:'Quack!',guide:{proposal:{baseVersion:3,narrator:null,hero:null,story:{...base,soundPlan:requested}}}});
 });
 const first=await ai.createDraft({...input,prompt:'An ice palace at the far pole.'});
 assert.deepEqual(first.story?.soundPlan,inferred);
 const edit=await ai.createDraft({...input,action:'guide',focus:'story',story:first.story,draftVersion:3,message:'Opening a chest makes two high duck quacks.'});
 assert.deepEqual(edit.guide?.proposal?.story?.soundPlan,requested);
 assert.equal(calls,2);
});

test('a full world brief reaches the structured creator with the sound and encounter schemas',async()=>{
 const received:string[]=[],receivedMessages:string[]=[];
 const ai=new GameAI(config,new BudgetLedger(new MemoryLedger()),async(_url,options)=>{
  const context=JSON.parse(JSON.parse(String(options?.body)).input);
  received.push(context.prompt);receivedMessages.push(context.message);
  return envelope({reply:'A tale',story:creationFixture(input).story});
 });
 const prompt='A coastal world. '.padEnd(2988,'a')+'water drops.';
 const issues:string[]=[];
 await ai.createDraft({...input,prompt,roll:1},reason=>issues.push(reason));
 assert.equal(received[0],prompt,issues.join(' '));
 const message='Change the setting. '.padEnd(3000,'b');
 await ai.createDraft({...input,action:'guide',focus:'story',draftVersion:2,story:creationFixture(input).story,prompt,message});
 assert.equal(received[1],prompt);
 assert.equal(receivedMessages[1],message);
});
