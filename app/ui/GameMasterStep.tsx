'use client';
import {useRef,useState} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import {GAME_MASTER_NAME_LIMIT,normalizeGameMasterName,GAME_MASTER_PERSONALITIES,gameMasterProfile,type GameMasterPersonality} from '../../game/game-master';
import {GUIDES,GUISES,nextRoll,pickGuise,type Guise} from '../../game/creator-rolls';
import {isPortraitId} from '../../game/creation';
import {addPainting} from '../../game/own-paintings';
import {borrowedName} from '../../game/paint-words';
import {GuideImage} from './GameMasterArt';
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
 const profile=gameMasterProfile(s.personality,masterName(s),s.guise);
 if(s.masterPortrait)profile.portrait=s.masterPortrait;
 return profile;
}
export default function GameMasterStep({draft:s,update,scope,onAISettings,painting,setPainting}:GeneratorProps&{painting:boolean;setPainting:(value:boolean)=>void;draft:MasterDraft;update:(patch:Partial<MasterDraft>)=>void}){
 const creation=useCreation(scope),stage=useRef<HTMLElement>(null);
 const [paintError,setPaintError]=useState('');
 const pending=painting||creation.pending;
 const name=normalizeGameMasterName(s.gameMasterName);
 const invalid=!!s.gameMasterName.trim()&&!name;
 const change=(patch:Partial<MasterDraft>)=>{creation.setError('');update({masterReady:true,sample:undefined,...patch});};
 function browse(delta:number){
  const count=GUISES.length+s.masterPaintings.length;
  const current=s.masterPortrait?GUISES.length+s.masterPaintings.indexOf(s.masterPortrait):GUISES.indexOf(s.guise);
  const index=(current+delta+count)%count;
  change({guise:GUISES[index]??s.guise,masterPortrait:s.masterPaintings[index-GUISES.length]});
 }
 async function paint(){
  if(pending)return;
  const description=s.masterPrompt.trim()||[s.personality,s.guise,'with an expressive face'].join(' ');
  const borrowed=borrowedName(description);
  if(borrowed||description.length<3||description.length>200){
   setPaintError(borrowed?'Describe an original character in your own words.':'Use 3 to 200 characters for a painting.');return;
  }
  setPainting(true);setPaintError('');
  try{
   const response=await fetch('/api/ai/paint',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({kind:'master',description,requestId:crypto.randomUUID()}),signal:AbortSignal.timeout(90000)});
   const data=await response.json() as {images?:string[];error?:string};
   const id=data.images?.[0];
   if(!response.ok||!isPortraitId(id))throw new Error(data.error??'The painter could not finish.');
   update({masterReady:true,masterPortrait:id,masterPaintings:addPainting(s.masterPaintings,id)});
   requestAnimationFrame(()=>stage.current?.scrollIntoView({block:'nearest'}));
  }catch(error){setPaintError(error instanceof Error?error.message:'The painter could not finish.');}
  finally{setPainting(false);}
 }
 async function generate(enabled:boolean){
  const roll=nextRoll(s.masterRoll);
  const result=await creation.run({action:'master',enabled,roll,prompt:s.masterPrompt,message:name??'',
   traits:s.chosenMood?{personality:[s.personality]}:{},history:[],narrator:masterProfile(s)});
  if(!result?.master)return;
  const {master}=result, personality=s.chosenMood?s.personality:master.disposition;
  // Even a repeated model response gets another illustration. Explicit choices always win.
  const guise=master.guise===s.guise?pickGuise(personality,roll,s.guise):master.guise;
  change({personality,guise,masterPortrait:undefined,masterRoll:roll,suggestedName:name?undefined:master.name,sample:result.reply.slice(0,180)});
  requestAnimationFrame(()=>stage.current?.scrollIntoView({block:'nearest'}));
 }
 return <div className="gm-setup-step">
  <figure ref={stage} className="gm-setup-stage">
   <div className="gm-gallery">
    <button type="button" aria-label="Previous portrait" disabled={pending} onClick={()=>browse(-1)}><ChevronLeft/></button>
    <div className="gm-medallion">
     <GuideImage className="gm-setup-art" profile={masterProfile(s)} alt={s.masterPortrait?'Painted Game Master':'Game Master portrait, '+s.guise}/>
     <span aria-hidden="true">✦</span>
    </div>
    <button type="button" aria-label="Next portrait" disabled={pending} onClick={()=>browse(1)}><ChevronRight/></button>
   </div>
   <figcaption aria-live="polite">
    <strong>{masterName(s)}</strong>
    <blockquote>“{s.sample??GUIDES[s.guise][2]}”</blockquote>
    {s.masterPaintings.length?<div className="gm-paintings" role="group" aria-label="Your paintings">
     <button className="qs-link" disabled={pending} aria-pressed={!s.masterPortrait} onClick={()=>update({masterPortrait:undefined})}>Illustration</button>
     {s.masterPaintings.map((id,i)=><button key={id} className="qs-link" disabled={pending} aria-pressed={s.masterPortrait===id} onClick={()=>update({masterPortrait:id})}>Painting {s.masterPaintings.length-i}</button>)}
    </div>:null}
   </figcaption>
  </figure>
  <div className="gm-setup-panel realm-panel">
   <label htmlFor="game-master-name">Name <small>(optional)</small>
    <input id="game-master-name" autoComplete="off" maxLength={GAME_MASTER_NAME_LIMIT} value={s.gameMasterName} placeholder={s.suggestedName??GUIDES[s.guise][0]}
     disabled={pending} onChange={event=>change({gameMasterName:event.target.value,suggestedName:undefined})} aria-invalid={invalid||undefined}/>
   </label>
   {invalid?<p role="alert">Use a name without angle brackets.</p>:null}
   <label htmlFor="master-direction">What are they like? <small>(optional)</small>
    <textarea id="master-direction" rows={2} maxLength={200} placeholder="A funny, slightly annoying clown in a velvet hat…" value={s.masterPrompt}
     disabled={pending} onChange={event=>{setPaintError('');update({masterPrompt:event.target.value});}}/>
   </label>
   <fieldset disabled={pending}>
    <legend>Personality</legend>
    <div className="gm-setup-options">
     {CHOICES.map(([id,option])=><button className="realm-choice" key={id} type="button" aria-pressed={s.personality===id}
      onClick={()=>change({personality:id,chosenMood:true,guise:id===s.personality?s.guise:pickGuise(id,nextRoll()),suggestedName:undefined})}>{option.label}</button>)}
    </div>
    <p>{GAME_MASTER_PERSONALITIES[s.personality].description} {s.chosenMood?<button className="qs-link" onClick={()=>update({chosenMood:false})}>Let the dice choose</button>:null}</p>
   </fieldset>
   {paintError?<p role="alert">{paintError}</p>:null}
   <CreatorActions creation={creation} disabled={invalid||painting} painting={painting} onPaint={paint} label="Generate" onGenerate={generate} onAISettings={onAISettings}/>
  </div>
 </div>;
}
