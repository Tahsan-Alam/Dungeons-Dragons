import assert from 'node:assert/strict';
import test from 'node:test';
import {applyAction, createGame} from '../../game/engine.ts';
import {DEFAULT_OPTIONS, type GameState, type GameEvent} from '../../game/types.ts';
import {nextSummary, startSummary} from './turn-summary.ts';

function table() {
  const game = createGame([{id:'you', name:'Corin', bot:false, heroClass:'ranger', color:'#abc'}], DEFAULT_OPTIONS);
  game.actors[1].name = 'Thornling';
  return game;
}

function add(game: GameState, entry: Omit<GameEvent,'id'|'text'|'kind'> & {text?:string}) {
  game.events.push({id:++game.eventSequence, kind:entry.attack ? 'roll' : 'action', text:'', ...entry});
}

test('a first frame stays quiet, consecutive moves combine, and polls never repeat results', () => {
  const game = table(), [hero, foe] = game.actors;
  const start = startSummary(game);
  const moved = applyAction(game,'you',{type:'move',x:4,y:7});
  const first = nextSummary(start,moved);
  assert.equal(first.message?.text,'Corin moved 5 ft · 1 tile');
  add(moved,{actorId:hero.id,round:1,steps:2});
  add(moved,{actorId:hero.id,round:1,attack:{targetId:foe.id,action:'attack',hit:true,damage:8,critical:true}});
  add(moved,{actorId:foe.id,round:1,outcome:'defeated'});
  const final = nextSummary(first,moved);
  assert.equal(final.message?.text,'Corin moved 15 ft and defeated Thornling · 8 damage (critical)');
  assert.equal(nextSummary(final,structuredClone(moved)),final);
  assert.equal(startSummary(moved).message,null);
  assert.equal(nextSummary(final,game).message,null);
  assert.equal(nextSummary(final,{...moved,scene:1}).message,null);
});

test('turn boundaries, missed attacks, healing and unrelated falls retain their meaning', () => {
  const game = table(), [hero, foe] = game.actors;
  let feed = startSummary(game);
  add(game,{actorId:hero.id,round:1,steps:2});
  add(game,{actorId:hero.id,round:2,attack:{targetId:foe.id,action:'attack',hit:false,damage:0,critical:false}});
  feed = nextSummary(feed,game);
  assert.equal(feed.message?.text,'Corin missed Thornling');
  add(game,{actorId:foe.id,round:2,attack:{targetId:hero.id,action:'attack',hit:true,damage:6,critical:false}});
  add(game,{actorId:hero.id,round:2,outcome:'down',text:'Corin is down!'});
  feed = nextSummary(feed,game);
  assert.equal(feed.message?.text,'Thornling downed Corin · 6 damage');
  add(game,{actorId:hero.id,text:'Corin recovers 5 HP.'});
  feed = nextSummary(feed,game);
  assert.equal(feed.message?.text,'Corin recovers 5 HP.');
  add(game,{actorId:foe.id,text:'Thornling is defeated.',outcome:'defeated'});
  add(game,{actorId:hero.id,text:'Corin guards.'});
  assert.equal(nextSummary(feed,game).message?.text,'Thornling is defeated.');
});
