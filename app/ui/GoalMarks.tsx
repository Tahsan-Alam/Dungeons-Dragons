'use client';
import type {GameState} from '../../game/types';
import {encounterCleared} from '../../game/engine';

/* A middle chapter's goal on the ground, in board units (50 per tile), like the Keepers' and foes' marks: violet rifts
   (dim once sealed), the golden lantern stone with a pip for each round held, and the bound captive. Presentation only. */
const T=50;

export function GoalMarks({game}:{game:GameState}){
 const goal=game.goal;if(!goal||encounterCleared(game))return null;
 return <g className={`goal-marks ${goal.kind}`} aria-hidden="true">
  {goal.at.map((c,i)=>{const x=c.x*T+T/2,y=c.y*T+T/2,closed=goal.kind==='rifts'?!!goal.sealed?.[i]:goal.done||goal.failed;
   if(goal.kind==='rifts')return <g key={i} className={`goal-rift${closed?' sealed':''}`} transform={`translate(${x} ${y})`} opacity={closed?.35:1}>
    <ellipse rx="19" ry="19" fill="#4b2a63" fillOpacity=".55" stroke="#c99bf0" strokeWidth="2.5"/>
    {closed?<path d="M-10 0h20M0-10v20" stroke="#c99bf0" strokeWidth="3" strokeLinecap="round"/>:<path d="M0-11c7 0 11 5 11 11s-5 9-10 9-8-4-8-8 3-6 6-6 4 2 4 4" fill="none" stroke="#efd7ff" strokeWidth="2.5" strokeLinecap="round"/>}
   </g>;
   if(goal.kind==='hold')return <g key={i} className={`goal-stone${goal.done?' done':''}`} transform={`translate(${x} ${y})`}>
    <rect x="-20" y="-20" width="40" height="40" rx="8" fill="#5a4618" fillOpacity=".55" stroke="#f0cf86" strokeWidth="2.5" strokeDasharray={goal.done?undefined:'6 4'}/>
    {Array.from({length:goal.need},(_,p)=><circle key={p} cx={(p-(goal.need-1)/2)*11} cy="0" r="4" fill={p<goal.progress?'#f0cf86':'none'} stroke="#f0cf86" strokeWidth="1.8"/>)}
   </g>;
   return <g key={i} className={`goal-captive${closed?' closed':''}`} transform={`translate(${x} ${y})`} opacity={goal.failed?.3:1}>
    <circle r="19" fill="#173a4a" fillOpacity=".55" stroke={goal.done?'#9fd99a':'#8fd0ea'} strokeWidth="2.5" strokeDasharray={closed?undefined:'5 4'}/>
    <circle cy="-6" r="4.5" fill="#cfe9f4"/><path d="M-7 9c0-6 3-9 7-9s7 3 7 9" fill="#cfe9f4"/>
    {!closed?<path d="M-13 4h26" stroke="#8fd0ea" strokeWidth="2" strokeDasharray="3 2"/>:null}
   </g>;
  })}
 </g>;
}

/** A short line for the objective bar: how the goal stands. */
export function goalStatus(game:GameState):string|null{
 const goal=game.goal;if(!goal||!game.tactics||encounterCleared(game))return null;
 if(goal.kind==='rifts')return goal.done?'Rifts sealed':`Rifts sealed ${goal.progress} of ${goal.need}`;
 if(goal.kind==='hold')return goal.done?'The stone blazed':`Stone held ${goal.progress} of ${goal.need}`;
 if(goal.done)return 'Captive freed';
 if(goal.failed)return 'Captive lost';
 const left=goal.need-goal.progress;return `Captive: ${left} ${left===1?'round':'rounds'} left`;
}
