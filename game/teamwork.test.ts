import assert from 'node:assert/strict';
import test from 'node:test';
import {applyAction,attackCheck,createGame,runBots} from './engine.ts';
import {guidanceFixture,suggestTurn} from './guidance.ts';
import {appendReplay,newReplay,reconstructReplay} from './replay.ts';
import {coverFrom,enemyHealth,openingFrom} from './teamwork.ts';
import {DEFAULT_OPTIONS,HERO_COLORS} from './types.ts';
import {attackForecast,prepareAttackRoll} from '../app/ui/attack-roll.ts';
import {movePreview} from '../app/ui/move-preview.ts';
import {nextSummary,startSummary} from '../app/ui/turn-summary.ts';

function field(){
 const game=createGame(['Ren','Corin'].map((name,i)=>({id:name,name,heroClass:'knight',bot:false,color:HERO_COLORS[i]})),
  {...DEFAULT_OPTIONS,rules:'simple',difficulty:'story',seed:'cooperation',companions:0});
 const [a,b,foe]=game.actors;
 game.actors=[a,b,foe];
 game.turnOrder=[a.id,b.id,foe.id];
 game.activeActorId=a.id;
 game.width=8;game.height=6;
 game.tiles=Array.from({length:48},(_,i)=>({x:i%8,y:Math.floor(i/8),kind:'grass'}));
 Object.assign(a,{x:3,y:3,movement:6});
 Object.assign(b,{x:4,y:2});
 Object.assign(foe,{x:4,y:3,hp:100,maxHp:100,role:'archer',intent:{kind:'strike',targetId:b.id}});
 game.rng=123456;
 return game;
}

function setup(game=field()){
 const hit=applyAction(game,'Ren',{type:'attack',targetId:game.actors[2].id});
 return applyAction(hit,'Ren',{type:'end'});
}

test('a follow-up agrees across the GM, odds, dice, action summary and replay',()=>{
 const initial=field(),game=setup(initial);
 const [a,b,foe]=game.actors;
 const action={type:'attack' as const,targetId:foe.id};
 const before=structuredClone(game);
 const tip=suggestTurn(game,'Corin');
 assert.equal(tip?.opening?.foeId,foe.id);
 assert.deepEqual(tip?.action,action);
 assert.match(guidanceFixture(game,'How can we work together?','Corin'),/Ren.*\+3.*advantage/);
 assert.equal(openingFrom(game,a,foe),undefined);
 const forecast=attackForecast(game,b,foe);
 assert.equal(forecast.assist,'Ren');
 assert.equal(forecast.plus,6);
 assert.equal(prepareAttackRoll(game,b,action)?.mode,'advantage');
 assert.equal(attackForecast(game,b,{...foe,guarding:true}).mode,'normal');
 assert.deepEqual(game,before);
 const result=applyAction(game,'Corin',action);
 const strike=result.events.findLast(e=>e.attack)!.attack!;
 assert.equal(strike.assistedBy,a.id);
 assert.ok(strike.hit&&strike.damage>=7);
 assert.equal(result.actors[2].openedBy,undefined);
 assert.match(nextSummary(startSummary(game),result).message!.text,/follow-up with Ren/);
 let replay=newReplay(initial);
 replay=appendReplay(replay,{type:'action',playerId:'Ren',action});
 replay=appendReplay(replay,{type:'action',playerId:'Ren',action:{type:'end'}});
 replay=appendReplay(replay,{type:'action',playerId:'Corin',action});
 assert.deepEqual(reconstructReplay(replay).at(-1),result);
});

test('the GM offers a reachable move and leaves the decision to the player',()=>{
 const game=setup();
 const [,hero,foe]=game.actors;
 hero.x=1;
 const tip=suggestTurn(game,'Corin');
 assert.ok(tip?.opening&&tip.action.type==='move');
 assert.match(movePreview(game,hero,[hero,tip.action],foe.id).text,/Follow-up/);
 const moved=applyAction(game,'Corin',tip.action);
 assert.deepEqual(suggestTurn(moved,'Corin')?.action,{type:'attack',targetId:foe.id});
 hero.movement=0;
 assert.equal(suggestTurn(game,'Corin')?.opening,undefined);
});

test('the first attempt spends the opening even on a double natural one',()=>{
 const game=setup();
 game.rng=1;
 const result=applyAction(game,'Corin',{type:'attack',targetId:game.actors[2].id});
 const strike=result.events.findLast(e=>e.attack)!.attack!;
 assert.equal(strike.hit,false);
 assert.equal(strike.assistedBy,game.actors[0].id);
 assert.equal(result.actors[2].openedBy,undefined);
});

test('the opening expires on the first hero’s next turn and cannot cross boards',()=>{
 const game=setup();
 const [a,b,foe]=game.actors;
 const next=runBots(applyAction(game,'Corin',{type:'end'}));
 assert.equal(next.activeActorId,a.id);
 assert.equal(next.actors[2].openedBy,undefined);
 a.hp=0;
 assert.equal(openingFrom(game,b,foe),undefined);
 a.hp=a.maxHp;
 game.travel={boards:{},furthestScene:1};
 a.location='1:-1';
 assert.equal(openingFrom(game,b,foe),undefined);
});

test('adjacent Guard protects against a real strike, never stacks and ends on the guard’s turn',()=>{
 const initial=field();
 initial.actors[0].y=2;
 const game=applyAction(applyAction(initial,'Ren',{type:'guard'}),'Ren',{type:'end'});
 const [a,b,foe]=game.actors;
 assert.equal(coverFrom(game,b)?.id,a.id);
 assert.match(movePreview(game,b,[b,{x:5,y:2}]).text,/Leaving cover/);
 assert.equal(attackCheck({...game,actors:[...game.actors,{...a,id:'third',x:5}]},foe,b).ac,b.ac+2);
 const next=runBots(applyAction(game,'Corin',{type:'end'}));
 const strike=next.events.findLast(e=>e.attack)!.attack!;
 assert.equal(strike.coveredBy,a.id);
 assert.equal(strike.ac,b.ac+2);
 assert.equal(coverFrom(next,next.actors[1]),undefined);
});

test('new guardians and helpers survive ordinary blows but a critical power can still finish one',()=>{
 const game=field();
 for(const helper of [true,false])assert.equal(enemyHealth(game,3,helper),17);
 const foe=game.actors[2];
 foe.hp=foe.maxHp=enemyHealth(game,9);
 game.rng=15365;
 const result=applyAction(game,'Ren',{type:'ability',targetId:foe.id});
 assert.ok(result.events.findLast(e=>e.attack)?.attack?.critical);
 assert.equal(result.actors[2].hp,0);
});

test('edition four keeps previous health, Guard and attack rules',()=>{
 const initial=field();
 initial.tactics=4;
 assert.equal(enemyHealth(initial,4,true),4);
 const game=setup(initial);
 const [a,b,foe]=game.actors;
 assert.equal(foe.openedBy,undefined);
 a.y=b.y;a.guarding=true;
 assert.equal(attackCheck(game,foe,b).ac,b.ac);
 assert.equal(attackForecast(game,b,foe).plus,3);
});
