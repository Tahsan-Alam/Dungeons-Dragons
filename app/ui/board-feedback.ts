import type {GameState} from '../../game/types';
import {isBoardDiscontinuity} from './board-motion.ts';
import {chapterRune, RUNE_NAME} from '../../game/waystones.ts';
import {TEMPER} from '../../game/temper.ts';
import {siteSpent} from '../../game/landmarks.ts';

export interface BoardFeedback {
 key:string;
 actorId:string;
 x:number;
 y:number;
 kind:'damage'|'critical'|'miss'|'heal'|'effect';
 text:string;
}

/** Fast turns can resolve an entire round in one frame. Keep the newest result
 * in each cluster of neighboring squares, with HP changes ahead of labels. */
export function visibleFeedback<T extends BoardFeedback>(items:T[]):T[]{
 const kept:T[]=[];
 const priority=(item:T)=>item.kind==='effect'?0:item.kind==='miss'?1:2;
 for(const item of [...items].reverse().sort((a,b)=>priority(b)-priority(a))){
  if(kept.some(other=>other.actorId===item.actorId||
    (Math.abs(other.x-item.x)<=1&&Math.abs(other.y-item.y)<=1)))continue;
  kept.push(item);
 }
 return kept.reverse();
}

/** Presentation-only: derives floating results from two validated snapshots. */
export function collectBoardFeedback(before:GameState,after:GameState):BoardFeedback[] {
 if(before===after||after.eventSequence<=before.eventSequence||isBoardDiscontinuity(before,after))return [];
 const items:BoardFeedback[]=[],struck=new Map<string,number>();
 for(const event of after.events){
  if(event.id<=before.eventSequence||!event.attack)continue;
  const target=after.actors.find(a=>a.id===event.attack!.targetId);
  if(!target)continue;
  const {hit,critical,damage}=event.attack;
  if(hit)struck.set(target.id,(struck.get(target.id)??0)+damage);
  items.push({key:`event-${event.id}`,actorId:target.id,x:target.x,y:target.y,kind:!hit?'miss':critical?'critical':'damage',text:!hit?'Miss':critical?`−${damage}!`:`−${damage}`});
 }
 const activated=siteSpent(after)&&!siteSpent(before);
 for(const actor of after.actors){
  const earlier=before.actors.find(a=>a.id===actor.id);
  if(!earlier)continue;
  const effect=(text:string)=>items.push({key:`effect-${after.eventSequence}-${actor.id}-${text}`,actorId:actor.id,x:actor.x,y:actor.y,kind:'effect',text});
  if(actor.temper&&actor.reacted&&!earlier.reacted)effect(TEMPER[actor.temper].name);
  if(activated&&actor.inspired&&!earlier.inspired)effect('Inspired');
  if(activated&&actor.rooted&&!earlier.rooted)effect('Rooted');
  if(actor.relic==='boots'&&after.events.some(e=>e.id>before.eventSequence&&e.actorId===actor.id&&e.attack?.hit))effect('+2 tiles');
  const choice=chapterRune(after,actor);
  if(choice&&choice.rune!=='bloom'&&!chapterRune(before,earlier)){
   effect(RUNE_NAME[choice.rune]);
  }
  // Health gained beyond what the recorded strikes explain came from a potion, power or revival.
  const expected=Math.max(0,earlier.hp-(struck.get(actor.id)??0)),gained=actor.hp-expected;
  if(gained>0)items.push({key:`heal-${after.eventSequence}-${actor.id}`,actorId:actor.id,x:actor.x,y:actor.y,kind:'heal',text:`+${gained}`});
 }
 return items;
}
