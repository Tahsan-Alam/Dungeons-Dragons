import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyAction,createGame,runBots} from './engine.ts';
import {creationFixture,lastPlannedChapter,parseCreationRequest,parseCreationResult,parseNarrator,WORLD_PROMPT_LIMIT,type CreationRequest,type StoryBlueprint} from './creation.ts';
import {appendReplay,newReplay,reconstructReplay} from './replay.ts';
import {hash} from './seed.ts';
import {DEFAULT_OPTIONS,type GameAction} from './types.ts';
import {GAME_MASTER_PERSONALITIES,GAME_MASTER_TITLE,gameMasterName,gameMasterProfile,type GameMasterPersonality} from './game-master.ts';
import {castMaster,masterVoice} from './master-voice.ts';

const worldBrief = 'A coastal city named Veyra. Chapter 1 has a tower called the Bellhouse. Its first room has two doors. Monsters: glass wolves and a salt wisp. Event: a tidal storm.';
const request: CreationRequest = {action:'story',scope:'game-master',requestId:'world',enabled:false,prompt:worldBrief,message:'',traits:{},history:[],narrator:gameMasterProfile('steady')};
const hero = {name:'Ren',heroClass:'guardian' as const,color:'#edcf75',background:'A traveler seeking a safe harbor.',personality:['Patient']};
const players = [{...hero,id:'you',bot:false}];
const world = creationFixture(request).story!;
const start = (disposition: GameMasterPersonality, story: StoryBlueprint = world, name?: string) => createGame(players, {
 ...DEFAULT_OPTIONS,seed:'gm-setup-contrast',biome:story.biome,companions:0,creation:{narrator:gameMasterProfile(disposition,name),story,hero},
});

test('portrait, custom age and explicit choice cast a voice without changing personality or turn rules',()=>{
 assert.equal(castMaster('wizard'),'elder-man');
 assert.equal(castMaster('witch'),'elder-woman');
 assert.equal(castMaster('sprite','An old guy with a big hat'),'elder-man');
 assert.equal(castMaster('wizard','A young man in robes'),'light');
 assert.equal(castMaster('wizard','A 25-year-old man'),'light');
 assert.equal(castMaster('wizard','A 40-year-old woman'),'warm');
 assert.equal(castMaster('jester','A 75-year-old man'),'elder-man');
 assert.equal(castMaster('warden','A lady aged 73'),'elder-woman');
 assert.equal(castMaster('pirate','A woman with a bright soprano voice'),'bright');
 const narrator={...gameMasterProfile('compassionate','Private','wizard'),portrait:'c'.repeat(32)};
 assert.equal(masterVoice(narrator,'An elderly gentleman'),'elder-man');
 const choice={...narrator,voiceStyle:'warm' as const};
 assert.equal(masterVoice(choice,'An elderly gentleman'),'warm');
 assert.deepEqual(parseNarrator(choice),choice);
 for(const invalid of ['unknown','__proto__',null,5,{}])assert.equal(parseNarrator({...choice,voiceStyle:invalid}),null);
 const make=(guide:typeof narrator)=>createGame(players,{
  ...DEFAULT_OPTIONS,seed:'voice-test',biome:world.biome,companions:0,creation:{narrator:guide,story:world,hero},
 });
 const game=make(choice),base=make(narrator);
 assert.deepEqual({...game,options:base.options},base);
 assert.deepEqual(reconstructReplay(newReplay(game))[0].options.creation?.narrator,choice);
});

test('only the allowlisted personality changes the Game Master’s fixed traits',()=>{
 for(const choice of Object.keys(GAME_MASTER_PERSONALITIES) as GameMasterPersonality[]){
  const profile=gameMasterProfile(choice);
  assert.deepEqual(parseNarrator(structuredClone(profile)),profile);
  for(const change of [{name:'Other'},{persona:'Another story.'},{appearance:['A wizard']},{portrait:'a'.repeat(32)},{disposition:'random'}]){
   assert.equal(parseNarrator({...profile,...change}),null);
  }
 }
 assert.ok(parseCreationRequest({...request,prompt:'a'.repeat(WORLD_PROMPT_LIMIT)}));
 assert.equal(parseCreationRequest({...request,prompt:'a'.repeat(WORLD_PROMPT_LIMIT+1)}),null);
});

test('a custom name survives validation and replay while the same seed plays identically',()=>{
 const unnamed=start('mischievous'),named=start('mischievous',world,'  Maris  Vale  ');
 const profile=named.options.creation!.narrator;
 assert.equal(gameMasterName(profile),'Maris Vale');
 assert.equal(gameMasterName(unnamed.options.creation!.narrator),GAME_MASTER_TITLE);
 assert.deepEqual(parseNarrator(profile),profile);
 assert.deepEqual(reconstructReplay(newReplay(named))[0].options.creation?.narrator,profile);
 assert.deepEqual({...named,options:unnamed.options},unnamed);
 assert.deepEqual(creationFixture({...request,narrator:gameMasterProfile('steady','Maris Vale')}),creationFixture(request));
 for(const displayName of ['<b>Maris</b>','Ash\nVale','x'.repeat(29),'   '])assert.equal(parseNarrator({...profile,displayName}),null);
});

test('older fixed guide profiles fall back to the title and retain personality',()=>{
 const current=gameMasterProfile('severe');
 const old={...current,name:'An Older Name',persona:'An Older Name, The Ever-Speaking One, guides travelers through their world and explains their purpose and objectives.'};
 assert.equal(gameMasterName(old),GAME_MASTER_TITLE);
 assert.deepEqual(parseNarrator(old),current);
});

test('world prompts and follow-ups use the same bounded plan for the what',()=>{
 assert.equal(world.world,'Veyra');
 assert.equal(world.biome,'coast');
 assert.equal(world.structures?.[0].recipe.name,'the Bellhouse');
 assert.deepEqual(world.structures?.[0].recipe.rooms.slice(1).map(room=>[room.parent,room.entrance]),[[0,'door'],[0,'door']]);
 assert.deepEqual(world.encounters?.[0].enemies.map(enemy=>[enemy.name,enemy.art]),[['glass wolves','wolf'],['salt wisp','salt-wisp']]);
 assert.equal(world.encounters?.[0].event?.kind,'hazard');
 const follow:CreationRequest={...request,action:'guide',focus:'story',draftVersion:3,story:world,message:'Make the air smell like rain.'};
 const revision=creationFixture(follow).guide;
 assert.ok(revision?.proposal?.story);
 assert.equal(revision.proposal.baseVersion,3);
 assert.deepEqual(revision.proposal.story.encounters,world.encounters);
 assert.deepEqual(revision.proposal.story.structures,world.structures);
 assert.match(revision.proposal.story.synopsis,/smell like rain/);
 const dropped={...revision.proposal,story:{...revision.proposal.story,encounters:[]}};
 const recovered=parseCreationResult({reply:'The air smells of rain.',guide:{proposal:dropped}},follow);
 assert.deepEqual(recovered?.guide?.proposal?.story?.encounters,world.encounters);
 const noStructures=creationFixture({...follow,message:'Remove all optional structures. No structures.'}).guide?.proposal?.story;
 assert.deepEqual(noStructures?.structures,[]);
 assert.equal(noStructures?.allowOptionalStructures,false);
 const optionalOnly=creationFixture({...follow,message:'Remove all optional structures.'}).guide?.proposal?.story;
 assert.equal(optionalOnly?.allowOptionalStructures,false);
 assert.deepEqual(optionalOnly?.structures,world.structures);
 assert.equal(creationFixture({...follow,message:'Who created you?'}).guide?.proposal,null);
});

test('invalid encounters and out-of-range chapters cannot be installed',()=>{
 const draft={...world,encounters:[{chapter:5,enemies:world.encounters![0].enemies,event:null}]};
 assert.equal(lastPlannedChapter(draft),5);
 assert.throws(()=>start('steady',draft),/includes every requested chapter/);
 const malformed={...world,encounters:[{...world.encounters![0],enemies:[{name:'Fake',art:'wolf',role:'melee',speed:99}]}]};
 assert.equal(parseCreationResult({reply:'A world is ready.',story:malformed},request),null);
 assert.equal(parseCreationResult({reply:'A world is ready.',story:{...world,encounters:[world.encounters![0],world.encounters![0]]}},request),null);
});

test('personalities change the how while keeping the approved world and creature art',()=>{
 const severe=start('severe'),kind=start('compassionate');
 const foes=(game:ReturnType<typeof start>)=>game.actors.filter(actor=>actor.enemy);
 assert.deepEqual(severe.tiles,kind.tiles);
 assert.deepEqual(severe.options.creation?.story,kind.options.creation?.story);
 assert.deepEqual(foes(severe).map(foe=>[foe.name,foe.realmArt]),foes(kind).map(foe=>[foe.name,foe.realmArt]));
 assert.ok(foes(severe).some(foe=>foe.name.startsWith('glass wolves')&&foe.realmArt));
 assert.equal(foes(severe)[0].speed,foes(kind)[0].speed+1);
 assert.equal(severe.actors[0].potions,1);
 assert.equal(kind.actors[0].potions,3);
 assert.notEqual(severe.events[0].text,kind.events[0].text);
});

test('chapter events fire once at the personality round and are deterministic on replay',()=>{
 for(const disposition of ['severe','compassionate','mischievous'] as const){
  let game=start(disposition),replay=newReplay(game);
  const due=disposition==='mischievous'?2+hash(game.options.seed+'|event|0')%3:GAME_MASTER_PERSONALITIES[disposition].eventRound;
  const play=(action:GameAction)=>{
   game=runBots(applyAction(game,'you',action));
   replay=appendReplay(replay,{type:'action',playerId:'you',action});
  };
  for(let round=1;round<=due;round++){
   if(round===due)assert.equal(game.realmEventScene,0);
   else assert.equal(game.realmEventScene,undefined);
   assert.equal(game.round,round);
   play({type:'guard'});
   play({type:'end'});
  }
  assert.equal(game.events.filter(event=>event.text.startsWith('a tidal storm.')).length,1);
  assert.deepEqual(reconstructReplay(replay).at(-1),game);
 }
});

test('player briefs accept 3,000 characters without raising the generated reply limit',()=>{
 for(const action of ['master','story','hero','heroes'] as const){
  const prompt='Under the stars.\n'.padEnd(2999,'x')+'🌙';
  const input={...request,action,prompt,roll:0,story:world};
  assert.equal(parseCreationRequest(input)?.prompt,prompt,action);
  assert.equal(parseCreationRequest({...input,prompt:prompt+'x'}),null);
 }
});
