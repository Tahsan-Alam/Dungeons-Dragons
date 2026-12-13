'use client';
import {useAIPreference,useAIAvailability} from './ai-preferences';
import {Icon} from './Art';
import {RealmButton} from './RealmKit';
import type {useCreation} from './useCreation';

export type GeneratorProps={scope:string;onAISettings?:()=>void};
export function CreatorActions({creation,onGenerate,onAISettings,disabled,label,onPaint,onCancel}:{
 creation:ReturnType<typeof useCreation>;onGenerate:(ai:boolean)=>void;onAISettings?:()=>void;disabled?:boolean;label:string;onPaint?:()=>void;onCancel?:()=>void;
}){
 const [enabled]=useAIPreference(), access=useAIAvailability(enabled||!!onPaint);
 const canPaint=onPaint&&access?.imagesAvailable;
 const available=enabled&&access?.unlocked&&access.configured?.adventures;
 return <div className="creator-actions">
  <div>
   <RealmButton small className="creator-roll" disabled={disabled||creation.pending} onClick={()=>onGenerate(false)}><Icon name="dice" size={19}/>{label}</RealmButton>
   {onCancel||creation.pending?<button className="qs-link" onClick={onCancel??creation.cancel}>Cancel</button>:available?
    <RealmButton small variant="primary" disabled={disabled} onClick={()=>onGenerate(true)}><Icon name="spark" size={18}/>Generate with AI</RealmButton>
    :onAISettings?<button className="qs-link" onClick={onAISettings}><Icon name="spark" size={16}/>AI Features</button>:null}
   {canPaint&&!onCancel?<button className="qs-link" disabled={creation.pending||disabled} onClick={onPaint}>Paint portrait with AI</button>:null}
  </div>
  {canPaint?<p className="qs-note">Painting sends the description to fal and uses one of {access.imagesPerDay} daily character paintings.</p>:null}
  {creation.pending?<p role="status">Creating with AI…</p>:creation.error?<p role="alert">{creation.error}</p>:enabled?<p className="qs-note">{available?'AI uses the shared allowance. The dice are free.':access===undefined?'Checking AI…':'AI unavailable. You can still roll the dice.'}</p>:null}
 </div>;
}
