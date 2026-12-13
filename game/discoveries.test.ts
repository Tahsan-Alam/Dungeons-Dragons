import assert from 'node:assert/strict';
import test from 'node:test';
import {applyAction,createGame} from './engine.ts';
import {connectedCells,distance} from './board-map.ts';
import {landmark,siteTargets,siteSpent} from './landmarks.ts';
import {canEquip} from './relics.ts';
import {appendReplay,newReplay,reconstructReplay} from './replay.ts';
import {passagesFor,PREVIOUS_CHAPTER} from './structure-board.ts';
import {DEFAULT_OPTIONS,type GameState,type Landmark,type PlayerSpec} from './types.ts';
import {waystone} from './waystones.ts';
import {attackForecast} from '../app/ui/attack-roll.ts';

const player:PlayerSpec={id:'you',name:'June',heroClass:'knight',bot:false,color:'#faf'};
function field(seed='discovery') {
  const game=createGame([player,{...player,id:'two',name:'Jin'}],{...DEFAULT_OPTIONS,companions:0,difficulty:'story',seed});
  game.activeActorId=game.actors[0].id;
  return game;
}
const me=(game:GameState)=>game.actors[0];
const equip={type:'equip',relic:'brooch'} as const;

test('every landmark is reachable, clear of objectives and stable for a seed',()=>{
  const seen=new Set();
  for(let i=0;i<30;i++){
    const game=field(String(i)),site=landmark(game)!;
    seen.add(site.landmark);
    assert.deepEqual(site,landmark(field(String(i))));
    assert.ok(connectedCells(game,me(game)).some(cell=>distance(cell,site)===0));
    assert.ok(distance(site,waystone(game)!)>=4);
    assert.ok([game.chest,game.exit,...game.actors,...passagesFor(game).map(p=>p.at)].every(p=>distance(p,site)>0));
  }
  assert.equal(seen.size,3);
});

function beside(kind:Landmark) {
  const game=field(),site=landmark(game)!;
  site.landmark=kind;
  Object.assign(me(game),{x:site.x,y:site.y,actionUsed:true});
  Object.assign(game.actors[1],{x:site.x-1,y:site.y});
  return game;
}

test('one shared activation, no action or dice spent and identical replay including the unspent first frame',()=>{
  const game=beside('prism'),action={type:'activate',site:'prism'} as const;
  const next=applyAction(game,'you',action);
  assert.ok(next.actors[0].inspired&&next.actors[1].inspired);
  assert.ok(me(next).actionUsed);
  assert.equal(next.rng,game.rng);
  const replay=appendReplay(newReplay(game),{type:'action',playerId:'you',action});
  const frames=reconstructReplay(JSON.parse(JSON.stringify(replay)));
  assert.ok(!siteSpent(frames[0]));
  assert.deepEqual(frames.at(-1),next);
  next.activeActorId=next.actors[1].id;
  assert.throws(()=>applyAction(next,'two',action),/unavailable/);
});

test('the Moonwell respects board and health limits and rejects distant or empty use',()=>{
  const game=beside('well'),action={type:'activate',site:'well'} as const;
  assert.throws(()=>applyAction(game,'you',action),/benefit/);
  assert.throws(()=>applyAction(game,'you',{...action,site:'prism'}),/unavailable/);
  me(game).hp-=7;
  game.actors[1].hp-=2;
  const healed=applyAction(game,'you',action);
  assert.equal(me(healed).hp,me(game).hp+4);
  assert.equal(healed.actors[1].hp,healed.actors[1].maxHp);
  game.actors[1].location='1:-1';
  assert.equal(siteTargets(game,landmark(game)!).length,1);
  me(game).x-=2;
  assert.throws(()=>applyAction(game,'you',action),/beside/);
});

test('the briars affect only nearby ordinary enemies',()=>{
  const game=beside('briars'),site=landmark(game)!;
  const [first,second]=game.actors.filter(a=>a.enemy);
  Object.assign(first,{x:site.x+4,y:site.y});
  Object.assign(second,{x:site.x+1,y:site.y,keeper:'wolf'});
  const after=applyAction(game,'you',{type:'activate',site:'briars'});
  assert.ok(after.actors.find(a=>a.id===first.id)?.rooted);
  assert.ok(!after.actors.find(a=>a.id===second.id)?.rooted);
  assert.ok(!me(after).rooted);
});

test('a real defeat unlocks one relic per player, including after spending the action',()=>{
  const game=field(),foe=game.actors[2];
  assert.throws(()=>applyAction(game,'you',equip),/No relic/);
  Object.assign(foe,{x:me(game).x+1,y:me(game).y,hp:1});
  game.rng=123456;
  const won=applyAction(game,'you',{type:'attack',targetId:foe.id});
  assert.ok(won.actors[2].defeated);
  const next=applyAction(won,'you',equip);
  assert.ok(me(next).actionUsed);
  assert.equal(me(next).relic,'brooch');
  assert.throws(()=>applyAction(next,'you',{...equip,relic:'boots'}),/No relic/);
  assert.ok(canEquip(next,next.actors[1]));
  assert.ok(!canEquip({...won,tactics:3},me(won)));
  for(const foe of next.actors.filter(a=>a.enemy)){foe.hp=0;foe.defeated=true;}
  Object.assign(me(next),next.chest);
  const looted=applyAction(next,'you',{type:'interact'});
  Object.assign(me(looted),looted.exit);
  const arrived=applyAction(looted,'you',{type:'advance'});
  assert.equal(me(arrived).relic,'brooch');
  assert.ok(!canEquip(arrived,me(arrived)));
  Object.assign(arrived.actors.find(a=>a.enemy)!,{hp:0,defeated:true});
  const swapped=applyAction(arrived,'you',{...equip,relic:'mantle'});
  assert.equal(me(swapped).relic,'mantle');
  const back=applyAction(swapped,'you',{type:'passage',passageId:PREVIOUS_CHAPTER});
  assert.equal(back.scene,0);
  assert.equal(me(back).relic,'mantle');
  assert.ok(!canEquip(back,me(back)));
});

test('relic effects match the forecast, require a hit or Guard, and never stack',()=>{
  const game=field(),foe=game.actors[2];
  Object.assign(foe,{x:me(game).x+1,y:me(game).y,hp:50,maxHp:50});
  game.rng=123456;
  const attack={type:'attack',targetId:foe.id} as const;
  const normal=applyAction(game,'you',attack);
  me(game).relic='brooch';
  assert.equal(attackForecast(game,me(game),foe).plus,5);
  const boosted=applyAction(game,'you',attack);
  assert.equal(normal.actors[2].hp-boosted.actors[2].hp,2);
  assert.equal(attackForecast(boosted,me(boosted),boosted.actors[2]).plus,3);
  me(game).relic='boots';
  assert.equal(me(applyAction(game,'you',attack)).movement,me(game).movement+2);
  game.rng=1;
  assert.equal(me(applyAction(game,'you',attack)).movement,me(game).movement);
  me(game).relic='mantle';
  me(game).hp-=5;
  assert.equal(me(applyAction(game,'you',{type:'guard'})).hp,me(game).hp+3);
});

test('wounded foes react once without changing marks or applying the reaction to old editions',()=>{
  for(const temper of ['bold','wary','loyal'] as const){
    const game=field(),foe=game.actors[2],ally=game.actors[3];
    Object.assign(foe,{temper,x:me(game).x+1,y:me(game).y,maxHp:60,hp:31});
    Object.assign(ally,{x:foe.x+1,y:foe.y,hp:1,maxHp:12});
    game.rng=123456;
    const attack={type:'attack',targetId:foe.id} as const;
    const next=applyAction(game,'you',attack),old=applyAction({...game,tactics:3},'you',attack);
    assert.equal(old.actors[2].reacted,undefined);
    assert.equal(next.rng,old.rng);
    assert.ok(next.actors[2].reacted);
    assert.deepEqual(next.actors[2].intent,foe.intent);
    if(temper==='bold')assert.ok(next.actors[2].inspired);
    if(temper==='wary')assert.ok(next.actors[2].guarding);
    if(temper==='loyal')assert.equal(next.actors[3].hp,4);
    me(next).actionUsed=false;
    next.rng=123456;
    const again=applyAction(next,'you',attack);
    assert.equal(again.events.filter(e=>e.text.includes('cries')).length,1);
  }
});
