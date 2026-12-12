import {getQuestAction, getValidTargets} from '../../game/engine.ts';
import {threatsAt} from '../../game/keepers.ts';
import type {Actor, Cell, GameState} from '../../game/types.ts';

/** Preview a reachable destination without submitting a move or consuming dice. */
export function movePreview(game: GameState, actor: Actor, route: Cell[]) {
  const steps = route.length - 1;
  const destination = {...actor, ...route[steps], movement: actor.movement - steps};
  const danger = threatsAt(game, destination).length > 0;
  const quest = getQuestAction(game, destination);
  const targets = getValidTargets(game, destination);
  const details = [`${steps} ${steps === 1 ? 'tile' : 'tiles'} · ${steps * 5} ft`];
  if (danger) details.push('In the Keeper’s path');
  if (quest?.available) details.push(quest.label);
  if (targets.length) details.push(targets.length === 1 ? `Attack ${targets[0].name}` : `${targets.length} foes in reach`);
  return {danger, targets, text: details.join(' · ')};
}
