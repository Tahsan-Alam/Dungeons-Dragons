import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_GUIDE,creationFixture,fitStoryToLength,lastPlannedChapter,parseCreationRequest,parseCreationResult,parseBlueprint,parseNarrator,parseStory} from './creation.ts';
import type {StoryBlueprint} from './creation.ts';
import type {CreationRequest} from './creation.ts';
import {createGame,applyAction} from './engine.ts';
import {DEFAULT_OPTIONS} from './types.ts';
import {narrationFixture} from './campaign.ts';
import {newReplay,appendReplay,reconstructReplay} from './replay.ts';

const request:CreationRequest={action:'story',narrator:DEFAULT_GUIDE,scope:'test-creator',requestId:'one',enabled:false,prompt:'A moonlit city of clockwork dragons. No spiders.',message:'A sarcastic archivist',traits:{personality:['Sarcastic'],speakingStyle:['Soft-spoken']},history:[]};
function blueprint(){
 const narrator=DEFAULT_GUIDE;
 const story=creationFixture({...request,action:'story',narrator}).story!;
 const hero=creationFixture({...request,action:'heroes',narrator,story}).heroes![0];
 return {narrator,story,hero};
}
test('generated setup yields distinct hero choices and a validated playable blueprint',()=>{
 const blueprintDraft=blueprint(),heroes=creationFixture({...request,action:'heroes',story:blueprintDraft.story}).heroes!;
 assert.equal(new Set(heroes.map(hero=>hero.name)).size,3);
 const created=blueprint();assert.deepEqual(parseBlueprint(created),created);assert.match(created.story.synopsis,/No spiders/);
 assert.equal(parseBlueprint({...created,hero:{...created.hero,heroClass:'invincible',hp:999}}),null);
 assert.equal(parseBlueprint({...created,narrator:{...created.narrator,color:'url(evil)'}}),null);
});
test('story hero proposals need three distinct valid profiles without attached paintings',()=>{
 const input={...request,action:'heroes' as const,story:blueprint().story};
 const {reply,heroes}=creationFixture(input);assert.ok(heroes);
 const [a,b,c]=heroes;
 assert.deepEqual(parseCreationResult({reply,heroes},input)?.heroes,heroes);
 for(const invalid of [[a,b],[a,b,{...c,name:a.name.toUpperCase()}],[a,b,{...c,hp:20}],[a,b,{...c,portrait:'a'.repeat(32)}],[a,{},c]]){
  assert.equal(parseCreationResult({reply,heroes:invalid},input),null);
 }
});
test('custom category validation rejects misplaced values and suggests a fitting replacement',()=>{
 for(const [category,value] of [['personality','Cheeseburger'],['speakingStyle','2020'],['background','Sarcastic']]){
  const result=creationFixture({...request,action:'trait',category:category as 'personality',value});assert.equal(result.trait!.accepted,false);assert.ok(result.trait!.suggestion);
 }
 assert.equal(creationFixture({...request,action:'trait',category:'speakingStyle',value:'Deadpan'}).trait!.accepted,true);
 const response={reply:'Try Curious instead.',trait:{accepted:false,value:'Cheeseburger',suggestion:'Curious'}};
 assert.ok(parseCreationResult(response,{...request,action:'trait',category:'personality',value:'Cheeseburger'}));
 assert.ok(parseCreationResult({reply:'Try Curious instead.',trait:{accepted:false,suggestion:'Curious'}},{...request,action:'trait',category:'personality',value:'Cheeseburger'}));
 assert.equal(parseCreationResult({...response,trait:{...response.trait,value:'Something else'}},{...request,action:'trait',value:'Cheeseburger'}),null);
});
test('creation input boundaries reject overlong conversation, unbounded histories and missing story context',()=>{
 assert.ok(parseCreationRequest(request));assert.equal(parseCreationRequest({...request,message:'x'.repeat(401)}),null);
 assert.equal(parseCreationRequest({...request,history:Array(7).fill({role:'player',text:'Hi'})}),null);
 assert.equal(parseCreationRequest({...request,action:'heroes'}),null);
 assert.equal(parseCreationRequest({...request,traits:{personality:['a','b','c','d']}}),null);
 assert.equal(parseCreationRequest({...request,action:'trait',category:'personality',value:'four very long words'}),null);
 const hero=blueprint().hero;assert.equal(parseCreationResult({reply:'Drafts',heroes:[hero,hero,hero]},{...request,action:'heroes'}),null);
 assert.ok(parseCreationRequest({...request,traits:{personality:[]}}));
 assert.equal(parseCreationRequest({...request,action:'narrators'}),null);
 assert.equal(parseCreationRequest({...request,action:'guide',focus:'narrator',draftVersion:1}),null);
});
test('generated prose accepts paragraph breaks without relaxing markup or speech length boundaries',()=>{
 const story={...blueprint().story,synopsis:'Come closer.\n\nThe stars are listening.'};
 assert.equal(parseCreationResult({reply:'A fresh\ndraft.',story},request)!.story!.synopsis,'Come closer. The stars are listening.');
 assert.equal(parseCreationResult({reply:'A fresh draft.',story:{...story,synopsis:'<script>hello</script>'}},request),null);
 assert.equal(parseCreationResult({reply:'x'.repeat(401),story},request),null);
});
test('conversation accepts unfinished edits, while game start still requires a complete blueprint',()=>{
 const created=blueprint(),story={...created.story,title:'',synopsis:'A clockwork city.\nA missing mentor.'},hero={...created.hero,name:'',background:'',personality:[]};
 const edit=parseCreationRequest({...request,action:'hero',narrator:created.narrator,story,hero});assert.ok(edit);assert.equal(edit.story!.synopsis,'A clockwork city. A missing mentor.');assert.equal(edit.hero!.name,'');
 assert.equal(parseBlueprint({...created,story}),null);assert.equal(parseBlueprint({...created,hero}),null);
});
test('edited synopsis, world, narrator and hero survive game start and exact replay',()=>{
 const created=blueprint();created.story.title='The Clockmaker’s Daughter';created.story.synopsis='Find the daughter before the city unwinds. No spiders.';created.story.world='The Brass Moon';created.story.locations=['The moving observatory'];created.hero.name='Mira';created.hero.heroClass='knight';created.hero.background='A clock repairer who knows the missing girl.';
 const players=[{id:'you',name:'Mira',heroClass:'knight' as const,color:created.hero.color,bot:false}];
 const initial=createGame(players,{...DEFAULT_OPTIONS,companions:0,creation:created});
 assert.equal(initial.story!.campaign.title,created.story.title);assert.equal(initial.story!.campaign.premise,created.story.synopsis);assert.equal(initial.options.creation!.narrator.name,created.narrator.name);assert.equal(initial.sceneName,'The moving observatory');
 assert.equal(initial.actors[0].color,created.hero.color);assert.ok(initial.story!.campaign.facts.some(f=>f.includes('The Brass Moon')));
 assert.match(narrationFixture(initial).caption,/Find the daughter before the city unwinds/);
 const next=applyAction(initial,'you',{type:'guard'}),replay=appendReplay(newReplay(initial),{type:'action',playerId:'you',action:{type:'guard'}});
 assert.deepEqual(reconstructReplay(replay).at(-1),next);
 assert.throws(()=>createGame([{...players[0],name:'Imposter'}],{...DEFAULT_OPTIONS,creation:created}));
});

test('guide can start with the story, asks focused questions and never applies its own proposal',()=>{
 const start:CreationRequest={...request,action:'guide',focus:'story',draftVersion:0,message:'',prompt:''};
 assert.ok(parseCreationRequest(start));assert.equal(creationFixture(start).guide!.proposal,null);
 const result=creationFixture({...start,message:'An island whose lighthouse has forgotten the sea. No spiders.'});
 assert.equal(result.source,'fixture');assert.equal(result.guide!.proposal!.narrator,null);assert.match(result.guide!.proposal!.story!.synopsis,/No spiders/);
 assert.equal(creationFixture({...start,focus:'hero',message:'A gentle healer'}).guide!.proposal,null);
});

test('greetings and setup questions do not create or overwrite any draft in any focus',()=>{
 const current=blueprint();
 for(const focus of ['story','hero'] as const)for(const message of ['hi','Hello!','Hey Guide','Thank you','How does this work?','What should I do next?']){
  const input:CreationRequest={...request,...current,action:'guide',focus,draftVersion:4,prompt:'A floating city',message};
  const before=structuredClone(input),result=creationFixture(input);
  assert.equal(result.guide!.proposal,null,`${focus}: ${message}`);assert.deepEqual(input,before);
 }
});

test('new narrator form and voice are bounded metadata, while legacy profiles still parse',()=>{
 assert.ok(parseNarrator(blueprint().narrator));assert.deepEqual(parseNarrator(DEFAULT_GUIDE),DEFAULT_GUIDE);
 for(const extra of [{avatar:{form:'arbitrary-model',accessory:'none'}},{avatar:{form:'cat',accessory:'glasses',url:'https://evil.test'}},{voice:'voice-arbitrary-id'},{hp:999}])assert.equal(parseNarrator({...DEFAULT_GUIDE,...extra}),null);
 const made=blueprint();made.narrator={...DEFAULT_GUIDE,name:'Nyx',avatar:{form:'cat',accessory:'glasses'},voice:'willow'};
 const game=createGame([{id:'you',name:made.hero.name,heroClass:made.hero.heroClass,color:made.hero.color,bot:false}],{...DEFAULT_OPTIONS,creation:made});
 assert.deepEqual(reconstructReplay(newReplay(game)).at(-1)!.options.creation!.narrator,made.narrator);
});

test('a requested room count includes the entry but a door count describes children',()=>{
 const rooms=['Entry','Signal Room','Stores'].map((name,i)=>({
  name,description:'Floodwater pools on the floor.',parent:i?0:-1,entrance:'door',terrain:'stone',guarded:false,
 }));
 const check=(prompt:string,count:number)=>parseCreationResult({reply:'Review your tower.',story:{...blueprint().story,
  structures:[{chapter:1,recipe:{name:'Signal Tower',rooms:rooms.slice(0,count)}}]}},{...request,prompt,message:''});
 for(const prompt of ['In chapter one there is a flooded signal tower with two rooms and a door.',
  'CH1 has a 2-room tower.','A two-room vault in the first chapter.']){
  assert.equal(check(prompt,1),null);
  assert.equal(check(prompt,3),null);
  assert.ok(check(prompt,2));
 }
 assert.ok(check('Chapter I has a tower with two doors in the first room.',3));
 assert.ok(check('Chapter one has a tower with at least two rooms.',3));
 assert.ok(check('Add two rooms to the tower in chapter one.',3));
});

test('chapter-specific structure requests become reviewed recipes independent of chapter titles',()=>{
 const created=blueprint();
 const guide:CreationRequest={...request,action:'guide',focus:'story',draftVersion:7,narrator:created.narrator,prompt:'',
  message:'In CH1, the party can enter the Lamplighter’s Workshop. Its first room is Wickmakers’ Hall. Inside the hall, place two separate doors, one to Ember Cellar and one to Bell Archive.'};
 const recipe={name:'Lamplighter’s Workshop',rooms:[
  {name:'Wickmakers’ Hall',description:'The floor smells of wax.',parent:-1,entrance:'door',terrain:'timber',guarded:false},
  {name:'Ember Cellar',description:'Copper pots line the walls.',parent:0,entrance:'trapdoor',terrain:'stone',guarded:true},
  {name:'Bell Archive',description:'A silent bell hangs overhead.',parent:0,entrance:'secret',terrain:'stone',guarded:false},
 ]};
 const story={...created.story,locations:['Chapter board','Lamplighter’s Workshop','Ember Cellar']};
 const proposal=(structures:unknown)=>({reply:'Here is a proposed tale.',guide:{proposal:{baseVersion:7,narrator:null,hero:null,story:{...story,structures}}}});
 const result=parseCreationResult(proposal([{chapter:2,recipe}]),guide);
 assert.ok(result?.guide?.proposal?.story);
 const reviewed=result.guide.proposal.story;
 const required=reviewed.structures?.[0];
 assert.equal(required?.chapter,1);
 assert.deepEqual(required?.recipe.rooms.slice(1).map(r=>[r.name,r.parent,r.entrance,r.terrain,r.guarded]),
  [['Ember Cellar',0,'door','stone',true],['Bell Archive',0,'door','stone',false]]);
 assert.deepEqual(parseBlueprint({...created,story:reviewed})?.story,reviewed);
 assert.equal(parseCreationResult(proposal([]),guide),null);
 assert.equal(parseCreationResult(proposal([{chapter:1,recipe:{...recipe,rooms:recipe.rooms.slice(0,2)}}]),guide),null);
 assert.equal(parseCreationResult(proposal([{chapter:1,recipe},{chapter:1,recipe}]),guide),null);
 const refinement=parseCreationResult(proposal([]),{...guide,story:reviewed,message:'Make the narration more hopeful.'});
 assert.deepEqual(refinement?.guide?.proposal?.story?.structures,reviewed.structures);
 const direct=parseCreationResult({reply:'Here is the tale.',story:{...story,structures:[{chapter:2,recipe}]}},
  {...guide,action:'story',message:'',prompt:guide.message});
 assert.deepEqual(direct?.story?.structures,reviewed.structures);
});

test('unfinished drafts can be discussed but never start a game, and typed names are trimmed on the way in',()=>{
 const made=blueprint();
 const unfinished={...made,narrator:{...made.narrator,name:'',persona:'',personality:[]}};
 assert.equal(parseBlueprint({narrator:unfinished.narrator,story:unfinished.story,hero:unfinished.hero}),null);
 assert.ok(parseCreationRequest({...request,action:'guide',focus:'hero',draftVersion:6,narrator:unfinished.narrator}));
 const submitted=parseCreationRequest({...request,action:'guide',focus:'hero',draftVersion:7,narrator:{...made.narrator,name:'Morrow '},story:{...made.story,synopsis:'First sentence.\n\nSecond sentence. '},hero:{...made.hero,name:'Mira '}})!;
 assert.equal(submitted.narrator!.name,'Morrow');assert.equal(submitted.story!.synopsis,'First sentence. Second sentence.');
});

test('guide request and response validators reject missing versions, empty changes and injected rules',()=>{
 const guide:CreationRequest={...request,action:'guide',focus:'story',draftVersion:2};
 assert.equal(parseCreationRequest({...guide,draftVersion:undefined}),null);assert.equal(parseCreationRequest({...guide,draftVersion:-1}),null);assert.equal(parseCreationRequest({...guide,draftVersion:2.5}),null);
 assert.equal(parseCreationRequest({...guide,focus:'inventory'}),null);
 const proposal={baseVersion:2,narrator:null,story:blueprint().story,hero:null};
 assert.ok(parseCreationResult({reply:'Shall we keep these traits?',guide:{proposal}},guide));
 for(const changes of [{baseVersion:1},{narrator:DEFAULT_GUIDE},{story:null},{hero:{...blueprint().hero,hp:999}},{execute:'start-game'}])assert.equal(parseCreationResult({reply:'Shall we keep these traits?',guide:{proposal:{...proposal,...changes}}},guide),null);
 assert.ok(parseCreationResult({reply:'Which traits appeal to you?',guide:{proposal:null}},guide));
});

test('guide speaker is a complete confirmed profile',()=>{
 const guide:CreationRequest={...request,action:'guide',focus:'story',draftVersion:2,guideNarrator:DEFAULT_GUIDE,narrator:{...DEFAULT_GUIDE,name:'',personality:['Sarcastic'],avatar:{form:'cat',accessory:'glasses'}}};
 const parsed=parseCreationRequest(guide)!;
 assert.deepEqual(parsed.guideNarrator,DEFAULT_GUIDE);assert.equal(parsed.narrator!.name,'');assert.equal(parsed.narrator!.avatar!.form,'cat');
 for(const changes of [{name:''},{voice:'arbitrary-provider-id'},{avatar:{form:'cat',accessory:'glasses',url:'https://evil.test'}},{hp:999}])assert.equal(parseCreationRequest({...guide,guideNarrator:{...DEFAULT_GUIDE,...changes}}),null);
 parsed.guideNarrator!.personality.push('Changed');assert.deepEqual(DEFAULT_GUIDE.personality,['Patient','Curious']);
});

test('multiline conversation history remains usable on the next creation turn without relaxing boundaries',()=>{
 const history=[{role:'player' as const,text:'A floating city.\n\nNo spiders.\t Keep it gentle.'}];
 const parsed=parseCreationRequest({...request,history})!;
 assert.equal(parsed.history[0].text,'A floating city. No spiders. Keep it gentle.');assert.equal(history[0].text,'A floating city.\n\nNo spiders.\t Keep it gentle.');
 assert.ok(parseCreationRequest({...parsed,action:'guide',focus:'story',draftVersion:1,message:'Make it moonlit.'}));
 for(const text of ['<script>evil</script>','A city.\u0000More text.','x'.repeat(401),'\n\t '])assert.equal(parseCreationRequest({...request,history:[{role:'player',text}]}),null);
});

const moonWorld:StoryBlueprint={title:'The Moon’s Shattered Way',synopsis:'A moonlit woodland of dim gateways.',timeline:'Tonight',world:'Moonwell',biome:'woodland',
 locations:['Moonwell Clearing','Silverbough Trail','Hollow-Moon Rise'],
 encounters:[{chapter:1,enemies:[{name:'Prism slime',art:'sealwax-ooze',role:'melee'}],event:{name:'Moonlit glimmer',description:'Light ripples.',kind:'relief'}},
  {chapter:2,enemies:[{name:'Moss-goblin',art:'moss-goblin',role:'melee'}],event:null},{chapter:3,enemies:[{name:'Root-guardian',art:'root-guardian',role:'melee'}],event:null}]};

test('a world planned for three places can be played Short: its places and fights fold into one chapter',()=>{
 const short=fitStoryToLength(moonWorld,1);
 assert.equal(lastPlannedChapter(short),1);
 assert.ok(parseStory(short),'the folded world still passes the world validator');
 assert.deepEqual(short.locations,['Hollow-Moon Rise'],'the finale keeps the last place of the world');
 assert.deepEqual(short.encounters!.map(e=>e.chapter),[1]);
 assert.deepEqual(short.encounters![0].enemies.map(e=>e.name),['Prism slime','Moss-goblin','Root-guardian'],'no planned creature is lost');
 assert.equal(short.encounters![0].event?.name,'Moonlit glimmer');
 const setup=blueprint(),game=createGame([{id:'you',name:setup.hero.name,heroClass:setup.hero.heroClass,color:setup.hero.color,bot:false}],{...DEFAULT_OPTIONS,duration:'short',creation:{...setup,story:short}});
 assert.equal(game.status,'playing');
 assert.equal(fitStoryToLength(moonWorld,3),moonWorld,'a world that fits is unchanged');
});

test('five places fold into a three-chapter adventure without breaking the validator',()=>{
 const five:StoryBlueprint={...moonWorld,locations:['One','Two','Three','Four','Five'],
  encounters:[1,2,3,4,5].map(chapter=>({chapter,enemies:[{name:`Beast ${chapter}`,art:'moss-goblin' as const,role:'melee' as const},{name:`Imp ${chapter}`,art:'bramble-imp' as const,role:'ranged' as const}],event:null})),
  structures:[{chapter:2,recipe:{name:'Hut',rooms:[{name:'Hut',description:'A hut.',entrance:'door',terrain:'timber',parent:-1,guarded:false}]}},{chapter:3,recipe:{name:'Tower',rooms:[{name:'Tower',description:'A tower.',entrance:'door',terrain:'stone',parent:-1,guarded:false}]}}]};
 const fitted=fitStoryToLength(five,3);
 assert.ok(parseStory(fitted));assert.equal(lastPlannedChapter(fitted),3);
 assert.equal(fitted.locations.length,3);assert.equal(fitted.locations.at(-1),'Five');
 assert.ok(fitted.encounters!.every(e=>e.enemies.length<=3));
 assert.deepEqual(fitted.structures!.map(s=>s.chapter),[2],'one building per chapter: the first one planned for it stays');
});
