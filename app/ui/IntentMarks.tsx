'use client';
import type {Actor,GameState} from '../../game/types';

/* What each foe will do on its next turn (tactics edition), painted on the ground in board units (50 per tile) like
   the Keepers' marks: a faint line from the foe to the hero it means to strike (or the ally it means to mend) and a
   ring under that hero. The selected foe's line is drawn strongly. Presentation only: the engine stores the intents. */
const T=50,c=(a:Pick<Actor,'x'|'y'>)=>({x:a.x*T+T/2,y:a.y*T+T/2});

export function IntentMarks({game,selectedId}:{game:GameState;selectedId?:string}){
 if(!game.tactics)return null;
 const live=(a:Actor|undefined)=>!!a&&a.hp>0&&!a.defeated;
 const marks=game.actors.filter(a=>a.enemy&&live(a)&&a.intent?.targetId).flatMap(foe=>{
  const target=game.actors.find(a=>a.id===foe.intent!.targetId);return live(target)?[{foe,target:target!,kind:foe.intent!.kind}]:[];
 });
 if(!marks.length)return null;
 const rings=new Map<string,Actor>();for(const m of marks)if(m.kind==='strike')rings.set(m.target.id,m.target);
 return <g className="intent-marks" aria-hidden="true">
  {marks.map(({foe,target,kind})=>{const a=c(foe),b=c(target),chosen=foe.id===selectedId;return <line key={foe.id} className={`intent-line ${kind}${chosen?' chosen':''}`}
   x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={kind==='mend'?'#9fd99a':'#f3946a'} strokeWidth={chosen?3.5:2} strokeOpacity={chosen?.95:.45} strokeDasharray="6 7" strokeLinecap="round"/>})}
  {[...rings.values()].map(t=>{const p=c(t);return <circle key={`ring-${t.id}`} className="intent-ring" cx={p.x} cy={p.y} r="21" fill="none" stroke="#f3946a" strokeWidth="2.5" strokeDasharray="4 4" strokeOpacity=".85"/>})}
 </g>;
}

/** How many foes have marked each hero to strike next. */
export function markedBy(game:GameState):Map<string,number>{
 const counts=new Map<string,number>();
 if(!game.tactics)return counts;
 for(const foe of game.actors)if(foe.enemy&&foe.hp>0&&!foe.defeated&&foe.intent?.kind==='strike'&&foe.intent.targetId)counts.set(foe.intent.targetId,(counts.get(foe.intent.targetId)??0)+1);
 return counts;
}

/** Plain words for a foe's next move, for its card. */
export function intentWords(game:GameState,foe:Actor):string|null{
 const intent=foe.intent;if(!game.tactics||!intent)return null;
 if(intent.kind==='call')return 'Calls a helper';
 const target=game.actors.find(a=>a.id===intent.targetId);if(!target)return null;
 return intent.kind==='mend'?`Mends ${target.id===foe.id?'itself':target.name}`:`Strikes ${target.name}`;
}
