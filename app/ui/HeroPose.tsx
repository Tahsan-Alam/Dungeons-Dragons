import type {CSSProperties,ReactNode} from 'react';
import type {Actor} from '../../game/types';
import type {HeroPreset} from '../../game/presets';
import type {Placement} from './actor-art';
import {heroStance,type Gesture} from './hero-poses';
import './hero-pose.css';

export type Pose={walking:boolean;gesture?:Gesture;speed:'fast'|'watch'|'skip';active:boolean};

/** The layers are groups in the same original SVG used in the journal and portraits.
 * Units and pivots here are in the drawing's own 376 × 488 viewBox. */
function Figure({preset,place}:{preset:HeroPreset;place:Placement}){
 const {art,id}=preset;
 return <svg x={place.x} y={place.y} width={place.width} height={place.height} viewBox="12 20 376 488"
  overflow="visible" fill="none" strokeLinecap="round" strokeLinejoin="round" preserveAspectRatio="none"
  style={{'--centre':id==='mira'?'124px':'202px'} as CSSProperties}>
  <use href={art+'#base'}/>
  <use href={art+'#cape'} className="pose-upper"/>
  <use href={art+'#leg1'} className="pose-leg"/>
  <use href={art+'#leg2'} className="pose-leg other"/>
  <g className="pose-upper">
   <use href={art+'#body'}/>
   <use href={art+'#left'} className="pose-arm"/>
   <use href={art+'#right'} className="pose-arm other"/>
   <use href={art+'#head'} className="pose-head"/>
  </g>
  {id==='ilsa'||id==='mira'?<use href={art+'#companion'}/>:null}
 </svg>;
}

export function HeroPose({actor,preset,place,pose,children}:{actor:Actor;preset?:HeroPreset;place:Placement;pose:Pose;children:ReactNode}){
 const stance=heroStance(actor,pose.walking,pose.gesture);
 return <g pointerEvents="none" aria-hidden="true" className="hero-pose" data-pose={stance} data-speed={pose.speed}
   data-class={actor.heroClass} data-active={pose.active||undefined} key={pose.gesture?.id}>
  {preset?<Figure preset={preset} place={place}/>:<g className="pose-painted">{children}</g>}
  {(stance==='power'||stance==='attack'||stance==='celebrate')?<g className="pose-flourish" fill="none" stroke="#ffe39a" strokeWidth="2" strokeLinecap="round">
   {stance==='celebrate'?<path d="M-22-60l-6-5m26-6v-8m23 18 7-6M12-69l3-6M-14-68l-3-6"/>:
    actor.heroClass==='bard'?<path d="M15-44v-14l11-3v13M15-44a4 3 0 1 1-4-3h4m11-1a4 3 0 1 1-4-3h4" fill="#ffd779"/>:
    actor.heroClass==='mage'?<path d="m21-68 3 10 9 3-9 3-3 10-3-10-9-3 9-3z" fill="#bbebff" stroke="#4592df"/>:
    actor.heroClass==='cleric'?<path d="M20-62v16m-8-8h16" stroke="#aeffce" strokeWidth="4"/>:
    actor.heroClass==='druid'?<path d="M11-45q2-15 18-16-2 17-18 16Z" fill="#7bc893"/>:
    actor.heroClass==='ranger'?<path d="M-24-52h-13m16 5h-21m17 5h-10"/>:
    <path d="M-25-39Q-9-70 28-55Q-6-60-25-39Z" fill="#fff2cc"/>}
  </g>:null}
 </g>;
}

/** Fixed silhouettes remain readable with motion off and on the tactical map. */
export function StatusMark({actor,protectedBy,top}:{actor:Actor;protectedBy:boolean;top:number}){
 if(actor.defeated||actor.hp<=0)return null;
 return <g aria-hidden="true" pointerEvents="none" stroke="#172337" strokeWidth="1.6" strokeLinejoin="round">
  {actor.rooted?<path d="M-18 6q9-2 12 3L1 2l6 7 11-7M-9 8l-3-7M9 8l5 3" fill="none" stroke="#a4d985" strokeWidth="3" strokeLinecap="round"/>:null}
  {actor.guarding||protectedBy?<path transform={`translate(19 ${top+14})`} d="M0-8 7-5v6Q6 6 0 9-6 6-7 1v-6Z" fill={actor.guarding?'#f4c26e':'#86d5ff'}/>:null}
  {actor.inspired?<path transform={`translate(19 ${top+(actor.guarding||protectedBy?32:14)})`} d="M0-9 3-3 9 0 3 3 0 9-3 3-9 0-3-3Z" fill="#fff4ac"/>:null}
 </g>;
}
