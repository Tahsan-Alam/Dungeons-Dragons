import {currentRoom} from './structure-board.ts';
import {hasLandmarks} from './tactics.ts';
import {localActors} from './travel.ts';
import type {Actor, GameState, Relic} from './types.ts';

export const RELICS = ['brooch','mantle','boots'] as const;
export const GEAR = {
  brooch: {name:'Foxfire brooch', text:'Deal 2 extra damage when you hit a foe at full health.'},
  mantle: {name:'Moss mantle', text:'Recover up to 3 HP when you choose Guard during a fight.'},
  boots: {name:'Windstep boots', text:'Gain 2 more tiles of movement this turn after a successful attack roll.'},
};
export const isRelic = (value: unknown): value is Relic => RELICS.some(id=>id===value);

/** The defeated foe stays on its saved board. Late arrivals can claim their share too. */
export function canEquip(game: GameState, hero: Actor) {
  return hasLandmarks(game) && !currentRoom(game) && !hero.enemy && !hero.bot &&
    !hero.outfitted?.includes(game.scene) && localActors(game).some(a=>a.enemy && a.defeated);
}

export function equip(game: GameState, hero: Actor, relic: Relic) {
  if (!isRelic(relic) || !canEquip(game,hero) || !localActors(game).includes(hero)) throw new Error('No relic choice is available here.');
  if (hero.relic===relic) throw new Error('You already wear this relic.');
  const previous=hero.relic;
  hero.relic=relic;
  (hero.outfitted ??= []).push(game.scene);
  return previous ? `${hero.name} trades the ${GEAR[previous].name} for the ${GEAR[relic].name}.`
    : `${hero.name} equips the ${GEAR[relic].name}. ${GEAR[relic].text}`;
}

export const relicDamage = (actor: Actor, target: Actor) =>
  actor.relic==='brooch' && target.hp===target.maxHp ? 2 : 0;
