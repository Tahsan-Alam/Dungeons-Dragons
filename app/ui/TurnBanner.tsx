'use client';
import {useEffect, useRef, useState} from 'react';
import type {Actor, GameState} from '../../game/types';
import {playSound} from './sound/engine';
import {ActorPortrait} from './ActorArt';
import {nextSummary, startSummary} from './turn-summary';

interface Props {
  game: GameState;
  spotlight?: Actor;
  skip?: () => void;
  hidden: boolean;
  ready?: string;
  hero?: Actor;
  loot?: string;
}

/** Follow the frame on screen, never the future state behind a dice presentation. */
export default function TurnBanner({game, spotlight, skip, hidden, ready, hero, loot}: Props) {
  const [feed, setFeed] = useState(() => startSummary(game));
  const [expired, setExpired] = useState(0);
  const next = nextSummary(feed, game);
  if (next !== feed) setFeed(next);
  const message = next.message;
  const visible = message && message.id > expired && (!spotlight || message.actorId === spotlight.id) ? message : null;
  // A single handoff survives polls and brief locks, then yields to the next actual action.
  const lastCue = useRef(ready);
  const [turn, setTurn] = useState({key: ready, at: game.eventSequence});
  if (ready && turn.key !== ready) setTurn({key: ready, at: game.eventSequence});
  useEffect(() => {
    if (!ready) return;
    if (lastCue.current !== ready) {
      lastCue.current = ready;
      playSound('turn-yours');
    }
    const timer = setTimeout(() => setTurn({key: ready, at: -1}), 3000);
    return () => clearTimeout(timer);
  }, [ready]);
  const personal = hero && (loot || (ready && turn.key === ready && turn.at === game.eventSequence));
  const actor = personal ? hero : spotlight ?? (visible && game.actors.find(a => a.id === visible.actorId));
  useEffect(() => {
    if (hidden || !visible) return;
    const timer = setTimeout(() => setExpired(visible.id), 5500);
    return () => clearTimeout(timer);
  }, [hidden, visible]);

  return <div className="ph-announcement" role="status" aria-live="polite" aria-atomic="true">
    {actor && !hidden ? <div className={`ph-spotlight ph-glass ph-ui${personal ? ' personal' : ''}${actor.enemy ? ' foe' : ''} ${visible?.outcome ?? ''}`}>
      <span className="ph-face" aria-hidden="true"><ActorPortrait actor={actor} biome={game.options.biome}/></span>
      <span className="ph-spotlight-text">
        {personal ? <>
          <span className="realm-eyebrow">{loot ? 'Chest opened' : 'Your turn'}</span>
          <strong>{loot || `${actor.name} · ${actor.movement} ${actor.movement === 1 ? 'tile' : 'tiles'} · ${actor.actionUsed ? 'action spent' : '1 action'}`}</strong>
        </> : visible ? <strong>{visible.text}</strong> : <>
          <span className="realm-eyebrow">{actor.enemy ? 'Enemy turn' : actor.bot ? 'Companion’s turn' : 'Player’s turn'}</span>
          <strong>{actor.name}</strong>
        </>}
      </span>
      {spotlight && skip ? <button type="button" className="ph-link" onClick={skip}>Skip</button> : null}
    </div> : null}
  </div>;
}
