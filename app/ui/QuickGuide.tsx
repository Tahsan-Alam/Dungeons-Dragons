import {useEffect,useId,useRef,useState} from 'react';
import {GUIDES,GUIDE_GROUPS,type Guise} from '../../game/creator-rolls';
import {GAME_MASTER_PERSONALITIES,type GameMasterPersonality} from '../../game/game-master';
import './quick-guide.css';

const MOODS=Object.keys(GUIDE_GROUPS) as GameMasterPersonality[];
const art=(guise:Guise)=>'/art/guides/'+guise+'.webp';

type Props={guise:Guise;personality:GameMasterPersonality;disabled:boolean;onPick:(guise:Guise,personality:GameMasterPersonality)=>void};

/** Quick start's Game Master row: shows the bundled guide and swaps it without touching hero, seed or story. */
export default function QuickGuide({guise,personality,disabled,onPick}:Props){
 const [open,setOpen]=useState(false);
 const panelId=useId(), titleId=useId();
 const toggle=useRef<HTMLButtonElement>(null);
 const panel=useRef<HTMLDivElement>(null);
 const [name,trait,line]=GUIDES[guise];
 const mood=GAME_MASTER_PERSONALITIES[personality];
 const shown=open&&!disabled;

 // Move focus to the current guide when the chooser opens, so keyboard users land on a choice.
 useEffect(()=>{
  if(!shown||!panel.current)return;
  panel.current.scrollIntoView({block:'nearest'});
  panel.current.querySelector<HTMLButtonElement>('button[aria-pressed=true]')?.focus();
 },[shown]);

 const close=()=>{setOpen(false);toggle.current?.focus();};
 const pick=(next:Guise,nextMood:GameMasterPersonality)=>{
  if(next!==guise||nextMood!==personality)onPick(next,nextMood);
  close();
 };

 return <section className="quick-guide realm-panel" aria-labelledby={titleId}>
  <div className="quick-guide-row">
   <img className="quick-guide-face" src={art(guise)} width={52} height={52} alt=""/>
   <p className="quick-guide-text">
    <span className="realm-eyebrow" id={titleId}>Game Master · {mood.label}</span>
    <strong>{name}<em> · {trait}</em></strong>
    <q>{line}</q>
   </p>
   <button ref={toggle} type="button" className="quick-guide-toggle" aria-expanded={shown} aria-controls={shown?panelId:undefined} disabled={disabled} onClick={()=>setOpen(o=>!o)}>
    Change guide
   </button>
  </div>
  {shown&&<div ref={panel} id={panelId} className="quick-guide-panel" role="group" aria-label="Choose a Game Master"
   onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();close();}}}>
   {MOODS.map(id=><fieldset key={id} className="quick-guide-mood">
    <legend>{GAME_MASTER_PERSONALITIES[id].label}<small>{GAME_MASTER_PERSONALITIES[id].description}</small></legend>
    <div className="quick-guide-options">
     {GUIDE_GROUPS[id].map(option=>{
      const chosen=option===guise&&id===personality;
      return <button key={option} type="button" className="quick-guide-option" aria-pressed={chosen}
       onClick={()=>pick(option,id)}>
       <img src={art(option)} width={44} height={44} alt="" loading="lazy" decoding="async"/>
       <span>{GUIDES[option][0]}</span>
      </button>;
     })}
    </div>
   </fieldset>)}
  </div>}
 </section>;
}
