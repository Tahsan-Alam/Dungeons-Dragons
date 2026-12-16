'use client';
import {useAIPreference,type AIAccess} from './ai-preferences';
import {Icon} from './Art';
import {RealmButton} from './RealmKit';
import type {useCreation} from './useCreation';

export type GeneratorProps={scope:string;access:AIAccess|null|undefined};
export function CreatorActions({creation,onGenerate,access,disabled,kind,onPaint,onCancel,retry=false,reuse=false}:{
 creation:ReturnType<typeof useCreation>;onGenerate:(ai:boolean)=>void;access:GeneratorProps['access'];disabled?:boolean;kind:'master'|'hero';onPaint?:()=>void;onCancel?:()=>void;retry?:boolean;reuse?:boolean;
}){
 const [enabled]=useAIPreference();
 const canPaint=access?.imagesAvailable&&!reuse;
 const available=enabled&&!!access?.unlocked&&!!access.configured?.adventures;
 const pending=!!onCancel||creation.pending;
 return <div className="creator-actions">
  <div>
   <RealmButton data-quest-action={kind==='master'?'':undefined} variant="primary" disabled={disabled||pending||enabled&&access===undefined} onClick={()=>onGenerate(available)}>
    <Icon name={available?'spark':'dice'} size={18}/>{kind==='master'?'Generate':'Generate hero'}
   </RealmButton>
   {pending?<button className="qs-link" onClick={onCancel??creation.cancel}>Cancel</button>
    :canPaint&&onPaint?<button className="qs-link" disabled={disabled} onClick={onPaint}>{retry?'Retry portrait':'Paint portrait'}</button>:null}
  </div>
  {canPaint&&available?<p className="qs-note">Includes a new portrait · {access.imagesPerDay?`up to ${access.imagesPerDay} per day across heroes and Game Masters.`:'uses your daily allowance.'}</p>
   :kind==='master'&&access!==undefined?<p className="qs-note">Uses a built-in illustration. {canPaint?'Paint a portrait separately.':available?'Character painting is off or unavailable.':''}</p>:null}
  {pending?<p role="status">{creation.pending?'Creating…':'Painting portrait…'}</p>:creation.error?<p role="alert">{creation.error}</p>
   :enabled&&!available&&access!==undefined?<p className="qs-note">Using the built-in generator until the storyteller reconnects.</p>:null}
 </div>;
}
