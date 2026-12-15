import type {Actor, Cell, GameState} from '../../game/types.ts';
import {activeChapterGoal, canUsePassage, encounterCleared, getQuestAction} from '../../game/engine.ts';
import {currentRoom, passagesFor, PREVIOUS_CHAPTER} from '../../game/structure-board.ts';
import {distance} from '../../game/board-map.ts';
import {routeStep} from '../../game/movement.ts';
import {landmark, LANDMARK} from '../../game/landmarks.ts';
import {chapterRune, waystone} from '../../game/waystones.ts';

export type DiscoveryPage='Runes'|'Landmark'|'Field';
export type BoardDestination='chest'|'gateway'|'goal'|number;
export type BoardObject={key:string;at:Cell;label:string;destination?:BoardDestination;discover?:DiscoveryPage;top:number};

/** Click areas are independent of painted art, transparent sprite margins and camera depth order. */
export function boardObjects(game:GameState,hero?:Actor){
 const objects:BoardObject[]=passagesFor(game).map(p=>({
  key:`door-${p.id}`,destination:p.id,label:p.label,at:p.at,top:p.kind==='trapdoor'?12:31
 }));
 if(!currentRoom(game)){
  objects.push({key:'chest',destination:'chest',at:game.chest,label:game.chest.opened?'Looted chest':'Lantern chest',top:23},
   {key:'gateway',destination:'gateway',at:game.exit,label:'Gateway',top:game.chest.opened?36:14});
 }
 const goal=activeChapterGoal(game);
 goal?.at.forEach((at,i)=>{
  if(!goal.sealed?.[i])objects.push({key:`goal-${i}`,destination:'goal',at,top:13,
   label:goal.kind==='hold'?'Lantern stone':goal.kind==='rescue'?'Captive':'Rift'});
 });
 const stone=waystone(game),site=landmark(game);
 if(stone&&hero&&!hero.bot){
  if(!chapterRune(game,hero))objects.push({key:'stone',discover:'Runes',at:stone,label:'Waystone',top:33});
  if(site)objects.push({key:'landmark',discover:'Landmark',at:site,label:LANDMARK[site.landmark].name,top:25});
  for(const t of game.tiles)if(t.terrain==='cracked')objects.push({key:`wall-${t.x}-${t.y}`,discover:'Field',at:t,label:'Cracked obstacle',top:24});
 }
 return objects;
}

type Offer={hint:string;action?:{label:string;type:'advance'|'interact'|'passage'}|{label:string;type:'move';step:Cell}};

/** An approach spends movement only. Always ask again before looting or changing boards. */
export function boardOffer(game:GameState,actor:Actor|undefined,object:BoardObject):Offer{
 const {destination,at}=object;
 const passage=typeof destination==='number'?passagesFor(game).find(p=>p.id===destination):undefined;
 const goal=destination==='goal'?activeChapterGoal(game):undefined;
 if(destination===undefined||typeof destination==='number'&&!passage||destination==='goal'&&!goal)return {hint:'This location is unavailable.'};
 if(destination==='chest'&&game.chest.opened)return {hint:'The party has collected this shard. Head to the gateway.'};
 if(destination==='gateway'&&!game.chest.opened)return {hint:'Collect the lantern shard from the chest to open the gateway.'};
 if(!goal&&destination!==PREVIOUS_CHAPTER&&!encounterCleared(game))return {hint:'Defeat the guardians here first.'};
 if(!actor||game.status!=='playing'||actor.id!==game.activeActorId||actor.hp<=0||actor.defeated||actor.bot||actor.enemy)return {hint:'Wait for your turn to use this location.'};
 const hold=goal?.kind==='hold';
 const near=(cell:Cell)=>distance(at,cell)<=(hold?0:1);
 if(!near(actor)){
  if(!actor.movement)return {hint:'You’re out of movement. Approach on your next turn.'};
  const route=routeStep(game,actor,near);
  if(!route)return {hint:'There’s no clear route this turn.'};
  return {hint:route.reaches?hold?'Stand on the stone until the round ends.':'Move into reach, then select it again.':'You’ll need another move to get there.',
   action:{type:'move',label:route.reaches?hold?'Move onto stone':'Move into reach':'Move closer',step:route.step}};
 }
 if(passage){
  if(!canUsePassage(game,actor,passage))return {hint:'You can’t use this passage right now.'};
  return {hint:game.travel?'You can come back through this passage.':'The party will travel together.',
   action:{type:'passage',label:passage.label.startsWith('Return')?'Return':'Enter'}};
 }
 if(hold)return {hint:`Stay here until the round ends. Held ${goal.progress} of ${goal.need} rounds.`};
 if(goal&&actor.actionUsed)return {hint:'You’ll need your action next turn.'};
 const quest=getQuestAction(game,actor);
 if(!quest?.available)return {hint:'This action is unavailable.'};
 if(goal){
  // The engine acts on the first adjacent, unsealed goal. Never confirm a different one.
  const target=goal.at.find((cell,i)=>!goal.sealed?.[i]&&distance(actor,cell)<=1);
  if(!target||distance(target,at)!==0)return {hint:'Select the other nearby objective first.'};
 }
 return {hint:goal?'This uses your action.':quest.hint,action:{type:quest.type,label:quest.label}};
}

/** Stable sort retains the scene's front-to-back order within each priority. */
export function rankedHits(hits:string[],targets:ReadonlySet<string>,quickTargets:ReadonlySet<string>){
 const score=(id:string)=>targets.has(id)?2:quickTargets.has(id)?1:0;
 return [...new Set(hits)].sort((a,b)=>score(b)-score(a));
}
