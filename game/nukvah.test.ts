import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyAction,createGame,runBots} from './engine.ts';
import {creationFixture,lastPlannedChapter,parseCreationRequest,parseCreationResult,parseNarrator,WORLD_PROMPT_LIMIT,type CreationRequest,type StoryBlueprint} from './creation.ts';
import {appendReplay,newReplay,reconstructReplay} from './replay.ts';
import {hash} from './seed.ts';
import {DEFAULT_OPTIONS,type GameAction} from './types.ts';
import {NUKVAH_PERSONALITIES,nukvahProfile,type NukvahPersonality} from './nukvah.ts';

const worldBrief = 'A coastal city named Veyra. Chapter 1 has a tower called the Bellhouse. Its first room has two doors. Monsters: glass wolves and a salt wisp. Event: a tidal storm.';
const request: CreationRequest = {action:'story',scope:'nukvah',requestId:'world',enabled:false,prompt:worldBrief,message:'',traits:{},history:[],narrator:nukvahProfile('steady')};
const hero = {name:'Ren',heroClass:'guardian' as const,color:'#edcf75',background:'A traveler seeking a safe harbor.',personality:['Patient']};
const players = [{...hero,id:'you',bot:false}];
const world = creationFixture(request).story!;
const start = (disposition: NukvahPersonality, story: StoryBlueprint = world) => createGame(players, {
 ...DEFAULT_OPTIONS,seed:'nukvah-contrast',biome:story.biome,companions:0,creation:{narrator:nukvahProfile(disposition),story,hero},
});

test('only the allowlisted personality changes the fixed Nukvah profile',()=>{
 for(const choice of Object.keys(NUKVAH_PERSONALITIES) as NukvahPersonality[]){
  const profile=nukvahProfile(choice);
  assert.deepEqual(parseNarrator(structuredClone(profile)),profile);
  for(const change of [{name:'Other'},{persona:'Another story.'},{appearance:['A wizard']},{portrait:'a'.repeat(32)},{disposition:'random'}]){
   assert.equal(parseNarrator({...profile,...change}),null);
  }
 }
 assert.ok(parseCreationRequest({...request,prompt:'a'.repeat(WORLD_PROMPT_LIMIT)}));
 assert.equal(parseCreationRequest({...request,prompt:'a'.repeat(WORLD_PROMPT_LIMIT+1)}),null);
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
  const due=disposition==='mischievous'?2+hash(game.options.seed+'|event|0')%3:NUKVAH_PERSONALITIES[disposition].eventRound;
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
