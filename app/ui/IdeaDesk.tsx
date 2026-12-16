'use client';
import {PLAYER_PROMPT_LIMIT} from '../../game/player-prompt.ts';
import {useEffect,useRef,useState} from 'react';
import type {RoomView,Session,TrialAction} from '../../game/types';
import type {TrialPlan} from '../../game/trials';
import {interpretIdea} from './ask-game-master';

export default function IdeaDesk({plans,room,session,onTrial,onBack,onClose}:{
 plans:TrialPlan[];room:RoomView|null;session:Session|null;onTrial?:(action:TrialAction)=>Promise<boolean>;
 onBack:()=>void;onClose:()=>void;
}){
 const [text,setText]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [selected,select]=useState<TrialAction|undefined>(()=>plans.find(p=>p.prompt)?.action);
 const request=useRef<AbortController|null>(null),preview=useRef<HTMLDivElement>(null);
 const plan=plans.find(p=>p.action.skill===selected?.skill&&p.action.subjectId===selected.subjectId);
 const targets=plans.filter(p=>p.action.skill===selected?.skill);
 const approaches=plans.filter((p,i)=>plans.findIndex(option=>option.action.skill===p.action.skill)===i);
 useEffect(()=>()=>request.current?.abort(),[]);
 function show(option?:TrialPlan){
  select(option?.action);
  setMessage(option?'':'I can’t resolve that here. Pick an available approach or try another idea.');
  preview.current?.focus();
 }
 async function propose(){
  if(!text.trim()||busy)return;
  const controller=new AbortController();
  request.current=controller;setBusy(true);
  try{
   const suggestion=await interpretIdea(text.trim(),plans,session,room,controller.signal);
   if(!controller.signal.aborted)show(suggestion);
  }finally{if(!controller.signal.aborted)setBusy(false)}
 }
 async function roll(){
  if(!plan||busy||!onTrial)return;
  setBusy(true);
  try{
   if(await onTrial(plan.action))onClose();
   else setMessage('The turn may have changed. Check the board before trying again.');
  }finally{setBusy(false)}
 }
 return <div className="gm-ask-grid gm-trial">
  <div className="gm-ask-reply">
   <div className="gm-ask-head"><span className="gm-speaker">Try an idea</span><button type="button" disabled={busy} className="gm-link" onClick={onBack}>Back to questions</button></div>
   <form className="gm-custom" onSubmit={e=>{e.preventDefault();void propose()}}>
    <label htmlFor="gm-intent">What would you like to try?</label>
    <input id="gm-intent" maxLength={PLAYER_PROMPT_LIMIT} value={text} disabled={busy} onChange={e=>{setText(e.target.value);select(undefined);setMessage('')}}
     placeholder={plans.some(p=>p.action.skill==='search')?'I search the area for supplies…':approaches[0].label+'…'}/>
    <div className="gm-actions left"><button type="submit" className="gm-secondary small" disabled={!text.trim()||busy}>Preview idea</button></div>
   </form>
   <div className="gm-trial-picks" role="group" aria-label="Available approaches">{approaches.map(p=>
    <button key={p.action.skill} type="button" disabled={busy} className="gm-secondary small" aria-pressed={p.action.skill===selected?.skill}
     onClick={()=>{setText('');show(p)}}>{p.label}</button>)}</div>
  </div>
  <div className="gm-ask-choices" ref={preview} tabIndex={-1} aria-live="polite">
   {message?<p role="status">{message}</p>:null}
   {plan?<>
    {plan.prompt?<p className="gm-line">{plan.prompt}</p>:null}
    {targets.length>1?<label>Target <select disabled={busy} value={plan.action.subjectId} onChange={e=>show(targets.find(p=>p.action.subjectId===e.target.value))}>
     {targets.map(p=><option key={p.action.subjectId} value={p.action.subjectId}>{p.target}</option>)}</select></label>:null}
    <div className="gm-trial-odds"><strong>{plan.check} · {plan.chance}%</strong> d20 + {plan.bonus} vs DC {plan.dc}</div>
    {plan.favor?<small className="gm-note">{plan.favor}</small>:null}
    <p><b>Pass</b> {plan.success}</p><p><b>Miss</b> {plan.failure}</p>
    <small className="gm-note">Costs your action. The party gets one attempt at this approach per chapter, even on a miss.</small>
    <button className="gm-primary small" type="button" disabled={busy||!onTrial} onClick={()=>void roll()}>Roll {plan.check}</button>
   </>:!message?<><p className="gm-line">“Tell me your plan, or pick an approach. I’ll tell you what’s at stake before you roll.”</p>
    <small className="gm-note">Previewing is free. Approaches depend on nearby allies, foes and supplies.</small></>:null}
  </div>
 </div>;
}
