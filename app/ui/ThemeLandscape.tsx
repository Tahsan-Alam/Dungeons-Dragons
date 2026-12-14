'use client';
import {useId} from 'react';
import type {WorldTheme} from '../../game/world-theme';
import {ThemeProp} from './ThemeArt';
import {useWorldSheet} from './world-art-view';
import {pieces,type SheetPiece} from './world-sheet.ts';
import {paintedVariation} from './painted-props.ts';

const propHeight={tree:76,wall:38,rock:27,chest:38};

/** A little illustration of the playable pieces while a painting is absent. */
export function ThemeLandscape({theme,sheetId,className,filter,color}:{theme:WorldTheme;sheetId?:string;className?:string;filter?:string;color?:string}){
 const id='sky-'+useId(),sheet=useWorldSheet(sheetId);
 const {accent,highlight,ground,water}=theme;
 function prop(kind:SheetPiece,x:number,y:number,size:number,variant=0){
  return <g transform={`translate(${x} ${y}) scale(${size})`} data-preview-prop={kind}>
   {sheet?<use href={`#${id}-${kind}`} {...paintedVariation(kind,variant)}/>:<ThemeProp theme={theme} kind={kind} variant={variant}/>}
  </g>;
 }
 return <svg className={className} data-world-theme={theme.motif} data-world-color={color} viewBox="0 0 560 210" preserveAspectRatio="xMidYMid slice"
  style={filter?{filter:`${filter} var(--scene-light,brightness(1))`}:undefined} aria-hidden="true">
  <defs>
   <linearGradient id={id} x2="0" y2="1"><stop stopColor={ground}/><stop offset=".66" stopColor={accent}/><stop offset="1" stopColor={highlight}/></linearGradient>
   {sheet?pieces.map(kind=><image key={kind} id={`${id}-${kind}`} href={sheet[kind]} x="-25" width="50"
    height={propHeight[kind]} y={-propHeight[kind]} preserveAspectRatio="xMidYMax meet"/>):null}
  </defs>
  <rect width="560" height="210" fill={`url(#${id})`}/>
  <circle cx="315" cy="82" r="52" fill={highlight} opacity=".18"/><circle cx="315" cy="82" r="40" fill={highlight}/>
  <g fill={highlight} opacity=".78">{Array.from({length:26},(_,i)=>
   <path key={i} transform={`translate(${i*163%560} ${i*89%88}) scale(${i%4*.22+.3})`} d="M0-6Q0 0 4 0Q0 0 0 6Q0 0-4 0Q0 0 0-6Z"/>)}</g>
  <path d="M0 107Q75 25 153 93T302 102T490 75L560 115V210H0Z" fill={ground} opacity=".42"/>
  <path d="M0 98Q80 72 209 124T405 108T560 113V210H0Z" fill={ground} opacity=".64"/>
  <g opacity=".76">{prop('tree',222,134,.9,3)}{prop('tree',382,124,.82,1)}{prop('tree',354,129,.62,2)}</g>
  <path d="M0 132Q90 90 234 131T560 104V210H0Z" fill={ground}/>
  <path d="M271 125Q407 145 299 173Q244 186 365 211H210Q155 177 268 160Q361 146 271 125Z" fill={water}/>
  <path d="M312 139h12m-56 28h39m-67 17h24m8 12h22" stroke={highlight} strokeLinecap="round" opacity=".54" strokeWidth="2"/>
  {prop('tree',75,154,1.6,2)}{prop('tree',148,157,1.98)}{prop('tree',465,145,1.8,1)}
  {prop('wall',374,155,1.18)}{prop('wall',433,155,1.18,1)}
  {prop('tree',519,186,1.84,3)}{prop('tree',5,203,1.9,1)}
  {prop('rock',105,172,1.3)}{prop('rock',191,153,1.08,1)}
  {prop('chest',403,177,1.22)}{prop('rock',474,198,1.6)}
  {prop('rock',40,209,1.8,1)}
 </svg>;
}
