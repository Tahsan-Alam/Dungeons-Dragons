import {distance} from './board-map.ts';
import {difficultyOf,teamTactics} from './tactics.ts';
import {localActors,locationOf} from './travel.ts';
import {boardKey} from './structure-board.ts';
import type {Actor, Cell, GameState} from './types.ts';

export const FOLLOW_UP = 3;
export const COVER = 2;

/** A strong unassisted class power normally tops out at 16. Critical hits
 * and earned equipment can still beat the floor, without a damage cap. */
export function enemyHealth(game:GameState, base:number, helper=false) {
  if(!teamTactics(game))return base;
  const level = difficultyOf(game);
  const growth = level==='story' ? 0 : Math.min(game.scene,3);
  return Math.max(base,helper?17:17+growth+(level==='heroic'?2:0));
}

const standingHero=(game:GameState,a:Actor)=>!a.enemy&&!a.defeated&&a.hp>0&&(!game.travel||locationOf(a)===boardKey(game));

/** Only a different hero on the same board can use an opening. */
export function openingFrom(game:GameState,hero:Actor,foe:Actor) {
  if(!teamTactics(game)||!foe.openedBy||!foe.enemy||foe.hp<=0||foe.defeated||
     hero.id===foe.openedBy||!standingHero(game,hero))return;
  return game.actors.find(a=>a.id===foe.openedBy&&standingHero(game,a));
}

/** One setup and one follow-up. A follow-up cannot feed another follow-up. */
export function offerOpening(game:GameState,hero:Actor,foe:Actor) {
  if(!teamTactics(game)||!standingHero(game,hero)||!foe.enemy||foe.hp<=0)return;
  if(game.actors.some(a=>a.id!==hero.id&&standingHero(game,a)))foe.openedBy=hero.id;
}

/** Guard projects one non-stacking AC bonus. Test the proposed square too,
 * so the move preview and an actual attack use the same formation. */
export function coverFrom(game:GameState,hero:Actor,at:Cell=hero) {
  return alliesBeside(game,hero,at).find(a=>a.guarding);
}

export function alliesBeside(game:GameState,hero:Actor,at:Cell=hero) {
  if(!teamTactics(game)||!standingHero(game,hero))return [];
  return localActors(game).filter(a=>a.id!==hero.id&&standingHero(game,a)&&distance(a,at)===1);
}
