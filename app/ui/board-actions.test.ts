import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyAction,createGame,getReachable} from '../../game/engine.ts';
import {distance} from '../../game/board-map.ts';
import {installChapterStructure} from '../../game/structure-board.ts';
import {DEFAULT_OPTIONS} from '../../game/types.ts';
import {boardObjects,boardOffer,rankedHits} from './board-actions.ts';

function fixture(){
 const game=createGame([{id:'you',name:'Ada',heroClass:'ranger',color:'#a3bbf0',bot:false}],{...DEFAULT_OPTIONS,companions:0});
 const hero=game.actors.find(a=>a.playerId==='you')!;
 const clear=()=>{for(const foe of game.actors)if(foe.enemy){foe.hp=0;foe.defeated=true}};
 return {game,hero,clear};
}

test('overlaps prefer legal attacks and support powers, retain alternatives and ignore duplicate hits',()=>{
 const hits=['front','healer','back','front','chest'];
 assert.deepEqual(rankedHits(hits,new Set(['back']),new Set()),['back','front','healer','chest']);
 assert.deepEqual(rankedHits(hits,new Set(['healer']),new Set()),['healer','front','back','chest']);
 assert.equal(rankedHits(hits,new Set(),new Set(['back']))[0],'back');
});

test('chest requires a clear board, a legal approach and a separate interaction before advancing',()=>{
 const {game,hero,clear}=fixture();
 const chest=boardObjects(game).find(o=>o.destination==='chest')!,gateway=boardObjects(game).find(o=>o.destination==='gateway')!;
 assert.match(boardOffer(game,hero,chest).hint,/guardians/);
 clear();
 assert.equal(boardOffer(game,hero,gateway).action,undefined);
 hero.movement=2;
 const approach=boardOffer(game,hero,chest).action;
 assert.ok(approach?.type==='move');
 assert.ok(getReachable(game,hero).some(cell=>distance(cell,approach.step)===0));
 assert.ok(distance(approach.step,chest.at)>1);
 assert.equal(game.chest.opened,false);
 hero.movement=0;
 assert.equal(boardOffer(game,hero,chest).action,undefined);
 hero.x=chest.at.x-1;hero.y=chest.at.y;
 assert.equal(boardOffer(game,hero,chest).action?.type,'interact');
 const looted=applyAction(game,'you',{type:'interact'}),after=looted.actors.find(a=>a.id===hero.id)!;
 assert.equal(boardOffer(looted,after,chest).action,undefined);
 after.x=gateway.at.x;after.y=gateway.at.y;
 assert.equal(boardOffer(looted,after,gateway).action?.type,'advance');
 assert.equal(boardOffer(looted,undefined,gateway).action,undefined);
});

test('doors display their destination and recheck turn and range before confirming',()=>{
 const {game,hero,clear}=fixture();
 installChapterStructure(game,{name:'Lantern Hall',rooms:[
  {name:'The hall',description:'Moss drapes the walls.',parent:-1,entrance:'door',terrain:'timber',guarded:false}
 ]});
 const entry=boardObjects(game).find(o=>o.destination===0)!;
 assert.match(entry.label,/Lantern Hall/);
 assert.equal(boardOffer(game,hero,entry).action,undefined);
 clear();
 const approach=boardOffer(game,hero,entry).action;
 assert.ok(approach?.type==='move');
 assert.ok(getReachable(game,hero).some(cell=>distance(cell,approach.step)===0));
 hero.x=entry.at.x;hero.y=entry.at.y;
 assert.equal(boardOffer(game,hero,entry).action?.type,'passage');
 game.activeActorId='other';
 assert.equal(boardOffer(game,hero,entry).action,undefined);
});

test('tapping a rift never seals a different adjacent rift',()=>{
 const {game,hero}=fixture();
 game.goal={kind:'rifts',at:[{x:hero.x-1,y:hero.y},{x:hero.x+1,y:hero.y}],progress:0,need:2,done:false};
 const [first,second]=boardObjects(game).filter(o=>o.destination==='goal');
 assert.equal(boardOffer(game,hero,first).action?.type,'interact');
 assert.equal(boardOffer(game,hero,second).action,undefined);
 hero.actionUsed=true;
 assert.equal(boardOffer(game,hero,first).action,undefined);
});
