import type {PassageKind} from '../../game/structure-recipe';
import {ART_PALETTE as P} from './artPalette';

export default function PassageArt({kind, depth, available}:{kind:PassageKind;depth:boolean;available:boolean}){
 const edge=available?P.marker:P.stoneLight;
 return <>
  <ellipse rx="22" ry={depth?9:20} fill={P.ink} opacity=".55"/>
  {kind==='trapdoor'?<g transform={depth?'scale(1 .55)':undefined}>
   <path d="M-17-17 16-18 18 15-16 18Z" fill={P.bark} stroke={edge} strokeWidth="2"/>
   <path d="M-9-16v31m10-31v31m9-31v31M-15-8h30m-30 16h30" stroke={P.barkLight} opacity=".65"/>
   <path d="M-5-1h10v5H-5Z" fill={P.stoneDeep} stroke={edge}/>
  </g>:kind==='cave'?<g transform={depth?'translate(0 -4)':undefined}>
   <path d="M-22 12-18-8-8-19 6-23 18-12 22 12Z" fill={P.stoneDark} stroke={edge} strokeWidth="2"/>
   <path d="M-13 12-11-4-4-10 5-12 12-5 14 12Z" fill={P.ink}/>
   <path d="m-17-7 9-2m5-9 9 3 6 7" fill="none" stroke={P.stoneLight} opacity=".6"/>
  </g>:<g transform={depth?'translate(0 -9)':undefined}>
   <path d="M-17 16v-26q0-12 17-13 17 1 17 13v26Z" fill={P.stoneDark} stroke={edge} strokeWidth="2"/>
   <path d="M-12 13V-9q1-8 12-9 11 1 12 9v22Z" fill={kind==='secret'?P.stone:P.bark}/>
   <path d={kind==='secret'?'M-11-6h22m-22 9h22M-3-16v10m6 1v8m-7 0v9':'M-6-13v25m7-28v28m7-25v25'} stroke={kind==='secret'?P.stoneDeep:P.barkLight}/>
   <circle cx={7} cy={1} r={2} fill={edge}/>
  </g>}
 </>;
}
