'use client';
import {useEffect,useState,useSyncExternalStore} from 'react';

export const AI_ACCESS_CHANGE='painted-realms-ai-access';
export const AI_ACCESS_UNCONFIRMED='painted-realms-ai-unconfirmed';
export type AIAccess={
 imageProvider?:'openai'|'fal'|null;
 configured:{adventures:boolean;voice:boolean;speech:boolean;portraits:boolean;worldArt:boolean;effects:boolean};
 passwordRequired:boolean;available:boolean;remembered:boolean;enabled:boolean;unlocked:boolean;
 voiceEnabled:boolean;paintEnabled:boolean;audioAvailable:boolean;imagesAvailable:boolean;imagesPerDay:number|null;
 /** Paid world art: switched on by this player (off by default), and whether painting can actually run here. */
 worldArtEnabled:boolean;worldArtAvailable:boolean;worldImagesPerDay:number|null;
 limits:{campaign?:number;day:number;month:number;playerDay?:{openai:number;fal:number}};
};

/** A failed read must revoke the last UI confirmation. Never retry a write or
    open a provider session as part of checking the server. */
export async function readAIStatus(signal:AbortSignal,request=fetch):Promise<AIAccess|null>{
 try{
  const response=await request('/api/ai/access',{cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(6000)])});
  if(!response.ok)return null;
  const data=await response.json() as AIAccess;
  if(typeof data?.available!=='boolean'||typeof data.enabled!=='boolean'||typeof data.unlocked!=='boolean'||
     typeof data.configured?.adventures!=='boolean'||(data.available&&
     ![data.limits?.day,data.limits?.month,...(data.limits?.playerDay?[data.limits.playerDay.openai,data.limits.playerDay.fal]:[data.limits?.campaign])].every(Number.isFinite)))return null;
  return data;
 }catch{return null;}
}

export function useAIAvailability(enabled=true){
 // undefined during the first check, null after a failed check.
 const [access,setAccess]=useState<AIAccess|null>();
 useEffect(()=>{
  if(!enabled)return;
  let abort:AbortController|undefined;
  function refresh(){
   abort?.abort();
   const controller=new AbortController();abort=controller;
   void readAIStatus(controller.signal).then(result=>{if(!controller.signal.aborted)setAccess(result);});
  }
  const events=[AI_ACCESS_CHANGE,'focus','online'];
  function invalidate(){abort?.abort();setAccess(null);}
  refresh();for(const event of events)window.addEventListener(event,refresh);
  window.addEventListener(AI_ACCESS_UNCONFIRMED,invalidate);
  return()=>{
   abort?.abort();for(const event of events)window.removeEventListener(event,refresh);
   window.removeEventListener(AI_ACCESS_UNCONFIRMED,invalidate);
  };
 },[enabled]);
 return enabled?access:null;
}
export const AI_PREFERENCE_KEY='painted-realms.ai-enabled.v1';
const AI_PREFERENCE_REVISION_KEY='painted-realms.ai-preference-revision';
const CHANGE_EVENT='painted-realms-ai-preference';
let memoryPreference=false;
let memoryRevision=false;

export function readAIPreference():boolean {
 if(typeof window==='undefined')return false;
 try{return localStorage.getItem(AI_PREFERENCE_KEY)==='true'}catch{return memoryPreference}
}
export function setAIPreference(enabled:boolean) {
 memoryPreference=enabled;
 memoryRevision=true;
 try{localStorage.setItem(AI_PREFERENCE_KEY,String(enabled));localStorage.setItem(AI_PREFERENCE_REVISION_KEY,'2')}catch{/* The preference still works for this visit. */}
 if(typeof window!=='undefined')window.dispatchEvent(new Event(CHANGE_EVENT));
}
/** Repair the old Settings/creator split once, without overriding later opt-outs. */
export function adoptLegacyAIUnlock(unlocked:boolean){
 if(!unlocked)return;
 try{if(localStorage.getItem(AI_PREFERENCE_REVISION_KEY)==='2')return;}catch{if(memoryRevision)return;}
 setAIPreference(true);
}
function subscribe(listener:()=>void) {
 const storage=(event:StorageEvent)=>{if(event.key===AI_PREFERENCE_KEY||event.key===null)listener()};
 window.addEventListener('storage',storage);window.addEventListener(CHANGE_EVENT,listener);
 return()=>{window.removeEventListener('storage',storage);window.removeEventListener(CHANGE_EVENT,listener)};
}
export function useAIPreference():readonly [boolean,typeof setAIPreference] {
 return [useSyncExternalStore(subscribe,readAIPreference,()=>false),setAIPreference] as const;
}
