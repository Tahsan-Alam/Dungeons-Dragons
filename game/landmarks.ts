import {distance} from './board-map.ts';
import {hash} from './seed.ts';
import {currentRoom} from './structure-board.ts';
import {hasLandmarks} from './tactics.ts';
import {localActors} from './travel.ts';
import type {Actor,Cell,GameState,Landmark} from './types.ts';

const SITES = ['well','prism','briars'] as const;
export const LANDMARK = {
  well: {name:'Moonwell', action:'Draw water', text:'Restore up to 4 HP to each injured hero within 3 tiles.'},
  prism: {name:'Dawn prism', action:'Channel light', text:'Give every hero within 3 tiles advantage on their next attack.'},
  briars: {name:'Briar arch', action:'Wake the vines', text:'Root ordinary foes within 4 tiles. They lose movement on their next turn.'},
};
export const isLandmark = (value: unknown): value is Landmark => SITES.some(id=>id===value);
export type Site = Cell & {landmark: Landmark};

export function chapterSite(game: GameState) {
  const first=hash(`${game.options.seed}|landmarks`) % SITES.length;
  return SITES[(first+game.scene)%SITES.length];
}

export function landmark(game: GameState) {
  if (!hasLandmarks(game) || currentRoom(game)) return;
  return game.tiles.find((t): t is typeof t & Site => !!t.landmark);
}
export const siteSpent = (game: GameState) => !!game.usedSites?.includes(game.scene);

/** The preview and the activation use exactly the same area and eligibility rules. */
export function siteTargets(game: GameState, site: Site) {
  return localActors(game).filter(a=>{
    if (a.defeated || a.hp<=0) return false;
    if (site.landmark==='briars') return a.enemy && !a.keeper && !a.rooted && distance(site,a)<=4;
    return !a.enemy && distance(site,a)<=3 && (site.landmark==='well' ? a.hp<a.maxHp : !a.inspired);
  });
}

export function activateSite(game: GameState, hero: Actor, choice: Landmark) {
  const site=landmark(game);
  if (!site || site.landmark!==choice || siteSpent(game) || hero.bot || hero.enemy || !localActors(game).includes(hero))
    throw new Error('This landmark is unavailable.');
  if (distance(hero,site)>1) throw new Error('Move beside the landmark first.');
  const targets=siteTargets(game,site);
  if (!targets.length) throw new Error('No one can benefit from this landmark yet.');
  (game.usedSites ??= []).push(game.scene);
  const changes=targets.map(a=>{
    if (choice==='well') {
      const amount=Math.min(4,a.maxHp-a.hp);
      a.hp+=amount;
      return `${a.name} +${amount} HP`;
    }
    if (choice==='prism') a.inspired=true;
    else a.rooted=true;
    return `${a.name} ${choice==='prism'?'inspired':'rooted'}`;
  });
  return `${hero.name} activates the ${LANDMARK[choice].name}. ${changes.join(', ')}.`;
}
