import {cellKey, neighbors, walkable} from './board-map.ts';
import {localActors, locationOf, viewBoard} from './travel.ts';
import {entryCost} from './terrain.ts';
import {fieldTactics} from './tactics.ts';
import type {Actor, Cell, GameState} from './types.ts';

/** Visit by increasing cost, retaining stable neighbor order within a cost.
 * All edges entering a square have the same cost, so first discovery is optimal. */
export function movementSearch(state: GameState, actor: Actor, limit = actor.movement) {
  const game = actor.enemy ? state : viewBoard(state, locationOf(actor));
  const blocked = new Set<string>(), transit = new Set<string>();
  const occupants=localActors(game);
  const regroup=fieldTactics(game)&&!actor.enemy&&!occupants.some(a=>a.enemy&&a.hp>0);
  for (const other of occupants) {
    if (other.id === actor.id || other.defeated) continue;
    // Allies can make way after combat. Their squares remain illegal destinations.
    const canCross = !actor.enemy&&!other.enemy&&(regroup||((game.tactics??0)>=2&&other.hp<=0));
    (canCross ? transit : blocked).add(cellKey(other.x, other.y));
  }
  const origin = {x: actor.x, y: actor.y};
  const distances = new Map([[cellKey(actor.x, actor.y), 0]]);
  const parents = new Map<string, Cell>();
  const queue:Cell[]=[];
  const buckets:Cell[][]=[[origin]];
  const lengths=new Map([[cellKey(actor.x,actor.y),0]]);
  for(let distance=0;distance<buckets.length;distance++)for(const cell of buckets[distance]??[]){
    queue.push(cell);
    if (distance >= limit) continue;
    for (const next of neighbors(cell.x, cell.y)) {
      const key = cellKey(next.x, next.y);
      if (distances.has(key) || blocked.has(key) || !walkable(game, next.x, next.y)) continue;
      const cost=distance+entryCost(game,next);
      if(cost>limit)continue;
      distances.set(key,cost);
      lengths.set(key,lengths.get(cellKey(cell.x,cell.y))!+1);
      parents.set(key, cell);
      (buckets[cost]??=[]).push(next);
    }
  }
  for (const key of transit) distances.delete(key);
  const positions = transit.size ? queue.filter(p => distances.has(cellKey(p.x, p.y))) : queue;
  return {distances, lengths, positions, parents};
}

/** Follow a shortest path to the first valid destination. The preview must end
 * on a legal stop this turn, even if a fallen ally lies across the path. */
export function routeStep(game: GameState, actor: Actor, destination: (cell: Cell) => boolean,
  canStop: (cell: Cell) => boolean = () => true) {
  if (actor.movement <= 0 || destination(actor)) return;
  const routes = movementSearch(game, actor, game.width * game.height);
  for (const goal of routes.positions) {
    if (!destination(goal) || !canStop(goal)) continue;
    let step: Cell | undefined = goal;
    while (step) {
      const key = cellKey(step.x, step.y);
      const steps = routes.distances.get(key);
      if (steps && steps <= actor.movement && canStop(step)) {
        return {step, steps:routes.lengths.get(key)!, cost:steps, reaches: step === goal};
      }
      step = routes.parents.get(key);
    }
  }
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
