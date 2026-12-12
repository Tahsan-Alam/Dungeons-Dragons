import {canUsePassage,encounterCleared,getQuestAction,getValidTargets} from './engine.ts';
import {storyGoal} from './campaign.ts';
import {gameMasterDisposition} from './game-master.ts';
import {boardKey,currentRoom,passagesFor,PREVIOUS_CHAPTER} from './structure-board.ts';
import {localActors,playerBoard} from './travel.ts';
import {CLASS_INFO,type Actor,type Cell,type GameAction,type GameState} from './types.ts';
import {threatsAt} from './keepers.ts';
import {movementSearch} from './movement.ts';
import {cellKey,distance} from './board-map.ts';

/** Passing a turn on a cleared board can replenish movement without adding a log entry. */
export function guidancePosition(game:GameState){
 return JSON.stringify([boardKey(game),game.activeActorId,game.round,game.eventSequence]);
}

/** One suggested first step. It can be previewed, but only player input commits an action. */
export type TurnSuggestion={action:GameAction;advice:string};

function position(from:Cell,to:Cell){
 const dx=to.x-from.x,dy=to.y-from.y;
 const offset=(tiles:number,direction:string)=>`${Math.abs(tiles)} ${Math.abs(tiles)===1?'tile':'tiles'} ${direction}`;
 return [dx&&offset(dx,dx>0?'right':'left'),dy&&offset(dy,dy>0?'down':'up')].filter(Boolean).join(' and ');
}

function moveToward(hero:Actor,cell:Cell,why:string):TurnSuggestion{
 return {action:{type:'move',x:cell.x,y:cell.y},advice:`Choose Move. Select the square ${position(hero,cell)} from ${hero.name}. ${why}`};
}

export function suggestTurn(state:GameState,playerId:string):TurnSuggestion|null {
 const game=playerBoard(state,playerId);
 const hero=game.actors.find(a=>a.id===game.activeActorId);
 if(game.status!=='playing'||!hero||hero.enemy||hero.bot||hero.playerId!==playerId||hero.defeated||hero.hp<=0)return null;
 const quest=getQuestAction(game,hero);
 if(quest?.available)return {action:{type:quest.type},advice:`Choose ${quest.label}. ${quest.hint}`};
 const danger=threatsAt(game,hero)[0];
 const cells=movementSearch(game,hero).positions.slice(1).filter(cell=>!threatsAt(game,cell).length);
 if(danger&&cells.length)return moveToward(hero,cells[0],`That takes you out of ${danger.name}’s marked area.`);
 const end:TurnSuggestion={action:{type:'end'},advice:'Choose End turn so the others can act. Your movement and action return on your next turn.'};
 const clear=encounterCleared(game);
 const room=currentRoom(game);
 if(clear&&(quest||room)){
  // Work back through the parent passage to resume the quest. A nearby child room
  // remains open for optional exploration, but can never lead the hint into a loop.
  const exit=room?passagesFor(game).find(p=>p.id===room.parent):undefined;
  if(exit&&canUsePassage(game,hero,exit))return {action:{type:'passage',passageId:exit.id},advice:`Choose Return to leave this room. ${exit.label} to continue your quest.`};
  if(!cells.length)return end;
  const destination=exit?.at??(game.chest.opened?game.exit:game.chest);
  const near=cells.find(cell=>distance(cell,destination)<=1);
  if(near)return moveToward(hero,near,exit?`Then choose Return to head back toward the chapter.`:`Then choose ${quest?.label}.`);
  // A passage, chest or gate may be farther away than one turn, or occupied by
  // another hero. Route to an adjacent square and offer only this turn's leg.
  const routes=movementSearch(game,hero,game.width*game.height);
  let toward:Cell|undefined=routes.positions.find(cell=>distance(cell,destination)<=1);
  const reachable=new Set(cells.map(cell=>cellKey(cell.x,cell.y)));
  while(toward&&!reachable.has(cellKey(toward.x,toward.y))){
   toward=routes.parents.get(cellKey(toward.x,toward.y));
  }
  return toward?moveToward(hero,toward,`This takes you closer to the ${exit?'return passage':game.chest.opened?'gateway':'chest'}.`):end;
 }
 if(hero.actionUsed)return end;
 const power=CLASS_INFO[hero.heroClass].ability;
 const abilities=getValidTargets(game,hero,true);
 const fallen=hero.heroClass==='cleric'&&abilities.find(a=>a.hp<=0);
 if(fallen)return {action:{type:'ability',targetId:fallen.id},advice:`Use ${power} on ${fallen.name} to bring them back into the fight.`};
 if(hero.hp*3<=hero.maxHp&&hero.potions>0)return {action:{type:'potion'},advice:`${hero.name} has ${hero.hp} HP left. Choose Potion to spend this action on healing.`};
 const foes=getValidTargets(game,hero).sort((a,b)=>a.hp-b.hp);
 if(foes.length)return {action:{type:'attack',targetId:foes[0].id},advice:`Select ${foes[0].name} (${foes[0].hp} HP) and choose Attack. You’re already in reach.`};
 if(abilities.length)return {action:{type:'ability',targetId:abilities[0].id},advice:`Choose ${power} and select ${abilities[0].name}. You have ${hero.abilityUses} ${hero.abilityUses===1?'use':'uses'} left.`};
 for(const cell of cells){
  const there={...hero,...cell};
  const goal=getQuestAction(game,there);
  if(goal?.available)return moveToward(hero,cell,`Then choose ${goal.label}.`);
  const target=getValidTargets(game,there)[0];
  if(target)return moveToward(hero,cell,`From there you can attack ${target.name}.`);
 }
 const enemies=localActors(game).filter(a=>a.enemy&&!a.defeated&&a.hp>0);
 if(cells.length&&enemies.length){
  const nearest=(c:Cell)=>Math.min(...enemies.map(a=>distance(c,a)));
  const best=cells.reduce((prior,cell)=>nearest(cell)<nearest(prior)?cell:prior,hero as Cell);
  if(best!==hero)return moveToward(hero,best,'Close the distance, then Guard while the party catches up.');
 }
 return {action:{type:'guard'},advice:'Choose Guard to protect yourself, then End turn. No foe is in range right now.'};
}

export function isTurnQuestion(text:string){return /\b(?:what (?:should|can|do) i do|what(?:’s| is)? next|next (?:step|move|turn|action)|first turn|suggest (?:a )?move)\b/i.test(text);}

/** Always available, including while another player is taking a turn. */
export function guidanceFixture(game:GameState,text:string,playerId:string):string {
 const next=isTurnQuestion(text);
 const reply=(next?suggestTurn(game,playerId)?.advice:undefined)??guidanceForBoard(playerBoard(game,playerId),text,playerId);
 const disposition=gameMasterDisposition(game.options.creation?.narrator);
 const lead=disposition&&{steady:'',compassionate:'Take it one step at a time. ',severe:'Here is what matters. ',mischievous:'Let’s avoid the most regrettable option. '}[disposition];
 return ((lead??'')+reply).slice(0,600);
}

function guidanceForBoard(game:GameState,text:string,playerId:string):string {
 if(game.status==='victory')return 'The lantern is restored. Your adventure is complete; return to Adventures to replay it or start a new quest.';
 if(game.status==='defeat')return 'The party has fallen. You can replay the adventure or try a new quest with more companions.';
 if(/\b(end|finish|wrap|ending|stop\s+soon)\b/i.test(text))return game.story?.direction?.endAfterChapter?'We’ll end at this chapter’s gateway, after you defeat its guardians and collect the shard.':'The host can choose “End after this chapter”. You’ll still finish this encounter and collect its shard before a short closing scene.';
 if(/\b(faster|hurry|quicker|speed\s*up|brisk|pace)\b/i.test(text))return game.story?.direction?.pace==='brisk'?'I’ll keep narration brief and guide you toward the next objective. Turns and dice still follow the game rules.':'The host can choose “A little faster” for shorter narration and direct guidance. Turns and dice still follow the game rules.';
 const active=game.actors.find(a=>a.id===game.activeActorId),mine=game.actors.find(a=>a.playerId===playerId);
 const foes=localActors(game).filter(a=>a.enemy&&a.hp>0&&!a.defeated),near=(a:{x:number;y:number})=>mine?Math.abs(a.x-mine.x)+Math.abs(a.y-mine.y):0;
 const room=currentRoom(game);
 if(room&&(!foes.length||/\b(exit|back|return|passage|gateway|chest)\b/i.test(text))){
  const exit=passagesFor(game)[0];
  return foes.length?`Defeat the room’s guardian first. Then stand by the passage and choose ${exit.label}.`
   : `Move beside a marked passage to explore. Choose ${exit.label} at the passage you came through.`;
 }
 if(!room&&game.scene>0&&/\b(back|previous|return)\b/i.test(text))return 'Move beside the marked return passage where this chapter began. You can use it to revisit the previous chapter.';
 if(!room&&/\b(door|trapdoor|structure|cave|passage)\b/i.test(text)){
  const entrance=passagesFor(game).find(passage=>passage.id!==PREVIOUS_CHAPTER);
  return entrance?`${entrance.label} is marked on the board. Once the guardians fall, move beside it and select the passage to enter.`
   : 'This chapter has no structure to explore. Follow the shard objective to the gateway.';
 }
 // Questions about the place itself are answered whoever's turn it is.
 if(/\b(guardians?|enem(y|ies)|foes?|monsters?|keeper)\b/i.test(text)){
  if(!foes.length)return 'No guardians stand here now. The chest is yours to open.';
  const nearest=[...foes].sort((a,b)=>near(a)-near(b))[0];
  return `${foes.length===1?'One guardian stands':`${foes.length} guardians stand`} between you and ${room?'the passages':'the chest'}: ${foes.map(f=>`${f.name} (${f.hp} of ${f.maxHp} health)`).join(', ')}. ${mine?`The nearest is ${nearest.name}, ${near(nearest)} ${near(nearest)===1?'tile':'tiles'} away. `:''}Select one to see its armour and what you need to hit.`;
 }
 if(/\bchest\b/i.test(text))return game.chest.opened?'The chest is open and its lantern shard is safe with the party. Make for the gateway.':foes.length?'The chest holds this chapter’s lantern shard. Its guardians must fall first; then stand beside it and choose Loot chest.':'The guardians are gone. Stand beside the chest and choose Loot chest to take the lantern shard.';
 if(/\b(gateway|gate|exit|way out|way on)\b/i.test(text))return game.chest.opened?`The gateway is open to you. Stand beside it and choose ${game.scene>=storyGoal(game)-1?'Finish adventure':'Next chapter'}.`:'The gateway leads on once this chapter’s shard is taken from the chest. Until then it will not carry you anywhere.';
 if(/\bhow (do|can) i play\b|\brules\b/i.test(text))return 'On your turn, move to a highlighted tile, then take one action: select a foe and attack from its card, use your power, Guard, or drink a Potion. End turn lets the others act. Defeat the guardians, loot the chest for the lantern shard, then reach the gateway.';
 if(active?.playerId!==playerId)return `It’s ${active?.name??'another hero'}’s turn. You can inspect the board and plan your next move. ${game.objective}`;
 if(mine&&mine.hp<=0)return 'Your hero is down. Your companions can heal you; use End turn when it is your turn to let them act.';
 const clear=!game.actors.some(a=>a.enemy&&a.hp>0&&!a.defeated);
 if(clear)return game.chest.opened?`Move beside the glowing gateway, then choose ${game.scene>=storyGoal(game)-1?'Finish adventure':'Next chapter'}.`:'Move beside the chest, then choose Loot chest to collect the shard.';
 if(mine?.actionUsed)return 'Your action is spent. You can use any remaining movement, then choose End turn so your companions can act.';
 return 'Move onto a highlighted tile, then select a foe in reach and attack from its card, or use your power. Guard protects you when no foe is in reach; End turn lets your companions act.';
}
