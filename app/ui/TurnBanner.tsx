'use client';
import {useEffect, useState} from 'react';
import type {Actor, GameState} from '../../game/types';
import {ActorPortrait} from './ActorArt';
import {nextSummary, startSummary} from './turn-summary';

interface Props {
  game: GameState;
  spotlight?: Actor;
  skip?: () => void;
  hidden: boolean;
}

/** Follow the frame on screen, never the future state behind a dice presentation. */
export default function TurnBanner({game, spotlight, skip, hidden}: Props) {
  const [feed, setFeed] = useState(() => startSummary(game));
  const [expired, setExpired] = useState(0);
  const next = nextSummary(feed, game);
  if (next !== feed) setFeed(next);
  const message = next.message;
  const visible = message && message.id > expired && (!spotlight || message.actorId === spotlight.id) ? message : null;
  const actor = spotlight ?? (visible && game.actors.find(a => a.id === visible.actorId));
  useEffect(() => {
    if (hidden || !visible) return;
    const timer = setTimeout(() => setExpired(visible.id), 5500);
    return () => clearTimeout(timer);
  }, [hidden, visible]);

  return <div className="ph-announcement" role="status" aria-live="polite" aria-atomic="true">
    {actor && !hidden ? <div className={`ph-spotlight ph-glass ph-ui${actor.enemy ? ' foe' : ''} ${visible?.outcome ?? ''}`}>
      <span className="ph-face" aria-hidden="true"><ActorPortrait actor={actor} biome={game.options.biome}/></span>
      <span className="ph-spotlight-text">
        {visible ? <strong>{visible.text}</strong> : <>
          <span className="realm-eyebrow">{actor.enemy ? 'Enemy turn' : actor.bot ? 'Companion’s turn' : 'Player’s turn'}</span>
          <strong>{actor.name}</strong>
        </>}
      </span>
      {spotlight && skip ? <button type="button" className="ph-link" onClick={skip}>Skip</button> : null}
    </div> : null}
  </div>;
}
