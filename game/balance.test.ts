import {test} from 'node:test';
import assert from 'node:assert/strict';
import {balanceReport,simulate,simulatedParty} from './balance.ts';
import {createGame,runBots} from './engine.ts';
import {DEFAULT_OPTIONS} from './types.ts';

test('early defeats are not Keeper fights and unfinished runs do not count as losses',()=>{
 const first={scene:0,rounds:3,healthLeft:0,downs:2,keeper:false};
 const report=balanceReport([
  {seed:'early',status:'defeat',chaptersReached:1,chapters:[first]},
  {seed:'win',status:'victory',chaptersReached:2,chapters:[first,{...first,scene:1,keeper:true,downs:0}]},
  {seed:'timeout',status:'playing',chaptersReached:1,chapters:[]},
 ]);
 assert.equal(report.unfinished,1);
 assert.equal(report.winRate,.5);
 assert.equal(report.keeperFights,1);
 assert.equal(report.keeperDownRate,0);
});

test('companions break the six-hero guard loop even from the original blocked position',()=>{
 const initial=createGame(simulatedParty(6,10),{...DEFAULT_OPTIONS,seed:'balance-simple-10',duration:'standard',difficulty:'adventurer',companions:5});
 // Edition 1 created this seed with six 16 HP foes. Restore those starting
 // values as well as its rules so this still exercises the original deadlock.
 const legacy=structuredClone(initial);
 legacy.tactics=1;
 for(const foe of legacy.actors.filter(a=>a.enemy)){foe.hp=foe.maxHp=16;delete foe.temper;}
 const blocked=runBots(runBots(legacy));
 assert.equal(blocked.status,'playing');
 assert.equal(blocked.scene,2);
 assert.equal(blocked.actors.filter(a=>!a.enemy&&a.hp>0).length,1);
 assert.notEqual(runBots({...blocked,tactics:initial.tactics}).status,'playing');
 assert.notEqual(runBots(runBots(initial)).status,'playing');
});

// Whole adventures played by the scripted companions. People play better than the companions, so these bounds sit below
// what a player experiences; they exist to catch a change that makes a difficulty trivial or hopeless.
test('difficulty is ordered: Story is gentle, Adventurer is a real fight, Heroic is harder still',()=>{
 const story=simulate(12,{rules:'simple',duration:'standard',difficulty:'story'});
 const adventurer=simulate(12,{rules:'simple',duration:'standard',difficulty:'adventurer'});
 const heroic=simulate(12,{rules:'simple',duration:'standard',difficulty:'heroic'});
 assert.equal(story.unfinished+adventurer.unfinished+heroic.unfinished,0);
 for(const report of [story,adventurer,heroic]){
  assert.ok(report.fullHealthHits>0&&report.oneHitDefeats/report.fullHealthHits<0.05,'one-hit defeats stay rare');
  assert.ok(report.followUps>=report.games,'companions routinely cooperate');
 }
 assert.ok(adventurer.keeperFights>0);
 assert.ok(story.winRate>=0.85,`Story wins ${story.winRate}`);
 assert.ok(adventurer.winRate>=0.4&&adventurer.winRate<=0.95,`Adventurer wins ${adventurer.winRate}`);
 assert.ok(heroic.winRate<=adventurer.winRate,`Heroic (${heroic.winRate}) is no easier than Adventurer (${adventurer.winRate})`);
 assert.ok(adventurer.downsPerChapter>story.downsPerChapter,'heroes fall more often on Adventurer than on Story');
 assert.ok(adventurer.meanHealthLeft<story.meanHealthLeft,'Adventurer fights cost more health');
});

test('a fight is sized to the party: a lone hero on Story usually wins',()=>{
 const alone=simulate(12,{rules:'simple',duration:'short',difficulty:'story'},1);
 assert.equal(alone.followUps,0);
 assert.ok(alone.winRate>=0.6,`a lone hero wins ${alone.winRate}`);
});
