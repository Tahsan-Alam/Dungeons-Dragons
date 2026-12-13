'use client';
import {useCallback,useState} from 'react';
import type {GameState,ReplayArchive} from '../../game/types';
import type {TurnSpeed} from './controls';
import {stepsFromCommands,turnSteps} from './turn-playback';

export interface SoloSteps {game: GameState; frames: GameState[]}
interface Run {table: GameState; steps: GameState[]; index: number}

/** Plays other characters' turns step by step. Returns the state to draw, whether a playback is running, the current
    step (a key for timing), and ways to advance one step or skip to the end. */
export function usePlayback({id, table, solo, archive, playerId, speed}: {id: string | null; table: GameState | null; solo: SoloSteps | null; archive: ReplayArchive | null | undefined; playerId: string; speed: TurnSpeed}) {
  const [seen, setSeen] = useState<{id: string | null; game: GameState | null; count: number}>({id: null, game: null, count: 0});
  const [run, setRun] = useState<Run | null>(null);
  // A new state from the session: derive its steps once, before the table draws it (React's stored-previous-value pattern).
  // Other hooks in this same render consume "shown" to collect new dice and cues.
  // Never expose the final snapshot even for one render before the first step.
  let active = run;
  if (table !== seen.game || seen.id !== id) {
    const count = archive?.commands.length ?? 0;
    const sameGame = !!table && seen.id === id && !!seen.game;
    const steps = !table || speed === 'skip' || !sameGame ? []
      : solo?.game === table ? turnSteps(solo.frames, table, playerId)
      : archive && count > seen.count ? stepsFromCommands(seen.game!, archive.commands.slice(seen.count), table, playerId) : [];
    setSeen({id, game: table, count});
    active = steps.length && table ? {table, steps, index: 0} : null;
  } else if (speed === 'skip') active = null;
  if (active !== run) setRun(active);
  // The last frame is the confirmed table. Yield control as soon as we reach it.
  const advance = useCallback(() => setRun(current => !current ? current : current.index + 1 >= current.steps.length - 1 ? null : {...current, index: current.index + 1}), []);
  const skip = useCallback(() => setRun(null), []);
  return {shown: active ? active.steps[active.index] : table, playing: !!active, step: active ? `${active.index}/${active.steps.length}` : '', advance, skip};
}
