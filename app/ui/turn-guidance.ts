import type {Actor,GameState} from '../../game/types';
import {canUsePassage,encounterCleared,getQuestAction,getValidTargets,techniqueTargets} from '../../game/engine.ts';
import {TECHNIQUE} from '../../game/tactics.ts';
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
   if(actor.movement===0)return healing?'No injured ally in reach. Choose another action or end your turn.':support?'No ally in reach. Choose another action or end your turn.':'No enemy in reach. Guard, use a potion, or end your turn.';
   return healing?'No injured ally in reach. Choose Move to get closer with a clear line of sight.':support?'No ally in reach. Choose Move to get closer.':'No enemy in reach. Choose Move to get closer with a clear line of sight.';
  }
  const count=`${targets.length} ${targets.length===1?'target':'targets'} available`;
  return `${tool==='ability'?CLASS_INFO[actor.heroClass].ability:'Attack'}: ${count}. Select a highlighted ${support?'ally':'enemy'}.`;
 }
 return (actor.movement>0?'Select a highlighted tile to move, or an enemy to attack.':'Movement used. Attack, use a power, or guard; then end turn.')+marked;
}

/** Standing on a Keeper's marked tiles: the one thing worth saying before anything else. */
function keeperWarning(keeper:Actor,actor:Actor,light:boolean):string {
 const move=KEEPER_PROFILE[keeper.keeper!].moveName??'its attack';
 if(actor.movement>0)return `You stand on ${keeper.name}’s marked ground. Move off it${light?' or into the shrine’s light':''} before ${move} lands.`;
 return actor.actionUsed?`${move} will catch you here. End your turn and hold on.`:`${move} will catch you here. Guard to soften the blow.`;
}
