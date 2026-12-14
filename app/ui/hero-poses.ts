import type {Actor,GameState} from '../../game/types.ts';
import {isBoardDiscontinuity} from './board-motion.ts';

export type Gesture={actorId:string;id:number;kind:'attack'|'power'|'celebrate'};

/** Read only committed rolls and changes in resources. One gesture per hero in a fast round.
 * Never guess a move from text, or replay an old action on a camera/board change. */
export function heroGestures(before:GameState,after:GameState):Gesture[]{
 if(after.eventSequence<=before.eventSequence||isBoardDiscontinuity(before,after))return [];
 const gestures:Gesture[]=[];
 for(const hero of after.actors){
  if(hero.enemy||hero.hp<=0||hero.defeated)continue;
  const old=before.actors.find(a=>a.id===hero.id);
  if(!old)continue;
  const roll=after.events.findLast(e=>e.id>before.eventSequence&&e.actorId===hero.id&&e.attack);
  const power=hero.abilityUses<old.abilityUses||hero.techniqueUsed&&!old.techniqueUsed;
  const won=after.status==='victory'&&before.status!=='victory';
  if(won||roll||power)gestures.push({actorId:hero.id,id:after.eventSequence,kind:won?'celebrate':power?'power':'attack'});
 }
 return gestures;
}

export function heroStance(hero:Actor,walking:boolean,gesture?:Gesture){
 if(hero.hp<=0||hero.defeated)return 'down';
 if(walking)return 'step';
 if(gesture?.kind==='celebrate')return 'celebrate';
 if(hero.guarding)return 'guard';
 return gesture?.kind??'idle';
}
