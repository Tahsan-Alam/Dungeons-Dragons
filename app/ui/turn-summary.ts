import type {GameEvent, GameState} from '../../game/types.ts';
import {boardKey} from '../../game/structure-board.ts';
import {localActors} from '../../game/travel.ts';

export interface TurnSummary {
  id: number;
  actorId: string;
  text: string;
  outcome?: GameEvent['outcome'];
}

/** Start at the displayed frame, so loading a save never announces its history. */
export function startSummary(game: GameState) {
  return {board: boardKey(game), seen: game.eventSequence, start: game.eventSequence, message: null as TurnSummary | null};
}

/** Only read confirmed events. Polls, camera changes and frames with no new
 * actions retain the same message identity. A skipped batch favors a fall. */
export function nextSummary(previous: ReturnType<typeof startSummary>, game: GameState) {
  if (previous.board !== boardKey(game) || game.eventSequence < previous.seen) return startSummary(game);
  if (game.eventSequence === previous.seen) return previous;
  const next = {...previous, seen: game.eventSequence};
  const actors = new Map(localActors(game).map(a => [a.id, a]));
  const events = game.events.filter(e => e.id > previous.start && e.actorId && actors.has(e.actorId)
    && (e.kind === 'action' || e.kind === 'roll'));
  const fresh = events.filter(e => e.id > previous.seen);
  const event = fresh.findLast(e => e.outcome) ?? fresh.findLast(e => e.attack) ?? fresh.at(-1);
  if (!event) return next;

  const index = events.indexOf(event);
  const prior = events[index - 1];
  // Only an immediately preceding hit on this victim can claim a defeat.
  const strike = event.outcome && prior?.id === event.id - 1 && prior.attack?.hit && prior.attack.targetId === event.actorId
    ? prior : event;
  const actor = actors.get(strike.actorId!)!;
  const target = strike.attack && actors.get(strike.attack.targetId);
  let text = event.text;
  if (strike.steps || (strike.attack && target)) {
    let steps = strike.steps ?? 0;
    for (let i = events.indexOf(strike) - 1; i >= 0; i--) {
      const move = events[i];
      if (!move.steps || move.actorId !== actor.id || move.round !== strike.round) break;
      steps += move.steps;
    }
    const moved = steps ? `moved ${steps * 5} ft` : '';
    if (strike.steps) text = `${actor.name} ${moved} · ${steps} ${steps === 1 ? 'tile' : 'tiles'}`;
    else if (target && strike.attack) {
      const {hit, critical, damage} = strike.attack;
      const verb = !hit ? 'missed' : event.outcome === 'defeated' ? 'defeated' : event.outcome === 'down' ? 'downed' : 'hit';
      text = `${actor.name} ${moved ? moved + ' and ' : ''}${verb} ${target.name}${hit ? ` · ${damage} damage${critical ? ' (critical)' : ''}` : ''}`;
      if (target.keeper && event.outcome) text = event.text;
      const assist=actors.get(strike.attack.assistedBy??''),cover=actors.get(strike.attack.coveredBy??'');
      if(assist)text+=` · follow-up with ${assist.name}`;
      if(cover)text+=` · cover from ${cover.name}`;
    }
  }
  next.message = {id: event.id, actorId: actor.id, text, outcome: event.outcome};
  return next;
}
