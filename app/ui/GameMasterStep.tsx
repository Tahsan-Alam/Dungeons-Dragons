'use client';
import {useEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import {GAME_MASTER_NAME_LIMIT,normalizeGameMasterName,GAME_MASTER_PERSONALITIES,gameMasterProfile,type GameMasterPersonality} from '../../game/game-master';
import {GUIDES,GUIDE_GROUPS,GUISES,nextRoll,pickGuise,type Guise} from '../../game/creator-rolls';
import {isPortraitId} from '../../game/creation';
import {addPainting} from '../../game/own-paintings';
import {borrowedName} from '../../game/paint-words';
import MasterEther from './MasterEther';
import {useTheme} from './Theme';
import {gameMasterArt,GuideImage} from './GameMasterArt';
import {useCreation} from './useCreation';
import {CreatorActions,type GeneratorProps} from './CreatorActions';
import './game-master-setup.css';

const CHOICES = Object.entries(GAME_MASTER_PERSONALITIES) as [GameMasterPersonality, (typeof GAME_MASTER_PERSONALITIES)[GameMasterPersonality]][];
export type MasterDraft={
 gameMasterName:string;personality:GameMasterPersonality;guise:Guise;masterPrompt:string;masterReady:boolean;
 masterPaintings:string[];masterPortrait?:string;suggestedName?:string;sample?:string;chosenMood?:boolean;masterRoll?:number;
};
export function masterName(s:MasterDraft){
 return normalizeGameMasterName(s.gameMasterName)??s.suggestedName??GUIDES[s.guise][0];
}
export function masterProfile(s:MasterDraft){
 if(!s.masterReady)return gameMasterProfile(s.personality);
 const profile=gameMasterProfile(s.personality,masterName(s),s.guise);
 if(s.masterPortrait)profile.portrait=s.masterPortrait;
 return profile;
}
type Method='roll'|'ai'|'paint';

// Do not replace a saved choice until the new image is actually ready to display.
async function loadPortrait(draft:MasterDraft,signal:AbortSignal){
 const art=new Image();
 art.src=gameMasterArt(masterProfile(draft)).art;
 const stop=()=>art.removeAttribute('src');
 signal.addEventListener('abort',stop,{once:true});
 const timer=setTimeout(stop,15000);
 try{await art.decode();}
 catch{throw new Error('Could not load the portrait. Your previous choices are still here.');}
 finally{clearTimeout(timer);signal.removeEventListener('abort',stop);}
}

export default function GameMasterStep({draft:s,update,scope,onAISettings,summoning,setSummoning}:GeneratorProps&{
 summoning:boolean;setSummoning:(value:boolean)=>void;draft:MasterDraft;update:(patch:Partial<MasterDraft>)=>void;
}){
 const creation=useCreation(scope),stage=useRef<HTMLElement>(null);
 const {reducedMotion}=useTheme();
 const job=useRef<AbortController|null>(null);
 const [reveal,setReveal]=useState(false);
 useEffect(()=>()=>job.current?.abort(),[]);
 const name=normalizeGameMasterName(s.gameMasterName);
 const invalid=!!s.gameMasterName.trim()&&!name;
 const ready=s.masterReady&&!summoning;
 const revealing=ready&&reveal&&!reducedMotion;
 const phase=summoning?'summoning':ready?'ready':'idle';
 const edit=(patch:Partial<MasterDraft>)=>{creation.setError('');update(patch);};
 function browse(delta:number){
  const count=GUISES.length+s.masterPaintings.length;
  const current=s.masterPortrait?GUISES.length+s.masterPaintings.indexOf(s.masterPortrait):GUISES.indexOf(s.guise);
  const index=(current+delta+count)%count;
  const guise=s.masterReady?GUISES[index]??s.guise:GUIDE_GROUPS[s.personality].at(delta>0?0:-1)!;
  setReveal(false);
  edit({guise,masterReady:true,sample:undefined,suggestedName:undefined,masterPortrait:s.masterReady?s.masterPaintings[index-GUISES.length]:undefined});
 }
 async function paint(signal:AbortSignal):Promise<Partial<MasterDraft>>{
  const description=s.masterPrompt.trim()||[s.personality,s.masterReady?s.guise:'storyteller','with an expressive face'].join(' ');
  if(borrowedName(description))throw new Error('Describe an original character in your own words.');
  if(description.length<3||description.length>200)throw new Error('Use 3 to 200 characters for a painting.');
  const response=await fetch('/api/ai/paint',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({kind:'master',description,requestId:crypto.randomUUID()}),signal:AbortSignal.any([signal,AbortSignal.timeout(90000)])});
  const data=await response.json() as {images?:string[];error?:string};
  const id=data.images?.[0];
  if(!response.ok||!isPortraitId(id))throw new Error(data.error??'The painter could not finish.');
  const masterPaintings=addPainting(s.masterPaintings,id);
  // Keep a completed painting available for retry even if its image fails to load.
  if(!signal.aborted)update({masterPaintings});
  return {masterPortrait:id,masterPaintings,guise:s.masterReady?s.guise:pickGuise(s.personality,nextRoll())};
 }
 async function generate(enabled:boolean):Promise<Partial<MasterDraft>|null>{
  const roll=nextRoll(s.masterRoll);
  const result=await creation.run({action:'master',enabled,roll,prompt:s.masterPrompt,message:name??'',
   traits:s.chosenMood?{personality:[s.personality]}:{},history:[],narrator:masterProfile(s)});
  if(!result?.master)return null;
  const {master}=result, personality=s.chosenMood?s.personality:master.disposition;
  const guise=s.masterReady&&master.guise===s.guise?pickGuise(personality,roll,s.guise):master.guise;
  return {personality,guise,masterPortrait:undefined,masterRoll:roll,suggestedName:name?undefined:master.name,sample:result.reply.slice(0,180)};
 }
 function cancel(){
  job.current?.abort();job.current=null;
  creation.cancel();setSummoning(false);
 }
 async function summon(method:Method){
  if(job.current||invalid)return;
  const controller=new AbortController(),{signal}=controller;
  job.current=controller;
  setReveal(false);setSummoning(true);creation.setError('');
  const start=performance.now();
  stage.current?.scrollIntoView({block:'nearest'});
  try{
   const patch=method==='paint'?await paint(signal):await generate(method==='ai');
   if(!patch||signal.aborted)return;
   await loadPortrait({...s,...patch,masterReady:true},signal);
   // A fast local roll gets one build-up. Never add a delay to a long wait.
   const remaining=900-(performance.now()-start);
   if(!reducedMotion&&remaining>0)await new Promise(resolve=>setTimeout(resolve,remaining));
   if(signal.aborted)return;
   setReveal(!reducedMotion);
   update({...patch,masterReady:true});
   stage.current?.scrollIntoView({block:'nearest'});
  }catch(error){
   if(!signal.aborted)creation.setError(error instanceof Error?error.message:'Could not create this Game Master.');
  }finally{
   if(!signal.aborted){job.current=null;setSummoning(false);}
  }
 }
 return <div className="gm-setup-step">
  <figure ref={stage} className="gm-setup-stage" data-phase={phase} data-reveal={revealing||undefined}>
   <div className="gm-gallery">
    <button type="button" aria-label="Previous portrait" disabled={summoning} onClick={()=>browse(-1)}><ChevronLeft/></button>
    <div className="gm-medallion">
     {!ready||revealing?<MasterEther active={summoning} input={s.gameMasterName+s.masterPrompt+s.personality+(s.chosenMood?'!':'')} reducedMotion={reducedMotion}/>:null}
     {ready?<GuideImage className="gm-setup-art" profile={masterProfile(s)} alt={s.masterPortrait?'Painted Game Master':'Game Master portrait, '+s.guise} onAnimationEnd={()=>setReveal(false)}/>:null}
     {revealing?<i className="gm-bloom" aria-hidden="true"/>:null}
     <span aria-hidden="true">✦</span>
    </div>
    <button type="button" aria-label="Next portrait" disabled={summoning} onClick={()=>browse(1)}><ChevronRight/></button>
   </div>
   <figcaption aria-live="polite">
    {ready?<><strong>{masterName(s)}</strong>
     <blockquote>“{s.sample??GUIDES[s.guise][2]}”</blockquote></>:<>
     <strong>{summoning?'Summoning…':'The Ether'}</strong>
     <p>{summoning?'Your Game Master is taking shape.':'Generate a Game Master or use the arrows to choose one.'}</p></>}
    {s.masterPaintings.length?<div className="gm-paintings" role="group" aria-label="Your paintings">
     <button className="qs-link" disabled={summoning} aria-pressed={s.masterReady&&!s.masterPortrait} onClick={()=>edit({masterReady:true,masterPortrait:undefined})}>Illustration</button>
     {s.masterPaintings.map((id,i)=><button key={id} className="qs-link" disabled={summoning} aria-pressed={s.masterPortrait===id} onClick={()=>edit({masterReady:true,masterPortrait:id})}>Painting {s.masterPaintings.length-i}</button>)}
    </div>:null}
   </figcaption>
  </figure>
  <div className="gm-setup-panel realm-panel">
   <label htmlFor="game-master-name">Name <small>(optional)</small>
    <input id="game-master-name" autoComplete="off" maxLength={GAME_MASTER_NAME_LIMIT} value={s.gameMasterName} placeholder={s.masterReady?s.suggestedName??GUIDES[s.guise][0]:'Leave it to chance'}
     disabled={summoning} onChange={event=>edit({gameMasterName:event.target.value,suggestedName:undefined,sample:undefined})} aria-invalid={invalid||undefined}/>
   </label>
   {invalid?<p role="alert">Use a name without angle brackets.</p>:null}
   <label htmlFor="master-direction">What are they like? <small>(optional)</small>
    <textarea id="master-direction" rows={2} maxLength={200} placeholder="A funny, slightly annoying clown in a velvet hat…" value={s.masterPrompt}
     disabled={summoning} onChange={event=>edit({masterPrompt:event.target.value})}/>
   </label>
   <fieldset disabled={summoning}>
    <legend>Personality</legend>
    <div className="gm-setup-options">
     {CHOICES.map(([id,option])=><button className="realm-choice" key={id} type="button" aria-pressed={s.personality===id}
      onClick={()=>edit({personality:id,chosenMood:true,sample:undefined})}>{option.label}</button>)}
    </div>
    <p>{GAME_MASTER_PERSONALITIES[s.personality].description} {s.chosenMood?<button className="qs-link" onClick={()=>update({chosenMood:false})}>Let the dice choose</button>:null}</p>
   </fieldset>
   <CreatorActions creation={creation} disabled={invalid||summoning} onCancel={summoning?cancel:undefined}
    onPaint={()=>summon('paint')} label="Generate" onGenerate={ai=>summon(ai?'ai':'roll')} onAISettings={onAISettings}/>
  </div>
 </div>;
}
