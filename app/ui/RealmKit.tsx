'use client';
import {createContext,useContext,useState} from 'react';
import type {ButtonHTMLAttributes,CSSProperties,ReactNode} from 'react';
import {ChevronRight,ListChecks} from 'lucide-react';
import Modal from './Modal';
import {Icon} from './Art';
import {portraitCrop} from '../../game/presets';
import type {FaceCentre} from '../../game/presets';
import './realm-kit.css';

/* Shared controls for the redesigned screens. Screens wrap their root in `className="realm"`. */

/** Full-window screens have no app header; they reach the guide and settings through this. */
export const RealmToolsContext=createContext<{onHelp:()=>void;onSettings:()=>void}|null>(null);
/** The Adventurer's guide and Game settings as two quiet icons, framed like the step tracker beside them. */
export function RealmTools(){
 const tools=useContext(RealmToolsContext);
 if(!tools)return null;
 return <div className="realm-tools" role="group" aria-label="Guide and settings">
  <button type="button" className="realm-tool" aria-label="Adventurer’s guide" data-tooltip="Adventurer’s guide" onClick={tools.onHelp}><Icon name="book" size={18}/></button>
  <button type="button" className="realm-tool" aria-label="Game settings" data-tooltip="Game settings" onClick={tools.onSettings}><Icon name="gear" size={20}/></button>
 </div>;
}

type ButtonProps=ButtonHTMLAttributes<HTMLButtonElement>&{variant?:'primary'|'secondary';small?:boolean;minWidth?:number;children:ReactNode};
/** Clipped-corner action. Primary is the steel-blue main action of a group; secondary is a dark face in a slate edge. */
export function RealmButton({variant='secondary',small=false,minWidth,className='',children,type='button',style,...rest}:ButtonProps){
 const label=<span className="realm-btn-label">{children}</span>;
 return <button type={type} className={`realm-btn realm-${variant}${small?' realm-small':''} ${className}`} style={{...style,...(minWidth?{'--realm-btn-min':minWidth+'px'}:{})} as CSSProperties} {...rest}>
  <span className="realm-btn-face">{variant==='secondary'?<span className="realm-btn-inner">{label}</span>:label}</span>
 </button>;
}

export function Check({size=10}:{size?:number}){
 return <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.5"/></svg>;
}
/** The small filled diamond that marks the chosen option. */
export const Diamond=()=><span className="realm-diamond" aria-hidden="true"/>;
export const CheckBadge=()=><span className="realm-check" aria-hidden="true"><Check/></span>;

export const QUEST_STEPS=['Game Master','World','Hero','Set Out'] as const;
export type QuestNavigation={choices?:string[];hints?:string[];camp?:string;current:number;done:boolean[];onGo:(step:number)=>void;busy?:boolean};
export function QuestSteps({current,done,onGo,busy,camp,choices,hints}:QuestNavigation){
 const [checklist,setChecklist]=useState(false);
 const count=done.filter(Boolean).length;
 const missing=QUEST_STEPS.slice(0,3).filter((_,index)=>!done[index]);
 function showStep(i:number){
  setChecklist(false);
  if(i!==current)onGo(i);
  // Wait for the destination to mount and finish its normal heading focus.
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   const target=document.querySelector<HTMLElement>('.qs [data-quest-action]:not(:disabled)');
   if(!target)return;
   target.scrollIntoView({block:'center'});
   target.focus({preventScroll:true});
   const clear=()=>target.classList.remove('quest-spotlight');
   target.addEventListener('blur',clear,{once:true});
   target.classList.add('quest-spotlight');
   setTimeout(clear,3500);
  }));
 }
 return <>
 <nav className="creator-nav" aria-label="Quest setup">
  {QUEST_STEPS.map((step,i)=>{
   const locked=i===3&&missing.length>0;
   const hint=i<3?choices?.[i]||hints?.[i]:locked?`${count}/3 ready · See steps`:camp?`Camp · ${camp}`:'Review quest';
   return <button key={step} type="button" disabled={busy} aria-current={i===current?'step':undefined} onClick={()=>locked?setChecklist(true):onGo(i)}
    aria-label={step} aria-haspopup={locked?'dialog':undefined} aria-describedby={hint?'quest-hint-'+i:undefined} title={locked?`Finish ${missing.join(', ')} to unlock Set Out`:hint}>
    {locked?<ListChecks size={17}/>:done[i]?<span className="creator-check" aria-label="Ready"><Check size={13}/></span>:<span className="quest-num" aria-hidden="true">{i+1}</span>}
    <span className="quest-step-text">{step}{hint?<small id={'quest-hint-'+i}>{hint}</small>:null}</span>
   </button>;
  })}
 </nav>
 {checklist?<Modal className="quest-checklist" title="Quest checklist" onClose={()=>setChecklist(false)}>{dismiss=><div className="quest-checklist-body">
  <p>{count} of 3 ready. Choose a step to find the next action.</p>
  {done.map((ready,i)=><button key={i} type="button" className="realm-choice quest-task" disabled={ready} onClick={()=>dismiss(()=>showStep(i))}>
   {ready?<Check size={17}/>:<span className="quest-num">{i+1}</span>}
   <span><strong>{QUEST_STEPS[i]}</strong><small>{ready?choices?.[i]:hints?.[i]}</small></span>
   {!ready?<ChevronRight size={18}/>:null}
  </button>)}
 </div>}</Modal>:null}
 </>;
}

/** A head-to-chest crop of full-body art, centred on the face so every portrait lines up. */
export function Portrait({art,face,ratio,width,height,scale,eye,alt='',className=''}:{art:string;face:FaceCentre;ratio:number;width:number;height:number;scale?:number;eye?:number;alt?:string;className?:string}){
 const crop=portraitCrop(face,{w:width,h:height},ratio,scale,eye);
 return <span className={`realm-portrait ${className}`} style={{width,height}} role={alt?'img':undefined} aria-label={alt||undefined} aria-hidden={alt?undefined:true}>
  <img src={art} alt="" draggable={false} style={{left:crop.left,top:crop.top,width:crop.width,height:crop.height}}/>
 </span>;
}
