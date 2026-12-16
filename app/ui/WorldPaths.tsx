import type {ReactNode} from 'react';
import type {LucideIcon} from 'lucide-react';
import {Anchor,ArrowLeft,BookOpen,Candy,Castle,Crown,Dices,Feather,MoonStar,SendHorizontal,Sparkles,TreePine} from 'lucide-react';
import {TALES,type TalePreset} from '../../game/presets';
import {WORLD_PROMPT_LIMIT} from '../../game/creation';
import {RealmButton} from './RealmKit';

type Answer={label:string;icon:LucideIcon;brief?:string};
const locations:Answer[]=[
 {label:'Deep in the woods',icon:TreePine},
 {label:'By the sea',icon:Anchor},
 {label:'A land of sweets',icon:Candy,brief:'A candy kingdom made of sweets'},
];
const troubles:Answer[]=[
 {label:'A missing moon',icon:MoonStar},
 {label:'A stolen crown',icon:Crown},
 {label:'A broken spell',icon:Sparkles},
];

// Save each answer separately so the player can return to the first question
// without losing their freeform prompt. Only the completed idea goes to story creation.
export const answerLimit=WORLD_PROMPT_LIMIT;
type DialogueProps={
 speaker:string;portrait:ReactNode;place?:string;answer:string;busy:boolean;blocked:boolean;
 onPlace:(value:string)=>void;onAnswer:(value:string)=>void;onCreate:(text:string)=>void;
 onAtlas:()=>void;onPrompt:()=>void;
};

export function WorldDialogue({speaker,portrait,place,answer,busy,blocked,onPlace,onAnswer,onCreate,onAtlas,onPrompt}:DialogueProps){
 const lead=place?place+(/[.!?]$/.test(place)?' ':'. '):'';
 const remaining=answerLimit-lead.length;
 function respond(value:string){
  if(!place)onPlace(value);
  else onCreate(lead+value);
 }
 const question=place?'Now, what’s gone wrong there?':'Close your eyes, traveller. Where do you find yourself?';
 return <>
  <div className="world-pan world-campfire" aria-hidden="true"/>
  <div className="world-stack">
   <div className="world-speaker">{portrait}<strong>{speaker}</strong></div>
   {place?<p className="world-answer">{place}</p>:null}
   <h2 className="world-question" aria-live="polite">“{question}”</h2>
   <div className="world-choices">
    {(place?troubles:locations).map(item=><button key={item.label} type="button" className="world-choice" data-quest-action="" disabled={busy||!!place&&blocked||(item.brief??item.label).length>remaining}
     onClick={()=>respond(item.brief??item.label)}>
     <item.icon size={20} aria-hidden="true"/>{item.label}
    </button>)}
   </div>
   <form className="world-answer-form" onSubmit={event=>{event.preventDefault();if(answer.trim())respond(answer.trim());}}>
    <input aria-label={place?'What went wrong?':'Where does your adventure start?'} placeholder="Or answer in your own words…"
     maxLength={Math.max(0,remaining)} disabled={busy||remaining<=0} value={answer} onChange={event=>onAnswer(event.target.value)}/>
    <button className="world-link" type="submit" disabled={busy||!!place&&blocked||!answer.trim()} aria-label={place?'Create world':'Next question'}><SendHorizontal size={19}/></button>
   </form>
   {place?<p className="world-caption">{remaining<=0?'Your description is full. Choose “You decide” or shorten the place.':remaining<1000?remaining+' characters left for this answer.':'Choose or write an answer to create your world.'}</p>:null}
   <div className="world-actions">
    {place?<button className="world-link" disabled={busy} onClick={()=>onPlace('')}><ArrowLeft/>Change place</button>:
     <button className="world-link" disabled={busy} onClick={onAtlas}><BookOpen/>Browse starter worlds</button>}
    <button className="world-link" disabled={blocked||busy} onClick={()=>onCreate(place??'')}><Dices/>{place?'You decide':'Surprise me'}</button>
    <button className="world-link" disabled={busy} onClick={onPrompt}><Feather/>Write freely</button>
   </div>
  </div>
 </>;
}

const pins={
 lantern:{x:18,y:58,icon:TreePine,name:'Lanternwood'},
 crown:{x:50,y:32,icon:Castle,name:'Hollow Reach'},
 salt:{x:81,y:58,icon:Anchor,name:'Saltreach'},
};
type AtlasProps={
 tale:TalePreset;busy:boolean;onPick:(id:string)=>void;onPrompt:()=>void;
 onTwist:()=>void;onChoose:()=>void;cost:ReactNode;
};

export function StarterAtlas({tale,busy,onPick,onPrompt,onTwist,onChoose,cost}:AtlasProps){
 return <>
  <div className="world-map-head">
   <h2>Pick a starting place</h2>
   <button className="world-link" disabled={busy} onClick={onPrompt}><Feather/>Invent a place</button>
  </div>
  <div className="world-map" role="group" aria-label="Starter worlds">
   {TALES.map(({id})=>{
    const {x,y,icon:Mark,name}=pins[id];
    return <button className="world-pin" key={id} aria-pressed={tale.id===id} disabled={busy}
     style={{left:x+'%',top:y+'%'}} onClick={()=>onPick(id)}>
     <span><Mark size={21} aria-hidden="true"/></span><strong>{name}</strong>
    </button>;
   })}
  </div>
  <div className="world-stack">
   <div aria-live="polite" aria-atomic="true">
    <h2>{tale.title}</h2>
    <p className="world-synopsis">{tale.premise}</p>
   </div>
   {cost}
   <div className="world-actions">
    <RealmButton data-quest-action="" variant="primary" disabled={busy} onClick={onChoose}>Use this world</RealmButton>
    <button className="world-link" disabled={busy} onClick={onTwist}><Feather/>Add a twist</button>
   </div>
  </div>
 </>;
}
