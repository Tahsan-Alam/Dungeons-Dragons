import test from 'node:test';
import assert from 'node:assert/strict';
import {applyAction,attackCheck,createGame,getReachable,hasLineOfSight} from './engine.ts';
import {decisionEcho,dilemma,isDecision} from './decisions.ts';
import {movementPath,movementSearch} from './movement.ts';
import {appendReplay,newReplay,reconstructReplay} from './replay.ts';
import {burstTargets,pushPath} from './terrain.ts';
import {DEFAULT_OPTIONS,type HeroClass} from './types.ts';
import {attackForecast} from '../app/ui/attack-roll.ts';
import {planActorMotions} from '../app/ui/board-motion.ts';
import {movePreview} from '../app/ui/move-preview.ts';
import {suggestTurn} from './guidance.ts';
import {playerBoard} from './travel.ts';

function field(heroClass:HeroClass='knight'){
 const game=createGame([{id:'a',name:'Ada',heroClass,bot:false,color:'#eee'},
  {id:'b',name:'Bea',heroClass:'rogue',bot:false,color:'#def'}],
  {...DEFAULT_OPTIONS,seed:'stone',difficulty:'story',rules:'simple',companions:0});
 const [a,b,foe]=game.actors;
 game.actors=[a,b,foe];
 game.activeActorId=a.id;game.turnOrder=[a.id,b.id,foe.id];game.rng=123456;
 game.width=9;game.height=7;
 game.tiles=Array.from({length:63},(_,i)=>({x:i%9,y:Math.floor(i/9),kind:'grass'}));
 Object.assign(a,{x:1,y:3,movement:6});
 Object.assign(b,{x:2,y:2});
 Object.assign(foe,{x:2,y:3,hp:100,maxHp:100});
 return game;
}

test('a druid can set up a rogue even when no ally is beside the target',()=>{
 const game=field('druid');
 game.actors[0].y=1;
 const rooted=applyAction(game,'a',{type:'ability',targetId:game.actors[2].id});
 const next=applyAction(rooted,'a',{type:'end'});
 const [,rogue,foe]=next.actors;
 assert.equal(attackForecast(next,rogue,foe,true).plus,10);
 assert.equal(attackForecast({...next,tactics:5},rogue,foe,true).plus,5);
 assert.ok(applyAction(next,'b',{type:'ability',targetId:foe.id}).events.findLast(e=>e.attack)!.attack!.damage>=11);
});

test('burst hits two adjacent enemies, boosts rooted damage and spares heroes',()=>{
 const game=field('mage');
 const [mage,ally,target]=game.actors;
 game.actors.push({...target,id:'near',x:3,rooted:true},{...target,id:'south',y:4},{...target,id:'far',x:4});
 assert.equal(burstTargets(game,mage,target).length,2);
 assert.match(suggestTurn(game,'a')!.advice,/also catches/);
 const hit=applyAction(game,'a',{type:'ability',targetId:target.id});
 assert.deepEqual(hit.actors.slice(3).map(a=>a.hp),[97,98,100]);
 assert.equal(hit.actors[1].hp,ally.hp);
 game.rng=1;
 assert.deepEqual(applyAction(game,'a',{type:'ability',targetId:target.id}).actors.slice(3).map(a=>a.hp),[100,100,100]);
});

test('thorns cost movement, not distance, in the engine, preview and animation',()=>{
 const game=field();
 const hero=game.actors[0];
 game.tiles[37].terrain='thorns';
 const goal={x:1,y:5};
 const path=movementPath(game,hero,goal)!;
 assert.equal(path.length,3);
 assert.match(movePreview(game,hero,path).text,/2 tiles · 10 ft.*3 movement/);
 const next=applyAction(game,'a',{type:'move',...goal});
 assert.equal(next.actors[0].movement,3);
 assert.equal(next.actors[0].hp,hero.hp);
 assert.deepEqual(planActorMotions(game,next)[0].path,path);
 hero.movement=2;
 assert.throws(()=>applyAction(game,'a',{type:'move',...goal}));
 assert.ok(!getReachable(game,hero).some(t=>t.x===1&&t.y===5));
 assert.ok(movementPath({...game,tactics:5},hero,goal));
});

test('weighted routes prefer a longer clear detour to three thorns',()=>{
 const game=field();
 const hero=game.actors[0];
 hero.y=5;
 for(let x=2;x<=4;x++)game.tiles[45+x].terrain='thorns';
 const routes=movementSearch(game,hero);
 assert.equal(routes.distances.get('5,5'),6);
 assert.equal(routes.lengths.get('5,5'),6);
});

test('height helps ranged rolls only and works for either side',()=>{
 const game=field('ranger');
 const [hero,,foe]=game.actors;
 const plain=attackCheck(game,hero,foe).bonus;
 game.tiles[28].terrain='ridge';
 assert.equal(attackCheck(game,hero,foe).bonus,plain);
 foe.x=4;
 assert.equal(attackCheck(game,hero,foe).bonus,plain+2);
 game.tiles[31].terrain='ridge';
 assert.equal(attackCheck(game,hero,foe).bonus,plain);
 const low=attackCheck(game,foe,hero).bonus;
 delete game.tiles[28].terrain;
 assert.equal(attackCheck(game,foe,hero).bonus,low+2);
});

test('forced movement hurts once and breaking an obstacle persists in replay',()=>{
 const game=field(),[hero,,foe]=game.actors;
 game.tiles[30].terrain='thorns';
 Object.assign(game.tiles[31],{kind:'wall',terrain:'cracked',decoration:'rock'});
 const path=pushPath(game,foe,hero,2);
 assert.ok(path.wall&&path.thorns&&path.slammed);
 assert.match(suggestTurn(game,'a')!.advice,/thorns/);
 const action={type:'technique' as const,targetId:foe.id};
 const after=applyAction(game,'a',action);
 assert.equal(after.actors[2].x,3);
 assert.ok(after.actors[2].hp<=96);
 const replay=appendReplay(newReplay(game),{type:'action',playerId:'a',action});
 const frames=reconstructReplay(replay);
 assert.equal(frames[0].tiles[31].kind,'wall');
 assert.equal(frames.at(-1)!.tiles[31].kind,'path');
 assert.deepEqual(frames.at(-1),after);
});

test('a cracked wall can also be cleared with a legal adjacent action',()=>{
 const game=field(),hero=game.actors[0];
 Object.assign(game.tiles[37],{kind:'wall',terrain:'cracked'});
 assert.throws(()=>applyAction({...game,tactics:5},'a',{type:'break'}));
 assert.equal(hasLineOfSight(game,hero,{x:1,y:5}),false);
 const after=applyAction(game,'a',{type:'break'});
 assert.equal(hasLineOfSight(after,hero,{x:1,y:5}),true);
 assert.ok(after.actors[0].actionUsed);
 assert.throws(()=>applyAction(after,'a',{type:'break'}));
});

test('one timed decision per party, paid in movement, with an echo and replay',()=>{
 const game=field(),[hero]=game.actors;
 assert.equal(dilemma(game,hero),undefined);
 game.round=2;
 assert.equal(dilemma(game,hero)?.options.length,2);
 assert.equal(dilemma({...game,round:4},hero),undefined);
 assert.equal(dilemma({...game,tactics:5},hero),undefined);
 assert.equal(isDecision('constructor'),false);
 const action={type:'decide' as const,choice:'escort' as const};
 const next=applyAction(game,'a',action);
 assert.equal(next.actors[0].movement,4);
 assert.ok(!next.actors[0].actionUsed);
 assert.match(decisionEcho(next),/scout you saved/);
 assert.deepEqual(reconstructReplay(appendReplay(newReplay(game),{type:'action',playerId:'a',action})).at(-1),next);
 const passed=applyAction(next,'a',{type:'end'});
 assert.throws(()=>applyAction(passed,'b',{type:'decide',choice:'pursue'}));
 assert.throws(()=>applyAction(game,'a',{type:'decide',choice:'rally'}));
 const hunt=applyAction(game,'a',{type:'decide',choice:'pursue'});
 assert.ok(hunt.actors[2].exposed&&hunt.actors[2].rooted);
 hero.movement=1;
 assert.throws(()=>applyAction(game,'a',action));
});

test('a crowded corridor opens after combat but a hero cannot finish on an ally',()=>{
 const game=field(),[a,b,foe]=game.actors;
 for(const tile of game.tiles)if(tile.y!==3)tile.kind='wall';
 b.y=3;foe.x=7;
 const beyond={x:3,y:3};
 assert.equal(movementPath(game,a,beyond),null);
 foe.hp=0;foe.defeated=true;
 assert.equal(movementPath(game,a,b),null);
 assert.equal(movementPath(game,a,beyond)?.length,3);
 assert.equal(movementPath({...game,tactics:5},a,beyond),null);
 const after=applyAction(game,'a',{type:'move',...beyond});
 assert.equal(after.actors[0].x,3);
 assert.equal(after.actors[1].x,2);
});

function gateway(split:boolean){
 const game=createGame(['a','b'].map(id=>({id,name:id,heroClass:'knight',color:'#ede',bot:!split&&id==='b'})),
  {...DEFAULT_OPTIONS,seed:'fresh-turn',duration:'standard',companions:0});
 game.round=11;
 game.chest.opened=true;
 game.activeActorId=game.actors[0].id;
 Object.assign(game.actors[0],game.exit);
 for(const a of game.actors){
  if(a.enemy){a.defeated=true;a.hp=0;}
  else a.techniqueUsed=true;
 }
 return game;
}

test('a party travelling together refreshes techniques once at first arrival',()=>{
 const game=gateway(false);
 const next=applyAction(game,'a',{type:'advance'});
 assert.equal(next.scene,1);
 assert.ok(next.actors.filter(a=>!a.enemy).every(a=>!a.techniqueUsed));
 const old=applyAction({...game,tactics:5},'a',{type:'advance'});
 assert.ok(old.actors[0].techniqueUsed);
});

test('a later multiplayer chapter has its own decision window and local recipients',()=>{
 const next=applyAction(gateway(true),'a',{type:'advance'});
 const [a,b]=next.actors;
 assert.equal(playerBoard(next,'b').scene,0);
 assert.equal(next.round,11);
 assert.equal(dilemma(next,a),undefined);
 a.hp-=6;b.hp-=8;
 next.round++;
 assert.deepEqual(dilemma(next,a)?.options[0].targets.map(t=>t.id),[a.id]);
 const healed=applyAction(next,'a',{type:'decide',choice:'shelter'});
 assert.equal(healed.actors[0].hp,a.hp+4);
 assert.equal(healed.actors[1].hp,b.hp);
 const rally=applyAction(next,'a',{type:'decide',choice:'rally'});
 assert.ok(rally.actors[0].inspired&&!rally.actors[1].inspired);
 next.round+=2;
 assert.equal(dilemma(next,a),undefined);
});
