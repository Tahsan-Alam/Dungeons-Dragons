import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../../game/engine.ts';
import {DEFAULT_OPTIONS} from '../../game/types.ts';
import {questThought} from './quest-thought.ts';

test('remarks follow encounter, position, shard and turn without implying an extra key',()=>{
 const game=createGame([{id:'you',name:'River',heroClass:'mage',color:'#abc',bot:false}],{...DEFAULT_OPTIONS,companions:0});
 const hero=game.actors.find(a=>a.playerId==='you')!;
 assert.match(questThought(game,hero,'Chest')!,/guardians/i);
 assert.match(questThought(game,hero,'Gateway')!,/shard/i);
 game.actors=game.actors.filter(a=>!a.enemy);
 game.activeActorId=hero.id;
 hero.x=0;
 assert.match(questThought(game,hero,'Chest')!,/move beside/i);
 hero.x=game.chest.x;hero.y=game.chest.y;
 assert.match(questThought(game,hero,'Chest')!,/Loot chest/);
 game.chest.opened=true;
 assert.match(questThought(game,hero,'Chest')!,/have the shard/);
 game.activeActorId='another';
 assert.match(questThought(game,hero,'Gateway')!,/wait/i);
 game.status='victory';
 assert.equal(questThought(game,hero,'Gateway'),undefined);
});
