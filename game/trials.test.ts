import assert from 'node:assert/strict';
import test from 'node:test';
import {applyAction,createGame} from './engine.ts';
import {guidanceFixture} from './guidance.ts';
import {epilogue} from './deeds.ts';
import {fixtureChoice,trialChoices} from './legal-actions.ts';
import {appendReplay,newReplay,reconstructReplay} from './replay.ts';
import {openingFrom} from './teamwork.ts';
import {ideaSkill,trialOptions} from './trials.ts';
import {DEFAULT_OPTIONS,type GameState,type Skill} from './types.ts';
import {interpretIdea} from '../app/ui/ask-game-master.ts';

function encounter(){
 const game=createGame([{id:'a',name:'Ada',heroClass:'rogue',bot:false,color:'#eee'},
  {id:'b',name:'Bea',heroClass:'bard',bot:false,color:'#def'}],
  {...DEFAULT_OPTIONS,seed:'stone',difficulty:'story',duration:'standard',companions:0});
 const [a,b,foe]=game.actors;
 game.actors=[a,b,foe];
 game.activeActorId=a.id;game.turnOrder=[a.id,b.id,foe.id];game.rng=15365;
 game.tiles=game.tiles.map(t=>({...t,kind:'grass'}));
 Object.assign(a,{x:1,y:3,movement:6,potions:1});
 Object.assign(b,{x:1,y:2});
 Object.assign(foe,{x:3,y:3,hp:20,maxHp:20,role:'brute'});
 return game;
}
const plan=(game:GameState,skill:Skill)=>trialOptions(game,game.actors[0]).find(p=>p.action.skill===skill)!;

test('a free-form idea previews a legal check, with no changes or RNG draws',async()=>{
 const game=encounter(),before=structuredClone(game);
 const choices=trialChoices(game,'a'),text='I throw a pebble to distract the guard';
 const proposed=await interpretIdea(text,trialOptions(game,game.actors[0]),null,null,new AbortController().signal);
 assert.ok(proposed);
 assert.equal(proposed.chance,65);
 assert.equal(proposed.action.skill,'divert');
 assert.deepEqual(choices.find(c=>c.id===fixtureChoice(text,choices))?.action,proposed.action);
 assert.deepEqual(trialChoices(game,'b'),[]);
 for(const input of ['I win','do not search','I distract and heal','I never negotiate'])assert.equal(ideaSkill(input),undefined);
 assert.deepEqual(game,before);
});

test('a diversion makes one opening for a different hero and the committed roll replays exactly',()=>{
 const game=encounter();
 game.actors[2].guarding=true;
 const action=plan(game,'divert').action;
 const next=applyAction(game,'a',action);
 const [a,b,foe]=next.actors;
 assert.equal(next.trials?.[0].roll,20);
 assert.equal(next.events.findLast(e=>e.kind==='roll')?.check?.name,'Deception');
 assert.equal(foe.guarding,false);
 assert.ok(foe.exposed&&a.actionUsed);
 assert.equal(openingFrom(next,b,foe),a);
 assert.equal(openingFrom(next,a,foe),undefined);
 assert.match(next.events.findLast(e=>e.kind==='roll')!.text,/Ada passes Deception.*20 \+ 5 = 25 vs DC 13/);
 assert.deepEqual(reconstructReplay(appendReplay(newReplay(game),{type:'action',playerId:'a',action})).at(-1),next);
});

test('a miss spends one party attempt and the action, leaving movement and inventory alone',()=>{
 const game=encounter();game.rng=1;
 const action=plan(game,'search').action;
 const next=applyAction(game,'a',action);
 assert.equal(next.trials?.[0].success,false);
 assert.equal(next.actors[0].potions,1);
 assert.equal(next.actors[0].movement,6);
 assert.ok(next.actors[0].actionUsed);
 assert.throws(()=>applyAction(next,'a',action),/no longer/);
 const other=applyAction(next,'a',{type:'end'});
 assert.equal(other.activeActorId,other.actors[1].id);
 assert.throws(()=>applyAction(other,'b',{...action,subjectId:other.activeActorId}),/no longer/);
 assert.equal(applyAction(encounter(),'a',action).actors[0].potions,2);
});

test('blocked, remote, outdated and forged checks are rejected before rolling',()=>{
 const game=encounter(),action=plan(game,'divert').action;
 assert.throws(()=>applyAction({...game,tactics:6},'a',action),/no longer/);
 assert.throws(()=>applyAction(game,'b',action),/not your turn/);
 assert.throws(()=>applyAction(game,'a',{...action,subjectId:game.activeActorId}),/no longer/);
 game.tiles[game.width*3+2].kind='wall';
 assert.throws(()=>applyAction(game,'a',action),/no longer/);
 game.actors[1].hp=2;
 const rescue=plan(game,'protect').action;
 const saved=applyAction(game,'a',rescue);
 assert.ok(saved.actors[1].guarding&&saved.actors[1].hp===6);
 game.actors[1].location='1:-1';
 assert.throws(()=>applyAction(game,'a',rescue),/no longer/);
 assert.equal(game.rng,15365);
});

test('only wounded ordinary foes can yield, while an announced Keeper move can be interrupted',()=>{
 const game=encounter(),foe=game.actors[2];
 assert.equal(plan(game,'parley'),undefined);
 foe.hp=10;foe.role='minion';
 assert.equal(plan(game,'parley'),undefined);
 foe.role='brute';foe.keeper='wolf';
 assert.equal(plan(game,'parley'),undefined);
 assert.equal(plan(game,'disrupt'),undefined);
 foe.plan={move:'hunt',tiles:[{x:1,y:3}],round:game.round};
 const action=plan(game,'disrupt').action;
 const next=applyAction(game,'a',action);
 assert.ok(!next.actors[2].plan&&next.actors[2].keeperRest);
 assert.ok(applyAction({...game,rng:1},'a',action).actors[2].plan);
 delete foe.plan;
 assert.throws(()=>applyAction(game,'a',action),/no longer/);
});

test('mercy and the scout leave distinct, verifiable benefits on the next board',()=>{
 const game=encounter();
 game.actors[2].hp=8;game.round=2;
 const helped=applyAction(game,'a',{type:'decide',choice:'escort'});
 const spared=applyAction(helped,'a',plan(helped,'parley').action);
 assert.ok(spared.actors[2].defeated);
 assert.match(spared.trials![0].outcome,/leaves alive/);
 assert.equal(epilogue(spared),'');
 assert.match(epilogue({...spared,status:'victory'}),/kept your word, Ada/);
 assert.match(epilogue({...helped,status:'victory'}),/scout you rescued/);
 spared.chest.opened=true;spared.relics=1;
 Object.assign(spared.actors[0],spared.exit);
 const next=applyAction(spared,'a',{type:'advance'});
 assert.ok(next.events.some(e=>e.text.includes('cache marks')&&e.text.includes('mercy')));
 assert.match(guidanceFixture(next,'What do you remember?','a'),/scout.*leaves alive/);
 const a=next.actors[0],foe=next.actors.find(t=>t.enemy)!;
 Object.assign(a,{potions:1,actionUsed:false,x:1,y:3});
 Object.assign(foe,{x:2,y:3,hp:1,role:'brute'});
 next.tiles[3*next.width+2].kind='grass';
 next.activeActorId=a.id;
 assert.equal(plan(next,'search').bonus,7);
 assert.equal(plan(next,'parley').bonus,4);
 assert.equal(plan(next,'divert').bonus,5);
});
