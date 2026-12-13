import {distance} from '../../game/board-map.ts';
import type {Actor, Cell, GameState, Rune} from '../../game/types.ts';
import {chapterRune, emberBonus, inRuneRange, RUNE_NAME, RUNES, runeOffer, runeUnavailable, waystone, waystoneRoute} from '../../game/waystones.ts';
import {SCENE_DEPTH} from './board-projection';
import './waystone.css';

function Sigil({rune}:{rune?:Rune}) {
 return <svg aria-hidden="true" width="28" height="28" viewBox="-20 -20 40 40" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
  {rune==='ember'?<path d="M-2 16C-18 10-10-3-4-7L-4 0Q3-6-1-17Q18 0 8 12L3 16Q7 9 1 4Q-5 9-2 16Z"/>:
   rune==='bloom'?<path d="M-14 16L6-5M-9 10Q-18-7 0-10Q11-12 14-16Q16 14-9 10ZM-3 5V-3M2 0H9"/>:
   rune==='gale'?<path d="M-14-4H4C15-4 9-17 3-12L1-10M-8 2H12Q18 1 15-5M-14 8H2C10 8 6 18 0 14"/>:
   <><path fill="#254556" d="M0-18L12 0 0 18-12 0Z"/><path fill="#e6b362" stroke="#ffe6a0" d="M0-10L4 0 0 10-4 0Z"/><path d="M-17 0H-8M8 0H17"/></>}
 </svg>;
}

export function WaystoneMark({game,focusId,scene}:{game:GameState;focusId?:string;scene:boolean}) {
 const stone=waystone(game);
 if(!stone)return null;
 const hero=game.actors.find(a=>a.id===focusId);
 const used=hero&&chapterRune(game,hero);
 const upright=scene&&!game.actors.some(a=>!a.defeated&&a.x===stone.x&&a.y===stone.y);
 return <g role="img" aria-label="Waystone" transform={`translate(${stone.x*50+25} ${stone.y*50+25})`} pointerEvents="none" opacity={used ? .58 : 1} color="#ffdf92">
  <circle r="21" stroke="#172433" strokeWidth="4" fill="#132638"/>
  <circle r="20" stroke="currentColor" fill="none" strokeWidth="2" strokeDasharray="28 3.416"/>
  {!used&&<circle className="ws-glow" r="23" stroke="#ffcf66" strokeWidth="3" fill="none"/>}
  {upright?<g transform={`scale(1 ${1/SCENE_DEPTH})`}>
   <path d="M-14 2L-10-23 0-31 10-23 14 2 0 7Z" stroke="#182733" strokeWidth="2" fill="#3c5565"/>
   <path d="M-10-23L0-31 10-23 0-19Z" fill="#91aeba"/>
   <path d="M0-19L10-23 14 2 0 7Z" fill="#1d3646"/>
   <path d="M-12 0L0 4 12 0" stroke="#ffc566" fill="none" strokeWidth="2"/>
   <g transform="translate(-12 -26) scale(.86)"><Sigil rune={used?.rune}/></g>
  </g>:<g transform="translate(-14 -14)"><Sigil rune={used?.rune}/></g>}
 </g>;
}

const ranks=['','I','II','III'];
export function RuneHistory({game,hero}:{game:GameState;hero:Actor}) {
 const bonus=emberBonus(game,hero);
 if(!hero.runes?.length)return null;
 return <div className="ws-history">
  {RUNES.map(rune=>{
   const learned=hero.runes?.findLast(item=>item.rune===rune);
   return learned?<span key={rune} data-rune={rune}><Sigil rune={rune}/>{RUNE_NAME[rune]} {ranks[learned.rank]}</span>:null;
  })}
  {bonus>0&&<p>Ember adds {bonus} damage to your next hit this chapter.</p>}
 </div>;
}

type Props={game:GameState;hero:Actor;stone:Cell;canAct:boolean;onChoose:(rune:Rune)=>void;onPreview:(step:Cell)=>void};
export function RuneChoices({game,hero,stone,canAct,onChoose,onPreview}:Props) {
 const near=inRuneRange(game,hero);
 const step=canAct&&!near?waystoneRoute(game,hero,stone):undefined;
 const hint=!canAct?'Choose on your turn.':near?'Choose a rune. Your action stays available.':
  !hero.movement?'Move beside the waystone on your next turn.':!step?'The path is blocked. Try again when it clears.':
  distance(step,stone)>1?'The waystone is more than one move away.':'Stand on or beside the waystone to choose.';
 return <div className="ws-body">
   <p className="ws-hint"><Sigil/>{hint}</p>
   {RUNES.map(rune=>{
    const {rank,amount}=runeOffer(hero,rune);
    const reason=runeUnavailable(game,hero,rune);
    const effect=rune==='ember'?`+${amount} damage on your next hit this chapter`:
     rune==='bloom'?`Restore up to ${amount} HP`:`+${amount} tiles of movement this turn`;
    return <button key={rune} type="button" className="ws-option" data-rune={rune} disabled={!canAct||!near||!!reason} onClick={()=>onChoose(rune)}>
     <Sigil rune={rune}/><span><b>{RUNE_NAME[rune]} {ranks[rank]}</b>{effect}{reason&&<small>{reason}</small>}</span>
    </button>;
   })}
   <p>Each hero gets one free rune per chapter. Pick the same rune again to strengthen it up to rank III.</p>
   {step&&<button type="button" className="button primary" onClick={()=>onPreview(step)}>Preview route</button>}
  </div>;
}
