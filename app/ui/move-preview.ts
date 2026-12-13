import {activeChapterGoal, getQuestAction, getValidTargets} from '../../game/engine.ts';
import {distance} from '../../game/board-map.ts';
import {attackForecast} from './attack-roll.ts';
import {coverFrom,COVER,FOLLOW_UP} from '../../game/teamwork.ts';
import {entryCost,groundAt,RIDGE_BONUS} from '../../game/terrain.ts';
import {threatsAt} from '../../game/keepers.ts';
import {inRuneRange} from '../../game/waystones.ts';
import {LANDMARK,landmark,siteSpent} from '../../game/landmarks.ts';
import type {Actor, Cell, GameState} from '../../game/types.ts';

/** Preview a reachable destination without submitting a move or consuming dice. */
export function movePreview(game: GameState, actor: Actor, route: Cell[], selectedId?: string) {
  const steps = route.length - 1;
  const cost=route.slice(1).reduce((total,c)=>total+entryCost(game,c),0);
  const destination = {...actor, ...route[steps], movement: actor.movement - cost};
  const danger = threatsAt(game, destination).length > 0;
  const quest = getQuestAction(game, destination);
  const targets = getValidTargets(game, destination);
  const details = [`${steps} ${steps === 1 ? 'tile' : 'tiles'} · ${steps * 5} ft`];
  if (danger) details.push('In the Keeper’s path');
  if(cost>steps)details.push(`Thorns · costs ${cost} movement`);
  if(groundAt(game,destination)==='ridge')details.push(`Ridge · +${RIDGE_BONUS} to ranged rolls`);
  if(!actor.actionUsed&&game.tiles.some(t=>t.terrain==='cracked'&&distance(t,destination)===1))details.push('Cracked obstacle · Field');
  const cover=coverFrom(game,actor,destination);
  if(cover)details.push(`${cover.name} covers you (+${COVER} AC)`);
  else if(coverFrom(game,actor))details.push(`Leaving cover (−${COVER} AC)`);
  if (quest?.available) details.push(quest.label);
  const goal = activeChapterGoal(game);
  if (goal?.kind === 'hold') {
    if (!distance(goal.at[0], destination)) details.push(`Hold until round end · ${goal.progress + 1}/${goal.need}`);
    else if (!distance(goal.at[0], actor)) details.push('Leaving the lantern stone');
  }
  if (inRuneRange(game,destination)) details.push('Waystone · free rune');
  const site=landmark(game);
  if(site&&!siteSpent(game)&&distance(site,destination)<=1)details.push(LANDMARK[site.landmark].name+' in reach');
  const selected = game.actors.find(a=>a.id===selectedId && a.enemy && !a.defeated && a.hp>0);
  if (selected && !actor.actionUsed) {
    if(targets.some(a=>a.id===selected.id)){
      const forecast=attackForecast(game,destination,selected);
      details.push(`${selected.name} · ${forecast.hit}% to hit`);
      if(forecast.assist)details.push(`Follow-up +${FOLLOW_UP} damage`);
    }else details.push(`${selected.name} still out of reach`);
  } else if (targets.length) details.push(targets.length === 1 ? `Attack ${targets[0].name}` : `${targets.length} foes in reach`);
  return {danger, targets, text: details.join(' · ')};
}
