import type {GameState, ReplayArchive, ReplayCommand} from './types.ts';
import {applyAction,runBots} from './engine.ts';
import {acceptNarration,applyStoryDirection} from './campaign.ts';
import {boardKey} from './structure-board.ts';
export type {ReplayArchive} from './types.ts';

export function newReplay(initial:GameState,complete=true):ReplayArchive {
 return {schemaVersion:1,initial:structuredClone(initial),commands:[],complete};
}
export function appendReplay(replay:ReplayArchive,command:ReplayCommand):ReplayArchive {
 const recorded=command.type==='action'&&!replay.initial.travel?{...command,travel:true as const}:command;
 return {...replay,commands:[...replay.commands,structuredClone(recorded)]};
}
/** Stored as a seed state plus accepted inputs, never a second source of authority. */
export function* iterateReplay(archive:ReplayArchive):Generator<GameState> {
 if(archive.schemaVersion!==1)throw new Error('This replay uses an unsupported version.');
 let last:GameState|undefined;const maps=new Map<string,GameState['tiles']>();
 // A chapter can lose its single breakable wall mid-fight. Cache both versions
 // independently so later frames never repair it or rewrite earlier frames.
 const sharedTiles=(id:string,tiles:GameState['tiles'])=>{
  const key=tiles.some(t=>t.terrain==='cracked')?id+'/intact':id;
  const cached=maps.get(key);
  if(cached)return cached;
  maps.set(key,tiles);
  return tiles;
 };
 const normalize=(game:GameState)=>{
  if(last&&last.story?.narrations.length===game.story?.narrations.length&&last.eventSequence===game.eventSequence&&last.activeActorId===game.activeActorId&&last.round===game.round&&last.status===game.status&&boardKey(last)===boardKey(game)&&last.actors.every((a,i)=>a.bot===game.actors[i]?.bot))return null;
  const tiles=sharedTiles(boardKey(game),game.tiles);
  const structure=game.structure;
  const chapter=structure?.chapter;
  const travel=game.travel&&{...game.travel,boards:Object.fromEntries(Object.entries(game.travel.boards).map(([key,board])=>{
   return [key,{...board,tiles:sharedTiles(key,board.tiles)}];
  }))};
  last=travel ? {...game,tiles,travel} : chapter
   ? {...game,tiles,structure:{...structure!,chapter:{...chapter,tiles:sharedTiles(`${game.scene}:-1`,chapter.tiles)}}}
   : {...game,tiles};
  return last;
 };
 let game=structuredClone(archive.initial),frame=normalize(game);if(frame)yield frame;
 let pending:GameState[]=[];game=runBots(game,g=>pending.push(g));pending.push(game);
 for(const state of pending){frame=normalize(state);if(frame)yield frame;}
 for(const command of archive.commands){
  pending=[];
  if(command.type==='narration'){
   game=acceptNarration(game,command.record);
  }else if(command.type==='steer'){
   game=applyStoryDirection(game,command.text);
  }else if(command.type==='action'){
   game=applyAction(game,command.playerId,command.action,command.travel===true);frame=normalize(game);if(frame)yield frame;
   game=runBots(game,g=>pending.push(g));
  }else{
   game=structuredClone(game);const actor=game.actors.find(a=>a.playerId===command.playerId);if(actor)actor.bot=true;
   if(command.run)game=runBots(game,g=>pending.push(g));
  }
  pending.push(game);for(const state of pending){frame=normalize(state);if(frame)yield frame;}
 }
}
/** The steps between a state the player saw and the commands accepted since, applied exactly as a replay applies them:
    the table plays them back so other characters' turns can be followed. Includes the final state. */
export function framesAfter(start:GameState,commands:readonly ReplayCommand[]):GameState[]{
 const frames:GameState[]=[];let game=start;
 for(const command of commands){
  if(command.type==='narration')game=acceptNarration(game,command.record);
  else if(command.type==='steer')game=applyStoryDirection(game,command.text);
  else if(command.type==='action'){game=applyAction(game,command.playerId,command.action,command.travel===true);frames.push(game);game=runBots(game,g=>frames.push(g));}
  else{game=structuredClone(game);const actor=game.actors.find(a=>a.playerId===command.playerId);if(actor)actor.bot=true;if(command.run)game=runBots(game,g=>frames.push(g));}
  frames.push(game);
 }
 return frames;
}
export function reconstructReplay(archive:ReplayArchive):GameState[]{return [...iterateReplay(archive)];}
/** Yield between batches so the UI can remain responsive while opening long games. */
export async function reconstructReplayAsync(archive:ReplayArchive,signal?:AbortSignal):Promise<GameState[]>{
 const frames:GameState[]=[];let started=performance.now();
 for(const frame of iterateReplay(archive)){
  if(signal?.aborted)throw new DOMException('Replay cancelled.','AbortError');frames.push(frame);
  if(performance.now()-started>12){await new Promise(resolve=>setTimeout(resolve,0));started=performance.now();}
 }
 return frames;
}
