'use client';
import {useEffect,useRef,useState} from 'react';
import {HERO_ART_RATIO} from '../../game/presets';
import type {Presentation} from '../../game/hero-look';
import type {HeroClass} from '../../game/types';
import {MAX_PAINTINGS} from '../../game/own-paintings';
import {Portrait} from './RealmKit';
import {useAIAvailability} from './ai-preferences';
import {borrowedName} from '../../game/paint-words';
import {requestPainting} from './request-painting';
import {paintedFailed,usePaintedFigure} from './painted-portrait';

export function useImageAccess(enabled=true){
 const access=useAIAvailability(enabled);
 return access?.imagesAvailable?access:null;
}

function Option({id,checked,onPick,label}:{id:string;checked:boolean;onPick:()=>void;label:string}){
 const figure=usePaintedFigure(id),failed=paintedFailed(id);
 if(failed)return <span className="realm-choice qs-paint-option qs-paint-unusable" title="The figure can’t be cut out cleanly: a background or frame behind it, or part of it outside the picture."><span className="qs-paint-loading" aria-hidden="true"/><span>Can’t use</span></span>;
 return <button type="button" role="radio" aria-checked={checked} aria-label={label} className="realm-choice qs-paint-option" onClick={onPick} disabled={!figure}>
  {figure?<Portrait art={figure.art} face={figure.face} ratio={HERO_ART_RATIO} width={64} height={78} scale={1.7}/>:<span className="qs-paint-loading" aria-hidden="true"/>}
  <span>{label}</span></button>;
}

/** Paint mode: the player describes their hero in their own words and the image model paints one
    picture per try. Every painting stays in the list (newest first) to choose from; the chosen one is theirs.
    The hero's class is sent with the description so the gear fits. */
export default function PaintPanel({description,presentation,heroClass,paintings,portrait,onPainted,onChoose,available,perDay}:{description:string;presentation?:Presentation;heroClass:HeroClass;
 paintings:string[];portrait?:string;onPainted:(id:string)=>void;onChoose:(id:string)=>void;available:boolean;perDay?:number|null}){
 const active=useRef<AbortController|null>(null);
 const accept=useRef(onPainted);
 useEffect(()=>{accept.current=onPainted;},[onPainted]);
 useEffect(()=>()=>active.current?.abort(),[]);
 const [pending,setPending]=useState(false),[error,setError]=useState('');
 const borrowed=borrowedName(description),words=description.trim();
 async function paint(){
  if(pending||words.length<3||borrowed||!available)return;setPending(true);setError('');
  const controller=new AbortController();
  active.current=controller;
  try{
   const id=await requestPainting({kind:'hero',heroClass,presentation},words,controller.signal);
   if(!controller.signal.aborted)accept.current(id);
  }catch(e){setError(e instanceof Error?e.message:'The painter could not finish.');}
  finally{active.current=null;setPending(false);}
 }
 return <div className="qs-paint">
  <div className="qs-paint-row">
   <button type="button" data-quest-action={!portrait?'':undefined} className="qs-own-chip qs-paint-go" onClick={()=>void paint()} disabled={!available||pending||words.length<3||!!borrowed}>{pending?'Painting…':paintings.length?'Generate again':'Generate portrait'}</button>
   <span className="qs-paint-hint">{available?perDay?`One picture per try · up to ${perDay} character paintings a day`:'Each portrait uses your daily allowance.':'Turn on reuse to use the built-in art.'}</span>
  </div>
  {borrowed?<p className="qs-own-taken" role="status">“{borrowed}” belongs to another story. Describe how they look instead.</p>:null}
  {error?<p className="qs-own-taken" role="status">{error}</p>:null}
  {paintings.length?<div className="qs-paint-options" role="radiogroup" aria-label="Choose their picture">
   {paintings.slice(0,MAX_PAINTINGS).map((id,i)=><Option key={id} id={id} checked={portrait===id} onPick={()=>onChoose(id)} label={`Painting ${paintings.length-i}`}/>)}
  </div>:null}
 </div>;
}

export function ReuseArt({reuse,onChange,disabled,hint}:{reuse:boolean;onChange:(reuse:boolean)=>void;disabled?:boolean;hint:string}){
 return <label className="hero-reuse">
  <input type="checkbox" role="switch" aria-label="Reuse character art" checked={reuse} disabled={disabled} onChange={e=>onChange(e.target.checked)}/>
  <span><strong>Reuse character art</strong><small>{hint}</small></span>
 </label>;
}
