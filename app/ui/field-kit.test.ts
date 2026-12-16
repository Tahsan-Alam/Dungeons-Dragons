import assert from 'node:assert/strict';
import test from 'node:test';
import {applyAction,createGame} from '../../game/engine.ts';
import {DEFAULT_OPTIONS,type HeroClass} from '../../game/types.ts';
import {chestReceipt,heroActions,packSnapshot,readyTurn,recovery,type ActionId} from './field-kit.ts';

function fixture(heroClass:HeroClass='ranger'){
 const game=createGame([{id:'you',name:'Fenn',heroClass,color:'#b3dfdf',bot:false}],{...DEFAULT_OPTIONS,companions:0,seed:'field-kit'});
 const hero=game.actors.find(a=>a.playerId==='you')!;
 const foe=game.actors.find(a=>a.enemy)!;
 game.activeActorId=hero.id;
 const action=(id:ActionId)=>heroActions(game,hero).find(a=>a.id===id)!;
 return {game,hero,foe,action};
}

test('available actions follow actual targets, movement and action cost without spending charges',()=>{
 const {game,hero,foe,action}=fixture();
 for(const enemy of game.actors.filter(a=>a.enemy)){enemy.x=game.width-1;enemy.y=game.height-1}
 assert.match(action('attack').reason!,/No foe/);
 assert.match(action('ability').cost,/7 tiles/);
 assert.match(action('potion').reason!,/full/);
 foe.x=hero.x+1;foe.y=hero.y;
 game.tiles[foe.y*game.width+foe.x].kind='path';
 assert.equal(action('attack').reason,undefined);
 assert.equal(action('ability').reason,undefined);
 hero.movement=0;hero.actionUsed=true;
 assert.match(action('move').reason!,/No movement/);
 assert.match(action('attack').reason!,/spent/);
 assert.equal(action('technique').reason,undefined);
 hero.techniqueUsed=true;
 assert.equal(action('technique').count,'0/1');
 assert.match(action('technique').reason!,/chapter/);
 assert.equal(hero.abilityUses,2);
});

test('a cleric sees healing only with an eligible target and extra power capacity from Focus',()=>{
 const {hero,action}=fixture('cleric');
 assert.match(action('ability').reason!,/injured ally/);
 hero.hp--;hero.boons=['focus'];
 assert.equal(action('ability').reason,undefined);
 assert.equal(action('ability').count,'2/3');
 assert.match(action('ability').cost,/4 tiles/);
 assert.equal(action('potion').reason,undefined);
 hero.abilityUses=0;
 assert.match(action('ability').reason!,/chapter/);
 hero.potions=0;
 assert.match(action('potion').reason!,/No potions/);
});

test('confirmed chest openings report the player’s actual gain and respect the cap',()=>{
 for(const initial of [1,3]){
  const {game,hero}=fixture();
  for(const enemy of game.actors.filter(a=>a.enemy)){enemy.defeated=true;enemy.hp=0}
  hero.x=game.chest.x;hero.y=game.chest.y;hero.potions=initial;
  const before=packSnapshot(game,hero);
  const after=applyAction(game,'you',{type:'interact'});
  const pack=packSnapshot(after,after.actors.find(a=>a.id===hero.id)!);
  assert.match(chestReceipt(before,pack)!,/^\+1 lantern shard for the party/);
  assert.match(chestReceipt(before,pack)!,initial===3?/full/:/\+1 potion for you/);
  assert.equal(chestReceipt(pack,pack),undefined);
  assert.equal(chestReceipt(pack,before),undefined);
  assert.match(chestReceipt(before,{...pack,potions:1})!,/No potion added/);
 }
});

test('recovery differentiates stable, defeated, out of light and streamlined rules',()=>{
 const {game,hero}=fixture();
 hero.hp=0;game.options.rules='classic';game.lantern=0;
 assert.match(recovery(game,hero).detail,/Death saves/);
 assert.match(recovery(game,hero).hint,/1 HP/);
 hero.deathSuccesses=3;
 assert.match(recovery(game,hero).status,/Stable/);
 hero.defeated=true;
 assert.doesNotMatch(recovery(game,hero).hint,/cleric/i);
 game.lantern=1;
 assert.match(recovery(game,hero).hint,/light remains/);
 game.options.rules='simple';
 assert.doesNotMatch(recovery(game,hero).detail,/Death saves/);
});

test('personal turn waits for unlock and does not repeat for movement, a poll or a room change',()=>{
 const {game,hero,foe}=fixture();
 assert.equal(readyTurn(game,hero,true),undefined);
 const key=readyTurn(game,hero,false);
 assert.ok(key);
 game.eventSequence++;hero.movement--;hero.actionUsed=true;
 if(game.structure)game.structure.room++;
 assert.equal(readyTurn(game,hero,false),key);
 game.round++;
 assert.notEqual(readyTurn(game,hero,false),key);
 game.activeActorId=foe.id;
 assert.equal(readyTurn(game,hero,false),undefined);
 game.activeActorId=hero.id;hero.hp=0;
 assert.equal(readyTurn(game,hero,false),undefined);
});
