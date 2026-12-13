import {distance} from './board-map.ts';
import {hash} from './seed.ts';
import {hasLandmarks} from './tactics.ts';
import {localActors} from './travel.ts';
import type {Actor,GameState,Temper} from './types.ts';

const TEMPERS: readonly Temper[] = ['bold','wary','loyal'];
export const TEMPER = {
  bold: {name:'Bold', text:'Gains advantage on its next attack.', quote:'Now it’s my turn!'},
  wary: {name:'Wary', text:'Guards until its next turn.', quote:'You won’t catch me twice.'},
  loyal: {name:'Loyal', text:'Restores up to 3 HP to its most wounded ally within 4 tiles, or to itself.', quote:'We stand together!'},
};

export function foeTemper(game: GameState,index: number) {
  if (!hasLandmarks(game)) return;
  const first=hash(`${game.options.seed}|temper|${game.scene}`) % TEMPERS.length;
  return TEMPERS[(first+index)%TEMPERS.length];
}

/** React once, after a nonfatal hit. Keep the announced intent and the dice stream intact. */
export function reactToWound(game: GameState, foe: Actor) {
  if (!hasLandmarks(game) || !foe.temper || !foe.enemy || foe.reacted || foe.hp<=0 || foe.hp*2>foe.maxHp) return;
  foe.reacted=true;
  const trait=TEMPER[foe.temper];
  const lead=`${foe.name} cries “${trait.quote}”`;
  if (foe.temper==='bold') {
    foe.inspired=true;
    return `${lead} Its next attack has advantage.`;
  }
  if (foe.temper==='wary') {
    foe.guarding=true;
    return `${lead} It guards until its next turn.`;
  }
  const ally=localActors(game).filter(a=>a.enemy && !a.defeated && a.hp>0 && a.hp<a.maxHp && a.id!==foe.id && distance(a,foe)<=4)
    .sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0] ?? foe;
  const amount=Math.min(3,ally.maxHp-ally.hp);
  ally.hp+=amount;
  return `${lead} ${ally.name} recovers ${amount} HP.`;
}
