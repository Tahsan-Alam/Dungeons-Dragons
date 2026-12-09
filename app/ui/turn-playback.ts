/* Turn playback: the steps between the state a player saw and the next one, so companions', other players' and enemies'
   turns play out on the table instead of arriving all at once. Presentation only: the steps come from the engine
   (game/replay.ts framesAfter, or the solo session's own run), and the table always ends on the authoritative state. */
import {framesAfter} from '../../game/replay.ts';
import type {GameState,ReplayCommand} from '../../game/types';

/** Milliseconds each step stays on the table, by speed. */
export const TURN_STEP_MS = {watch: 850, fast: 380} as const;
/** A very long sequence (a party down for several rounds) is trimmed to its last steps. */
export const MAX_TURN_STEPS = 48;

const signature = (game: GameState) => `${game.activeActorId}|${game.eventSequence}|${game.scene}|${game.actors.map(a => `${a.id}:${a.x},${a.y},${a.hp}`).join(';')}`;

/** Which steps to show: from the first one where someone other than this player acts, without repeats, ending on `final`. */
export function turnSteps(frames: readonly GameState[], final: GameState, playerId: string): GameState[] {
  const mine = (game: GameState) => game.actors.find(a => a.id === game.activeActorId)?.playerId === playerId && !game.actors.find(a => a.id === game.activeActorId)?.bot;
  const start = frames.findIndex(frame => !mine(frame));
  if (start < 0) return [];
  const steps: GameState[] = [];
  let last = '';
  for (const frame of frames.slice(start)) {
    const key = signature(frame);
    if (key !== last) { steps.push(frame); last = key; }
  }
  // The table ends exactly on the state it was given.
  if (!steps.length || signature(steps.at(-1)!) !== signature(final)) steps.push(final); else steps[steps.length - 1] = final;
  return steps.length > 1 ? steps.slice(-MAX_TURN_STEPS) : [];
}

/** Online: rebuild the steps from the commands accepted since the last state; nothing when they do not reach `final`. */
export function stepsFromCommands(previous: GameState, commands: readonly ReplayCommand[], final: GameState, playerId: string): GameState[] {
  if (!commands.length) return [];
  let frames: GameState[];
  try { frames = framesAfter(previous, commands); } catch { return []; }
  const last = frames.at(-1);
  if (!last || last.eventSequence !== final.eventSequence || last.activeActorId !== final.activeActorId || last.status !== final.status) return [];
  return turnSteps(frames, final, playerId);
}
