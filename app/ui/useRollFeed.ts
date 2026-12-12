'use client';
import {useState} from 'react';
import type {GameState} from '../../game/types';
import {collectSharedRolls,dismissSharedRoll,skipRollPlayback,startRollFeed} from './roll-feed';

export function useRollFeed(gameId:string|null,game:GameState|null,playerId:string,includeOpeningRolls=false,skip=false){
 const[feed,setFeed]=useState(()=>startRollFeed(gameId,game,includeOpeningRolls));
 const next=skip&&game
  ?feed.gameId===gameId?skipRollPlayback(feed,gameId,game):startRollFeed(gameId,game)
  :collectSharedRolls(feed,gameId,game,playerId,includeOpeningRolls);
 // Derive before commit so a final enemy roll precedes the defeat dialog.
 if(next!==feed)setFeed(next);
 return {queue:next.queue,
  dismiss:(eventId:number)=>setFeed(current=>current.gameId===gameId?dismissSharedRoll(current,eventId):current),
  skipThrough:(final:GameState)=>setFeed(current=>skipRollPlayback(current,gameId,final))};
}
