'use client';
import {useAIPreference,type AIAccess} from './ai-preferences';
import {Icon} from './Art';
import {RealmButton} from './RealmKit';
import type {useCreation} from './useCreation';

export type GeneratorProps={scope:string;access:AIAccess|null|undefined};
export function CreatorActions({creation,onGenerate,access,disabled,label,onPaint,onCancel}:{
 creation:ReturnType<typeof useCreation>;onGenerate:(ai:boolean)=>void;access:GeneratorProps['access'];disabled?:boolean;label:string;onPaint?:()=>void;onCancel?:()=>void;
}){
 const [enabled]=useAIPreference();
 const canPaint=onPaint&&access?.imagesAvailable;
 const available=enabled&&!!access?.unlocked&&!!access.configured?.adventures;
 const pending=onCancel||creation.pending;
 return <div className="creator-actions">
  <div>
   <RealmButton variant="primary" disabled={disabled||creation.pending||enabled&&access===undefined} onClick={()=>onGenerate(available)}>
    <Icon name={available?'spark':'dice'} size={18}/>{label}
   </RealmButton>
   {pending?<button className="qs-link" onClick={onCancel??creation.cancel}>Cancel</button>
    :canPaint?<button className="qs-link" disabled={disabled} onClick={onPaint}>Paint portrait</button>:null}
  </div>
  {onPaint?<p className="qs-note">Generate picks a built-in illustration.{canPaint?<> Painting sends your description to fal and uses one of {access.imagesPerDay} daily portraits.</>:null}</p>:null}
  {creation.pending?<p role="status">Creating…</p>:creation.error?<p role="alert">{creation.error}</p>
   :enabled&&!available&&access!==undefined?<p className="qs-note">Using the built-in generator until the storyteller reconnects.</p>:null}
 </div>;
}
