import {test} from 'node:test';
import assert from 'node:assert/strict';
import {simulate,simulatedParty} from './balance.ts';
import {createGame,runBots} from './engine.ts';
import {DEFAULT_OPTIONS} from './types.ts';

test('companions break the six-hero guard loop even from the original blocked position',()=>{
 const initial=createGame(simulatedParty(6,10),{...DEFAULT_OPTIONS,seed:'balance-simple-10',duration:'standard',difficulty:'adventurer',companions:5});
 const blocked=runBots(runBots({...initial,tactics:1}));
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
 assert.ok(story.winRate>=0.85,`Story wins ${story.winRate}`);
 assert.ok(adventurer.winRate>=0.4&&adventurer.winRate<=0.95,`Adventurer wins ${adventurer.winRate}`);
 assert.ok(heroic.winRate<=adventurer.winRate,`Heroic (${heroic.winRate}) is no easier than Adventurer (${adventurer.winRate})`);
 assert.ok(adventurer.downsPerChapter>story.downsPerChapter,'heroes fall more often on Adventurer than on Story');
 assert.ok(adventurer.meanHealthLeft<story.meanHealthLeft,'Adventurer fights cost more health');
});

test('a fight is sized to the party: a lone hero on Story usually wins',()=>{
 const alone=simulate(12,{rules:'simple',duration:'short',difficulty:'story'},1);
 assert.ok(alone.winRate>=0.6,`a lone hero wins ${alone.winRate}`);
});
