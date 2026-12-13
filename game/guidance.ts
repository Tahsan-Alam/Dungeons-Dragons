import {activeChapterGoal,attackPower,canUsePassage,canUseTechnique,encounterCleared,getQuestAction,getValidTargets,techniqueTargets} from './engine.ts';
import {storyGoal} from './campaign.ts';
import {recall} from './deeds.ts';
import {gameMasterDisposition} from './game-master.ts';
import {boardKey,currentRoom,passagesFor,PREVIOUS_CHAPTER} from './structure-board.ts';
import {localActors,playerBoard} from './travel.ts';
import {CLASS_INFO,type Actor,type Cell,type GameAction,type GameState} from './types.ts';
import {threatsAt} from './keepers.ts';
import {movementSearch,routeStep} from './movement.ts';
import {distance} from './board-map.ts';
import {COVER,FOLLOW_UP,openingFrom} from './teamwork.ts';
import {fieldTactics,profileOf,teamTactics,TECHNIQUE} from './tactics.ts';
import {burstTargets,groundAt,pushPath,ridgeBonus} from './terrain.ts';

/** Passing a turn on a cleared board can replenish movement without adding a log entry. */
export function guidancePosition(game:GameState){
 return JSON.stringify([boardKey(game),game.activeActorId,game.round,game.eventSequence]);
}

/** One suggested first step. It can be previewed, but only player input commits an action. */
export type TurnSuggestion={action:GameAction;advice:string;opening?:{foeId:string;prompt:string}};

function followUp(game:GameState,hero:Actor,targets:Actor[],cells:Cell[]):TurnSuggestion|undefined {
 const openings=new Map(localActors(game).filter(a=>a.openedBy).map(a=>[a.id,openingFrom(game,hero,a)]));
 if(!openings.size)return;
 for(const cell of [hero,...cells]){
  const reachable=cell===hero?targets:getValidTargets(game,{...hero,...cell});
  const foe=reachable.find(a=>openings.get(a.id));
  if(!foe)continue;
  const ally=openings.get(foe.id)!;
  const opening={foeId:foe.id,prompt:`${ally.name} left ${foe.name} open. Follow up?`};
  const bonus=foe.guarding?'Guard cancels advantage, but the damage bonus still applies.':'You also get advantage.';
  const why=`Attack ${foe.name} before ${ally.name}’s next turn for +${FOLLOW_UP} damage on a hit. ${bonus} A miss spends the opening too.`;
  if(cell!==hero)return {...moveToward(hero,cell,why),opening};
  return {action:{type:'attack',targetId:foe.id},advice:why,opening};
 }
}

function position(from:Cell,to:Cell){
 const dx=to.x-from.x,dy=to.y-from.y;
 const offset=(tiles:number,direction:string)=>`${Math.abs(tiles)} ${Math.abs(tiles)===1?'tile':'tiles'} ${direction}`;
 return [dx&&offset(dx,dx>0?'right':'left'),dy&&offset(dy,dy>0?'down':'up')].filter(Boolean).join(' and ');
}

function moveToward(hero:Actor,cell:Cell,why:string):TurnSuggestion{
 return {action:{type:'move',x:cell.x,y:cell.y},advice:`Choose Move. Select the square ${position(hero,cell)} from ${hero.name}. ${why}`};
}

/** Explain the tactical payoff before recommending a limited resource. */
function classPlay(game:GameState,hero:Actor,foes:Actor[],powers:Actor[]):TurnSuggestion|undefined {
 const cls=hero.heroClass;
 const skill=(target:Actor,why:string):TurnSuggestion=>({
  action:{type:'ability',targetId:target.id},
  advice:`Use ${CLASS_INFO[cls].ability} on ${target.name}. ${why}`,
 });
 if(cls==='mage'){
  const group=powers.map(foe=>({foe,near:burstTargets(game,hero,foe)})).sort((a,b)=>b.near.length-a.near.length)[0];
  if(group?.near.length)return skill(group.foe,`A hit also catches ${group.near.map(a=>a.name).join(' and ')}.`);
 }
 if(cls==='cleric'){
  const hurt=powers.find(a=>a.hp*2<a.maxHp);
  if(hurt)return skill(hurt,`They have only ${hurt.hp} HP left.`);
 }
 if(cls==='druid'&&localActors(game).some(a=>!a.enemy&&a.heroClass==='rogue'&&a.hp>0)){
  const pin=powers.find(foe=>!foe.rooted&&!foe.keeper&&foe.hp>7);
  if(pin)return skill(pin,'Roots prevent movement and let a rogue land the stronger Sneak attack until this foe acts.');
 }
 if(canUseTechnique(game,hero)&&(cls==='knight'||cls==='ranger'||cls==='rogue')){
  const targets=techniqueTargets(game,hero);
  const free=(target:Actor,why:string):TurnSuggestion=>({
   action:{type:'technique',targetId:target.id},
   advice:`Try ${TECHNIQUE[cls].name} on ${target.name}. ${why} You keep your action.`,
  });
  if(cls==='knight')for(const target of targets){
   const path=pushPath(game,target,hero,2);
   if(path.thorns)return free(target,'Push them through thorns for 3 damage.');
   if(path.slammed&&distance(path,hero)===1)return free(target,'The collision deals 1d6 damage and leaves them in reach.');
  }
  if(cls==='ranger'){
   const pin=targets.find(a=>!a.keeper&&!a.rooted&&distance(hero,a)>1&&a.intent?.kind==='strike');
   if(pin)return free(pin,'Pin them before they can move toward their mark.');
  }
  if(cls==='rogue'&&!(game.options.rules==='simple'&&profileOf(game).sureHits)){
   const foe=targets.find(a=>!a.exposed&&a.hp>7);
   if(foe)return free(foe,'Lower their armour before you strike.');
  }
 }
 const foe=foes.find(a=>a.hp>7&&powers.some(t=>a.id===t.id));
 if(!foe)return;
 if(cls==='rogue'&&attackPower(game,hero,foe,true).sneak)return skill(foe,foe.rooted?'The roots give you +7 damage.':'An adjacent ally gives you +7 damage.');
 if(cls==='ranger')return skill(foe,'Advantage and 4 extra damage make this a good time to spend a use.');
 if(cls==='knight'||cls==='mage')return skill(foe,`They have ${foe.hp} HP. A hit deals ${cls==='knight'?5:4} extra damage.`);
}

/** Use the engine's actual range and line-of-sight rules, including around corners. */
export function approachTarget(game:GameState,hero:Actor,foe:Actor){
 if(hero.id!==game.activeActorId||hero.actionUsed||!foe.enemy||foe.defeated||foe.hp<=0)return;
 return routeStep(game,hero,
  cell=>getValidTargets(game,{...hero,...cell}).some(target=>target.id===foe.id),
  cell=>!threatsAt(game,cell).length);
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
  const toward=routeStep(game,hero,cell=>distance(cell,destination)<=1,cell=>!threatsAt(game,cell).length);
  return toward?moveToward(hero,toward.step,`This takes you closer to the ${exit?'return passage':game.chest.opened?'gateway':'chest'}.`):end;
 }
 const activeGoal=activeChapterGoal(game);
 const holding=activeGoal?.kind==='hold'&&distance(hero,activeGoal.at[0])===0;
 const stone=activeGoal?.kind==='hold'&&!holding?cells.find(cell=>distance(cell,activeGoal.at[0])===0):undefined;
 const charge=stone&&moveToward(hero,stone,'Stay on the lantern stone until the round ends to charge it.');
 if(hero.actionUsed)return charge??end;
 const power=CLASS_INFO[hero.heroClass].ability;
 const abilities=getValidTargets(game,hero,true);
 const fallen=hero.heroClass==='cleric'&&abilities.find(a=>a.hp<=0);
 if(fallen)return {action:{type:'ability',targetId:fallen.id},advice:`Use ${power} on ${fallen.name} to bring them back into the fight.`};
 if(activeGoal?.kind==='rescue'){
  const rescue=cells.find(cell=>distance(cell,activeGoal.at[0])<=1);
  if(rescue)return moveToward(hero,rescue,activeGoal.progress+1>=activeGoal.need?
   'Choose Free captive now. This is the last round.':'Then choose Free captive to earn potions for the party.');
 }
 if(hero.hp*3<=hero.maxHp&&hero.potions>0)return {action:{type:'potion'},advice:`${hero.name} has ${hero.hp} HP left. Choose Potion to spend this action on healing.`};
 const foes=getValidTargets(game,hero).sort((a,b)=>a.hp-b.hp);
 const teamwork=followUp(game,hero,foes,holding||charge?[]:cells);
 if(teamwork)return teamwork;
 if(fieldTactics(game)){
  const skill=classPlay(game,hero,foes,abilities);
  if(skill)return skill;
  if(!foes.length&&!holding&&!charge&&!(game.options.rules==='simple'&&profileOf(game).sureHits)){
   const ridge=cells.find(c=>groundAt(game,c)==='ridge');
   const target=ridge&&getValidTargets(game,{...hero,...ridge}).find(a=>ridgeBonus(game,ridge,a));
   if(ridge&&target)return moveToward(hero,ridge,`Take high ground for +2 to hit ${target.name}.`);
  }
 }
 if(foes.length)return {action:{type:'attack',targetId:foes[0].id},advice:`Select ${foes[0].name} (${foes[0].hp} HP) and choose Attack. You’re already in reach.`};
 if(abilities.length)return {action:{type:'ability',targetId:abilities[0].id},advice:`Choose ${power} and select ${abilities[0].name}. You have ${hero.abilityUses} ${hero.abilityUses===1?'use':'uses'} left.`};
 if(holding)return {action:{type:'guard'},advice:'Choose Guard and stay on the lantern stone until the round ends.'};
 if(charge)return charge;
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
 if(/\b(remember|our choices|past decisions|last chapter|our deeds)\b/i.test(text)&&recall(game))return recall(game);
 if(game.status==='victory')return 'The lantern is restored. Your adventure is complete; return to Adventures to replay it or start a new quest.';
 if(game.status==='defeat')return 'The party has fallen. You can replay the adventure or try a new quest with more companions.';
 if(/\b(end|finish|wrap|ending|stop\s+soon)\b/i.test(text))return game.story?.direction?.endAfterChapter?'We’ll end at this chapter’s gateway, after you defeat its guardians and collect the shard.':'The host can choose “End after this chapter”. You’ll still finish this encounter and collect its shard before a short closing scene.';
 if(/\b(faster|hurry|quicker|speed\s*up|brisk|pace)\b/i.test(text))return game.story?.direction?.pace==='brisk'?'I’ll keep narration brief and guide you toward the next objective. Turns and dice still follow the game rules.':'The host can choose “A little faster” for shorter narration and direct guidance. Turns and dice still follow the game rules.';
 const active=game.actors.find(a=>a.id===game.activeActorId),mine=game.actors.find(a=>a.playerId===playerId);
 const foes=localActors(game).filter(a=>a.enemy&&a.hp>0&&!a.defeated),near=(a:{x:number;y:number})=>mine?Math.abs(a.x-mine.x)+Math.abs(a.y-mine.y):0;
 if(mine&&teamTactics(game)&&/\b(teamwork|together|cooperate|assist|follow[ -]?up|cover)\b/i.test(text)){
  const ally=localActors(game).find(a=>!a.enemy&&a.id!==mine.id&&!a.defeated&&a.hp>0);
  if(!ally)return 'You need a standing companion on this board to work together. Guard still protects you on your own.';
  const tip=suggestTurn(game,playerId);
  if(tip?.opening)return tip.advice;
  return `When one hero hits, a different hero can follow up on that foe with advantage and +${FOLLOW_UP} damage before the first hero’s next turn. Or Guard beside ${ally.name} to give them +${COVER} armour while you stay adjacent.`;
 }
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
