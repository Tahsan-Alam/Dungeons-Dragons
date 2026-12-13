import assert from 'node:assert/strict';
import test from 'node:test';
import {distance} from './board-map.ts';
import {applyAction, createGame} from './engine.ts';
import {movementPath} from './movement.ts';
import {isGroundMark} from './set-pieces.ts';
import {appendReplay, newReplay, reconstructReplay} from './replay.ts';
import {chapterRune, emberBonus, runeOffer, waystone, waystoneRoute} from './waystones.ts';
import type {GameState, PlayerSpec} from './types.ts';

const player:PlayerSpec={id:'a', name:'Ada', heroClass:'knight', bot:false, color:'#ffd589'};
function start(seed='lantern', players=[player]) {
  const game=createGame(players,{seed, biome:'woodland', rules:'classic', narrator:'warm', companions:0});
  game.activeActorId=hero(game).id;
  return game;
}
const hero=(game:GameState)=>game.actors.find(a=>a.playerId==='a')!;
function atStone() {
  const game=start();
  const {x,y}=waystone(game)!;
  Object.assign(hero(game),{x,y});
  return game;
}

test('waystones are reachable, stable and have a legal preview even with one tile left',()=>{
  for(let i=0;i<24;i++){
    const game=start(String(i)), actor=hero(game), stone=waystone(game)!;
    assert.equal(game.tiles.filter(t=>t.waystone).length,1);
    assert.deepEqual(stone,waystone(start(String(i))));
    assert.ok(!stone.decoration||isGroundMark(stone.decoration));
    assert.ok(!game.actors.some(a=>!distance(a,stone)));
    actor.movement=1;
    const step=waystoneRoute(game,actor,stone)!;
    assert.equal(movementPath(game,actor,step)?.length,2);
    actor.movement=100;
    assert.ok(distance(waystoneRoute(game,actor,stone)!,stone)<=1);
    actor.movement=0;
    assert.equal(waystoneRoute(game,actor,stone),undefined);
  }
});

test('Gale gives immediate movement, costs no action and survives replay',()=>{
  const game=atStone(), action={type:'attune',rune:'gale'} as const;
  assert.throws(()=>applyAction(start(),'a',action),/Move beside/);
  assert.throws(()=>applyAction({...game,tactics:2},'a',action),/waystone/);
  hero(game).movement=0;
  const next=applyAction(game,'a',action);
  assert.equal(hero(next).movement,2);
  assert.equal(hero(next).actionUsed,hero(game).actionUsed);
  assert.equal(next.rng,game.rng);
  assert.equal(hero(game).runes,undefined);
  assert.throws(()=>applyAction(next,'a',{type:'attune',rune:'ember'}),/already chose/);
  const archive=appendReplay(newReplay(game),{type:'action',playerId:'a',action});
  assert.deepEqual(reconstructReplay(JSON.parse(JSON.stringify(archive))).at(-1),next);
});

test('a second player can choose independently, even after spending an action',()=>{
  let game=start('party',[player,{...player,id:'b',name:'Bee'}]);
  const {x,y}=waystone(game)!;
  Object.assign(hero(game),{x,y});
  game=applyAction(game,'a',{type:'attune',rune:'gale'});
  const guest=game.actors.find(a=>a.playerId==='b')!;
  Object.assign(guest,{x:x-1,y,actionUsed:true});
  game.activeActorId=guest.id;
  const action={type:'attune',rune:'bloom'} as const;
  assert.throws(()=>applyAction(game,'b',action),/full/);
  guest.hp-=2;
  const next=applyAction(game,'b',action);
  const healed=next.actors.find(a=>a.id===guest.id)!;
  assert.equal(healed.hp,guest.maxHp);
  assert.equal(healed.actionUsed,true);
  assert.equal(chapterRune(next,healed)?.rune,'bloom');
  assert.equal(chapterRune(next,hero(next))?.rune,'gale');
  assert.match(next.events.at(-1)!.text,/Bee chooses Bloom and restores 2 HP/);
});

test('Ember survives a miss, adds damage only to the first hit and caps at rank III',()=>{
  const game=atStone(), actor=hero(game);
  const foe=game.actors.find(a=>a.enemy)!;
  Object.assign(foe,{x:actor.x+1,y:actor.y,hp:100,maxHp:100});
  const attack={type:'attack',targetId:foe.id} as const;
  let miss=false,hit=false;
  for(let rng=1;rng<=150&&!(miss&&hit);rng++){
    game.rng=rng*78931;
    const charged=applyAction(game,'a',{type:'attune',rune:'ember'});
    const after=applyAction(charged,'a',attack);
    const plain=applyAction(game,'a',attack);
    const hp=(g:GameState)=>g.actors.find(a=>a.id===foe.id)!.hp;
    const landed=hp(plain)<100;
    if(landed)hit=true;else miss=true;
    assert.equal(hp(plain)-hp(after),landed?3:0);
    assert.equal(emberBonus(after,hero(after)),landed?0:3);
  }
  assert.ok(miss&&hit);
  actor.runes=[0,1,2].map(scene=>({scene,rune:'ember',rank:scene+1}));
  game.scene=3;
  assert.equal(emberBonus(game,actor),0);
  assert.deepEqual(runeOffer(actor,'ember'),{rank:3,amount:5});
  assert.equal(runeOffer(actor,'bloom').rank,1);
});
