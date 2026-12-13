import type {Actor,GameEvent,GameState} from '../../game/types';
import {CLASS_INFO} from '../../game/types.ts';
import {attackCheck} from '../../game/engine.ts';

export interface SharedRoll {
 event:GameEvent;
 actorName:string;
 targetName?:string;
 description:string;
 /** Enemy rolls get the foe tint on the roll card. */
 foe:boolean;
 sure?:boolean;
}
export interface RollFeed {
 gameId:string|null;
 seen:number;
 actors:Record<string,Actor>;
 queue:SharedRoll[];
}
import {allActors} from '../../game/travel.ts';

const actorsById=(game:GameState)=>Object.fromEntries(allActors(game).map(a=>[a.id,a]));

/** Opening a saved table starts here; its historical rolls stay in the journal. */
export function startRollFeed(gameId:string|null,game:GameState|null,includeOpeningRolls=false):RollFeed {
 return {gameId,seen:includeOpeningRolls?0:game?.eventSequence??0,actors:game?actorsById(game):{},queue:[]};
}

export function collectSharedRolls(feed:RollFeed,gameId:string|null,game:GameState|null,playerId:string,includeOpeningRolls=false):RollFeed {
 if(feed.gameId!==gameId)feed=startRollFeed(gameId,game,includeOpeningRolls);
 if(!game||game.eventSequence<=feed.seen)return feed;
 const actors={...feed.actors,...actorsById(game)};
 const fresh=game.events.filter(e=>e.id>feed.seen&&e.kind==='roll'&&e.roll!==undefined).sort((a,b)=>a.id-b.id);
 const queue=[...feed.queue];
 for(const event of fresh){
  const actor=actors[event.actorId??''];
  // The human's own attack already has its interactive roll/result dialog.
  // Their automatic death saves, and all companion/enemy rolls, still belong here.
  if(event.attack&&actor?.playerId===playerId&&!actor.bot)continue;
  const action=event.attack?.action==='ability'&&actor?CLASS_INFO[actor.heroClass].ability:event.attack?'Attack':event.check?.name??'d20 roll';
  const target=event.attack?actors[event.attack.targetId]:undefined;
  const sure=actor&&target&&attackCheck(game,actor,target).sure;
  queue.push({event,...(sure?{sure:true}:{}),actorName:actor?.name??'Character',targetName:target?.name,description:action,foe:!!actor?.enemy});
 }
 // Once the adventure is over, rolls still waiting from earlier turns would only hold back the ending; a roll that decided it still shows.
 return {gameId,seen:game.eventSequence,actors,queue:game.status==='playing'?queue:queue.filter(roll=>roll.event.id>feed.seen).slice(-1)};
}

export function dismissSharedRoll(feed:RollFeed,eventId:number):RollFeed {
 // A late animation callback must never dismiss the next item in the queue.
 return feed.queue[0]?.event.id===eventId?{...feed,queue:feed.queue.slice(1)}:feed;
}

/** Jump to a confirmed snapshot. Intermediate playback frames may not have reached
    its rolls yet. A late click must still leave later incoming commands alone. */
export function skipRollPlayback(feed:RollFeed,gameId:string|null,final:GameState):RollFeed {
 if(feed.gameId!==gameId)return feed;
 const next=dismissSharedRollsThrough(feed,gameId,final.eventSequence);
 if(next.seen>=final.eventSequence)return next;
 return {...next,seen:final.eventSequence,actors:{...next.actors,...actorsById(final)}};
}

/** Dismiss only the batch the player saw, retaining rolls arriving in the meantime. */
export function dismissSharedRollsThrough(feed:RollFeed,gameId:string|null,eventId:number):RollFeed {
 if(feed.gameId!==gameId||!feed.queue.some(roll=>roll.event.id<=eventId))return feed;
 return {...feed,queue:feed.queue.filter(roll=>roll.event.id>eventId)};
}
