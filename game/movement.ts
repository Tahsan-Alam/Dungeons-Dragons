import {cellKey, neighbors, walkable} from './board-map.ts';
import {localActors, locationOf, viewBoard} from './travel.ts';
import type {Actor, Cell, GameState} from './types.ts';

/** Breadth-first routes in stable neighbor order for input, scripted turns and animation. */
export function movementSearch(state: GameState, actor: Actor, limit = actor.movement) {
  const game = actor.enemy ? state : viewBoard(state, locationOf(actor));
  const blocked = new Set<string>(), transit = new Set<string>();
  for (const other of localActors(game)) {
    if (other.id === actor.id || other.defeated) continue;
    // Since tactics 2 a hero can step over a fallen ally, but cannot stop on them.
    const canCross = (game.tactics ?? 0) >= 2 && !actor.enemy && !other.enemy && other.hp <= 0;
    (canCross ? transit : blocked).add(cellKey(other.x, other.y));
  }
  const origin = {x: actor.x, y: actor.y};
  const distances = new Map([[cellKey(actor.x, actor.y), 0]]);
  const parents = new Map<string, Cell>();
  const queue = [origin];
  for (const cell of queue) {
    const distance = distances.get(cellKey(cell.x, cell.y))!;
    if (distance >= limit) continue;
    for (const next of neighbors(cell.x, cell.y)) {
      const key = cellKey(next.x, next.y);
      if (distances.has(key) || blocked.has(key) || !walkable(game, next.x, next.y)) continue;
      distances.set(key, distance + 1);
      parents.set(key, cell);
      queue.push(next);
    }
  }
  for (const key of transit) distances.delete(key);
  const positions = transit.size ? queue.filter(p => distances.has(cellKey(p.x, p.y))) : queue;
  return {distances, positions, parents};
}

export function movementPath(game: GameState, actor: Actor, target: Cell, limit = actor.movement): Cell[] | null {
  const {distances, parents} = movementSearch(game, actor, limit);
  if (!distances.has(cellKey(target.x, target.y))) return null;
  const path: Cell[] = [];
  for (let cell: Cell | undefined = {x: target.x, y: target.y}; cell; cell = parents.get(cellKey(cell.x, cell.y))) {
    path.push(cell);
  }
  return path.reverse();
}
