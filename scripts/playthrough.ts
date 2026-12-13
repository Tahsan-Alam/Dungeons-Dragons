// Rehearse entire games without a browser, provider key or network.
// node --experimental-strip-types scripts/playthrough.ts [seeds per setting] [--starter]
import assert from 'node:assert/strict';
import {simulatedParty} from '../game/balance.ts';
import {narratorTone} from '../game/creation.ts';
import {applyAction, createGame, runBots} from '../game/engine.ts';
import {gameMasterProfile} from '../game/game-master.ts';
import {suggestTurn} from '../game/guidance.ts';
import {companion} from '../game/party.ts';
import {HEROES, TALES} from '../game/presets.ts';
import {questPlan} from '../game/quest-plan.ts';
import {appendReplay, iterateReplay, newReplay} from '../game/replay.ts';
import {DEFAULT_OPTIONS, HERO_CLASSES, type Difficulty, type GameOptions, type PlayerSpec} from '../game/types.ts';

type Scenario = Required<Pick<GameOptions,'duration'|'rules'|'difficulty'>> & {size:number};
const starter = process.argv.includes('--starter');
const args = process.argv.slice(2).filter(arg=>arg!=='--starter');
const count = Number(args[0]??3);
if(args.length>1||!Number.isSafeInteger(count)||count<1)throw new Error('Supply a positive number of seeds and optionally --starter.');

function start({difficulty,duration,rules,size}:Scenario, i:number){
 const seed = 'advice-'+i;
 const options = {...DEFAULT_OPTIONS,seed,rules,difficulty,duration,aiEnabled:false,companions:size-1};
 if(starter){
  const hero = HEROES.find(h=>h.id==='corin')!.profile;
  const narrator = gameMasterProfile('steady');
  const {story} = questPlan(TALES[0].story,duration);
  const party:PlayerSpec[] = [{id:'you',name:hero.name,heroClass:hero.heroClass,color:hero.color,bot:false}];
  party.push(companion(party,'cleric','companion-0'));
  party.push(companion(party,'ranger','companion-1'));
  return createGame(party,{...options,biome:story.biome,narrator:narratorTone(narrator),creation:{hero,story,narrator}});
 }
 const party = simulatedParty(size,i);
 party[0].bot = false;
 party[0].heroClass = HERO_CLASSES[i%HERO_CLASSES.length];
 const regions = ['woodland','coast','ruins'] as const;
 return createGame(party,{...options,biome:regions[i%regions.length]});
}

function run(scenario:Scenario, i:number){
 const initial = start(scenario,i);
 const playerId = starter?'you':'p0';
 const label = JSON.stringify({...scenario,seed:initial.options.seed});
 // Sample every twelfth seed for replay so large balance sweeps stay practical.
 let archive = i%12===0?newReplay(initial):null;
 let game = runBots(initial), actions=0;
 while(game.status==='playing'){
  assert.ok(actions<420,'Quest did not finish within 420 actions '+label);
  const suggestion = suggestTurn(game,playerId);
  assert.ok(suggestion,'No legal suggestion at action '+actions+' '+label);
  const {action} = suggestion;
  game = runBots(applyAction(game,playerId,action));
  if(archive)archive=appendReplay(archive,{type:'action',playerId,action});
  actions++;
 }
 if(archive){
  let last;
  for(const frame of iterateReplay(archive))last=frame;
  assert.equal(last?.status,game.status,'Replay outcome '+label);
  assert.equal(last?.rng,game.rng,'Replay random state '+label);
  assert.equal(last?.eventSequence,game.eventSequence,'Replay event count '+label);
 }
 return {won:game.status==='victory',actions,replayed:!!archive};
}

const difficulties:Difficulty[] = starter?['story','adventurer']:['story','adventurer','heroic'];
const rows = [];
for(const difficulty of difficulties)for(const size of starter?[3]:[1,3])
 for(const rules of starter?['simple'] as const:['simple','classic'] as const)
 for(const duration of starter?['short','standard'] as const:['short','standard','long'] as const){
  const scenario = {difficulty,size,rules,duration};
  let wins=0,actions=0,replays=0;
  for(let i=0;i<count;i++){
   const result=run(scenario,i);
   wins+=Number(result.won);actions+=result.actions;replays+=Number(result.replayed);
  }
  rows.push({...scenario,wins,losses:count-wins,actions,meanActions:actions/count,replays});
 }
console.log(JSON.stringify({starter,seedsPerSetting:count,adventures:count*rows.length,rows},null,2));
