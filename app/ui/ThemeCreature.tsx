'use client';
import {createContext,useId,type ReactNode} from 'react';
import type {WorldTheme} from '../../game/world-theme';
import type {Actor} from '../../game/types';
import {hash} from '../../game/seed';

export const CreaturePalette=createContext<WorldTheme|undefined>(undefined);
const candies=['#ff6287','#68e4bd','#ffc454','#b498fa'];

export function jellyBody(theme:WorldTheme|undefined,key:string|undefined){
 if(theme?.motif!=='candy'||!key)return;
 if(key==='sealwax-ooze')return 'drop';
 if(['bramble-imp','moss-goblin','vault-imp','tide-imp'].includes(key))return 'imp';
}

/** Keep the enemy's recognizable outline, pose and lighting when it has no custom painting. */
export function CreatureColors({theme,actor,children}:{theme:WorldTheme;actor:Actor;children:ReactNode}){
 const id='foe-'+useId();
 const middle=theme.motif==='candy'?candies[hash(actor.id)%candies.length]:theme.accent;
 const colors=['#120e1c',theme.ground,middle,theme.highlight,'#fff9ef'];
 const channel=(i:number)=>colors.map(c=>(parseInt(c.slice(i,i+2),16)/255).toFixed(3)).join(' ');
 return <g data-foe-theme={theme.motif}>
  <defs><filter id={id} colorInterpolationFilters="sRGB">
   <feColorMatrix type="saturate" values="0"/>
   <feComponentTransfer>
    <feFuncR type="table" tableValues={channel(1)}/>
    <feFuncG type="table" tableValues={channel(3)}/>
    <feFuncB type="table" tableValues={channel(5)}/>
   </feComponentTransfer>
  </filter></defs>
  <g filter={`url(#${id})`}>{children}</g>
 </g>;
}

/** The same little sugar guardian fills the initiative portrait, token and standing figure. */
export function JellyFoe({actor,body}:{actor:Actor;body:'drop'|'imp'}){
 const drop=body==='drop',color=candies[hash(actor.id)%candies.length];
 const id='jelly-'+useId();
 return <g data-foe-theme="candy" strokeLinejoin="round" strokeLinecap="round">
  <defs><linearGradient id={id} x1="0" y1="0" x2=".15" y2="1">
   <stop stopColor="#ffede7"/><stop offset=".32" stopColor={color}/>
   <stop offset="1" stopColor={color}/></linearGradient></defs>
  <g fill={`url(#${id})`} stroke="#3b183b" strokeWidth="1.8">
   {!drop?<><path d="M10-9Q21-8 23-27Q32-15 25-8Q22-4 11-3Z"/>
    <path d="M-15-11Q-22-10-22-5Q-22 0-16 0H-6L-4-11M4-9L3 0H15Q21 0 20-5L15-13"/>
    <path d="M-16-33Q-21-43-15-51L-5-40M5-40L20-50Q21-42 14-31"/></>:null}
   <path d={drop?'M-23-9Q-18-42-4-44Q9-47 16-29L24-8Q25 2 12-1H-14Q-26 0-23-9Z':'M-16-17Q-23-26-15-36Q-10-43 3-42Q24-39 17-22Q23-5 8-5H-10Q-22-6-16-17Z'}/>
  </g>
  <path d={drop?'M-22-11Q-12-2 7-9Q18-11 17-22L23-7Q23-1 12-2H-14Q-23-1-22-11':'M-16-15Q-16-8-4-10Q14-12 15-33Q17-29 15-20Q20-7 8-6H-9Q-18-7-16-15'} fill="#75234e" opacity=".32"/>
  <path d="M-12-32q4-7 13-5" fill="none" stroke="#fff" strokeWidth="3.2" opacity=".85"/>
  <circle cx="8" cy="-34" r="1.6" fill="#fff" opacity=".8"/>
  <g fill="#371635" stroke="#371635" strokeWidth="2">
   <path d="m-16-27 7 3m5 0 9-4"/>
   <ellipse cx="-12" cy="-23" rx="2" ry="3.2"/><ellipse cx="2" cy="-23" rx="2.5" ry="3.4"/>
   <path d="M-12-16q7 5 14-1Z"/>
  </g>
  <path d="m-10-16 4 1-3 4Zm6 1 5-2-1 5Z" fill="#fff7dc"/>
  <circle cx="-12.6" cy="-24" r="1" fill="white"/><circle cx="1" cy="-24" r="1" fill="white"/>
  <path d="m10-19 3-2m-4 8 3 1" fill="none" stroke="#fff2c2" strokeWidth="2"/>
 </g>;
}
