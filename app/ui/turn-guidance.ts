import type {Actor,GameState} from '../../game/types';
import {activeChapterGoal,canUsePassage,encounterCleared,getQuestAction,getReachable,getValidTargets,techniqueTargets} from '../../game/engine.ts';
import {distance} from '../../game/board-map.ts';
import {TECHNIQUE} from '../../game/tactics.ts';
import {groundAt} from '../../game/terrain.ts';
import {inRuneRange} from '../../game/waystones.ts';
import {landmark,LANDMARK,siteSpent} from '../../game/landmarks.ts';
import {canEquip} from '../../game/relics.ts';
import {currentRoom,passagesFor} from '../../game/structure-board.ts';
import {CLASS_INFO,SUPPORT_ABILITY} from '../../game/types.ts';
import {KEEPER_PROFILE,threatsAt} from '../../game/keepers.ts';

/** Presentation copy derives availability from the same rules as the board. */
export function turnGuidance(game:GameState,actor:Actor|undefined,myTurn:boolean,tool:'move'|'attack'|'ability'|'technique'):string {
 if(game.status!=='playing')return game.status==='victory'?'Adventure complete. The lantern is restored.':'The party has fallen. Your adventure is saved.';
 if(!myTurn||!actor)return `Waiting for ${actor?.name??'the party'}. You can inspect characters or read the log.`;
 const danger=threatsAt(game,actor)[0];
 if(danger)return keeperWarning(danger,actor,danger.plan?.move==='hunt'&&game.tiles.some(t=>t.decoration==='refuge'));
 const quest=getQuestAction(game,actor);
 const goal=activeChapterGoal(game);
 if(tool==='move'&&goal?.kind==='rescue'&&goal.progress+1>=goal.need&&!actor.actionUsed){
  if(quest?.available)return 'Last round to rescue the captive. Choose Free captive now to use your action.';
  if(getReachable(game,actor).some(cell=>distance(cell,goal.at[0])<=1))return 'Last round to rescue the captive. Move beside them and choose Free captive.';
 }
 const passages=passagesFor(game),nearby=passages.find(p=>canUsePassage(game,actor,p));
 if(nearby&&!quest?.available)return `${nearby.label}. Select the passage to travel.`;
 if(currentRoom(game)&&encounterCleared(game)){
  if(!actor.movement)return 'End your turn to recover movement, then reach a passage.';
  return tool==='move'?'Move beside a passage to explore or return.':'Choose Move, then head to a passage.';
 }
 if(quest){
  if(!quest.available&&actor.movement===0)return `End your turn to recover movement, then reach the ${game.chest.opened?'gateway':'chest'}.`;
  if(!quest.available&&tool!=='move')return `Choose Move. ${quest.hint}`;
  return passages.length?`${quest.hint} You can also use a marked passage.`:quest.hint;
 }
 if(tool==='move'){
  if(goal?.kind==='hold'&&!distance(goal.at[0],actor))return `Stay here until round end to charge the lantern stone (${goal.progress}/${goal.need}). ${actor.actionUsed?'End your turn when ready.':'You can still act.'}`;
  if(canEquip(game,actor)&&!actor.relic)return 'Relics found. Open Gear to equip one for free.';
  const site=landmark(game);
  if(site&&!siteSpent(game)&&distance(actor,site)<=1)return `${LANDMARK[site.landmark].name} in reach. Open ${canEquip(game,actor)?'Gear':'Sites'} to see who it affects.`;
  if(inRuneRange(game,actor))return 'Waystone in reach. Choose a free rune before moving on.';
  if(!actor.actionUsed&&game.tiles.some(t=>groundAt(game,t)==='cracked'&&distance(t,actor)===1))
   return `Cracked obstacle nearby. Open ${canEquip(game,actor)?'Gear':'Sites'} → Field to break through for one action.`;
 }
 if(tool==='technique'){
  const t=TECHNIQUE[actor.heroClass],who=t.target==='ally'?'ally':'foe';
  return techniqueTargets(game,actor).length?`${t.name}: select a highlighted ${who}.`:`No ${who} in reach for ${t.name}. Choose Move to get closer.`;
 }
 // Foes announce their next blow (tactics edition); being marked is worth a word.
 const marks=game.tactics?game.actors.filter(a=>a.enemy&&a.hp>0&&!a.defeated&&a.intent?.kind==='strike'&&a.intent.targetId===actor.id).length:0;
 const marked=marks?` ${marks===1?'A foe has':`${marks} foes have`} marked you.`:'';
 if(actor.actionUsed)return actor.movement>0?'Action used. Reposition or end your turn.'+marked:'Turn complete. End your turn to continue.';
 if(tool==='attack'||tool==='ability'){
  const support=tool==='ability'&&!!SUPPORT_ABILITY[actor.heroClass], healing=tool==='ability'&&actor.heroClass==='cleric';
  const targets=getValidTargets(game,actor,tool==='ability');
  if(!targets.length){
   if(healing&&!game.actors.some(a=>!a.enemy&&!a.defeated&&a.hp<a.maxHp))return 'Your allies are at full health. Choose another action.';
   if(actor.movement===0)return healing?'No injured ally in reach. Choose another action or end your turn.':support?'No ally in reach. Choose another action or end your turn.':'No enemy in reach. Guard or choose another available action.';
   return healing?'No injured ally in reach. Choose Move to get closer with a clear line of sight.':support?'No ally in reach. Choose Move to get closer.':'No enemy in reach. Choose Move to get closer with a clear line of sight.';
  }
  const count=`${targets.length} ${targets.length===1?'target':'targets'} available`;
  return `${tool==='ability'?CLASS_INFO[actor.heroClass].ability:'Attack'}: ${count}. Select a highlighted ${support?'ally':'enemy'}.`;
 }
 if(actor.movement>0)return 'Select a highlighted tile to move, or a foe to see your attack odds.'+marked;
 return (getValidTargets(game,actor).length?'Movement used. Select a foe to see your attack odds.':'Movement used. No foe in reach. Guard or choose another available action.')+marked;
}

/** Standing on a Keeper's marked tiles: the one thing worth saying before anything else. */
function keeperWarning(keeper:Actor,actor:Actor,light:boolean):string {
 const move=KEEPER_PROFILE[keeper.keeper!].moveName??'its attack';
 if(actor.movement>0)return `You stand on ${keeper.name}’s marked ground. Move off it${light?' or into the shrine’s light':''} before ${move} lands.`;
 return actor.actionUsed?`${move} will catch you here. End your turn and hold on.`:`${move} will catch you here. Guard to soften the blow.`;
}
