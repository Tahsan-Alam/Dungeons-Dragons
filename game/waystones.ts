import {connectedCells, distance} from './board-map.ts';
import {routeStep} from './movement.ts';
import {threatsAt} from './keepers.ts';
import {hash} from './seed.ts';
import {isGroundMark} from './set-pieces.ts';
import {currentRoom, passagesFor} from './structure-board.ts';
import {hasLandmarks,hasWaystones} from './tactics.ts';
import {chapterSite} from './landmarks.ts';
import {localActors} from './travel.ts';
import type {Actor, Cell, GameState, Rune} from './types.ts';

export const RUNES = ['ember','bloom','gale'] as const;
export const RUNE_NAME = {ember:'Ember', bloom:'Bloom', gale:'Gale'} as const;
export function isRune(value: unknown): value is Rune {
  return RUNES.some(rune => rune === value);
}

/** Mark an existing reachable floor tile. No terrain changes or combat RNG. */
export function placeWaystone(game: GameState) {
  if (!hasWaystones(game)) return;
  const avoid = [game.exit, game.chest, ...game.actors, ...passagesFor(game).map(p => p.at), ...(game.goal?.at ?? [])];
  const seed = hash(`${game.options.seed}|stone|${game.scene}`);
  const desired = {x: 7, y: 5 + seed % 5};
  const floor = connectedCells(game, game.actors.find(a => !a.enemy)!)
    .filter(p => {
      const mark=game.tiles[p.y * game.width + p.x].decoration;
      return !avoid.some(a => !distance(a,p)) && (!mark || (isGroundMark(mark) && mark!=='refuge'));
    });
  // Upright scenery can hide the next two rows in the scene camera.
  const clearView = (p: Cell) => [1,2].every(offset => {
    const front=game.tiles[(p.y+offset)*game.width+p.x];
    return front && front.kind!=='wall' && (!front.decoration || isGroundMark(front.decoration));
  });
  floor.sort((a,b) => distance(a,desired) - distance(b,desired));
  const position = floor.find(clearView) ?? floor[0];
  if (position) game.tiles[position.y * game.width + position.x].waystone = true;
  if (!position || !hasLandmarks(game)) return;
  // Leave a second route through the middle of the board, away from the rune.
  const opposite={x:10,y:position.y>=7?5:9};
  const sites=floor.filter(p=>distance(p,position)>=4)
    .sort((a,b)=>distance(a,opposite)-distance(b,opposite));
  const site=sites.find(clearView) ?? sites[0];
  if(site)game.tiles[site.y*game.width+site.x].landmark=chapterSite(game);
}

export function waystone(game: GameState) {
  if (hasWaystones(game) && !currentRoom(game)) return game.tiles.find(t => t.waystone);
}

export function chapterRune(game: GameState, hero: Actor) {
  return hero.runes?.find(item => item.scene === game.scene);
}

export function inRuneRange(game: GameState, hero: Actor) {
  const stone = waystone(game);
  return !!stone && distance(hero,stone) <= 1 && !chapterRune(game,hero);
}

function strength(rune: Rune, rank: number) {
  return rune === 'ember' ? 2 + rank : rune === 'bloom' ? 3 + rank * 2 : 1 + rank;
}

export function runeOffer(hero: Actor, rune: Rune) {
  const rank = Math.min(3, 1 + (hero.runes?.filter(item => item.rune === rune).length ?? 0));
  return {rank, amount: strength(rune,rank)};
}

export function emberBonus(game: GameState, hero: Actor) {
  const item = chapterRune(game,hero);
  return item?.rune === 'ember' && !item.spent ? strength('ember',item.rank) : 0;
}

/** The same restriction is shown in the choice dialog and enforced on the server. */
export function runeUnavailable(game: GameState, hero: Actor, rune: Rune) {
  if (rune === 'bloom' && hero.hp >= hero.maxHp) return 'Health is full';
  if (rune === 'ember' && !localActors(game).some(a => a.enemy && a.hp > 0)) return 'No foes left';
  return '';
}

/** Find the first leg of the shortest walk to the stone, including a stop beside it. */
export function waystoneRoute(game: GameState, hero: Actor, stone: Cell) {
  return routeStep(game,hero,p=>distance(p,stone)<=1,p=>!threatsAt(game,p).length)?.step;
}

/** Only called on the engine's private action copy after ownership and turn checks. */
export function attune(game: GameState, hero: Actor, rune: Rune): string {
  const stone = waystone(game);
  if (!stone || !isRune(rune) || hero.enemy || hero.bot || !localActors(game).includes(hero)) throw new Error('Choose a rune at a waystone.');
  if (chapterRune(game,hero)) throw new Error('You already chose a rune here.');
  if (distance(hero,stone) > 1) throw new Error('Move beside the waystone first.');
  const reason = runeUnavailable(game,hero,rune);
  if (reason) throw new Error(reason);
  const {rank, amount} = runeOffer(hero,rune);
  const healing = Math.min(amount, hero.maxHp - hero.hp);
  (hero.runes ??= []).push({scene:game.scene, rune, rank});
  if (rune === 'bloom') hero.hp += healing;
  if (rune === 'gale') hero.movement += amount;
  const effect = rune === 'bloom' ? `restores ${healing} HP` : rune === 'gale' ? `gains ${amount} movement this turn` : `gains +${amount} damage on the next hit`;
  return `${hero.name} chooses ${RUNE_NAME[rune]} and ${effect}.`;
}
