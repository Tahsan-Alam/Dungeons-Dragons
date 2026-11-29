'use client';
import {createContext,useContext} from 'react';
import type {ButtonHTMLAttributes,CSSProperties,ReactNode} from 'react';
import {Icon} from './Art';
import {portraitCrop} from '../../game/presets';
import type {FaceCentre} from '../../game/presets';
import './realm-kit.css';

/* Shared controls for the redesigned screens. Screens wrap their root in `className="realm"`. */

/** Full-window screens have no app header; they reach the guide and settings through this. */
export const RealmToolsContext=createContext<{onHelp:()=>void;onSettings:()=>void}|null>(null);
/** The Adventurer's guide and Table settings as two quiet icons, framed like the step tracker beside them. */
export function RealmTools(){
 const tools=useContext(RealmToolsContext);
 if(!tools)return null;
 return <div className="realm-tools" role="group" aria-label="Guide and settings">
  <button type="button" className="realm-tool" aria-label="Adventurer’s guide" data-tooltip="Adventurer’s guide" onClick={tools.onHelp}><Icon name="book" size={18}/></button>
  <button type="button" className="realm-tool" aria-label="Table settings" data-tooltip="Table settings" onClick={tools.onSettings}><Icon name="gear" size={18}/></button>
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

export const QUEST_STEPS=['Personality','World','Hero','Set Out'] as const;
/** Personality → World → Hero → Set Out, always at the top right of quest setup. */
export function QuestSteps({current,className=''}:{current:number;className?:string}){
 return <ol className={`realm-steps ${className}`} aria-label="Quest steps">
  {QUEST_STEPS.map((step,i)=><li key={step} className={i<current?'done':i===current?'current':''} aria-current={i===current?'step':undefined}>
   {i<current?<span className="realm-step-done" aria-hidden="true"><Check size={9}/></span>:<span className="realm-step-mark" aria-hidden="true"/>}
   {step}{i<current?<span className="sr-only"> (done)</span>:null}
  </li>)}
 </ol>;
}

/** A head-to-chest crop of full-body art, centred on the face so every portrait lines up. */
export function Portrait({art,face,ratio,width,height,scale,eye,alt='',className=''}:{art:string;face:FaceCentre;ratio:number;width:number;height:number;scale?:number;eye?:number;alt?:string;className?:string}){
 const crop=portraitCrop(face,{w:width,h:height},ratio,scale,eye);
 return <span className={`realm-portrait ${className}`} style={{width,height}} role={alt?'img':undefined} aria-label={alt||undefined} aria-hidden={alt?undefined:true}>
  <img src={art} alt="" draggable={false} style={{left:crop.left,top:crop.top,width:crop.width,height:crop.height}}/>
 </span>;
}
