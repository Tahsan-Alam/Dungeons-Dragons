'use client';
import {useState} from 'react';
import {Trash2} from 'lucide-react';
import {HERO_LIMIT,readHeroes,savedHeroes,writeHeroes} from '../../game/saved-heroes';
import {ownHero,type OwnHeroInput} from '../../game/own-hero';
import {ownPortrait} from '../../game/own-paintings';
import {HERO_ART_RATIO} from '../../game/presets';
import {ownHeroPreset} from './OwnHeroBuilder';
import {usePaintedFigure} from './painted-portrait';
import {Portrait} from './RealmKit';

function initial(){
 try{return {heroes:readHeroes(),error:''};}
 catch{return {heroes:[],error:'Saved heroes could not be read on this device.'};}
}

export function useHeroLibrary(){
 const [state,setState]=useState(initial);
 function change(draft:OwnHeroInput,remove=false){
  try{
   const existing=readHeroes(),copy=savedHeroes([draft])[0];
   if(!copy)return;
   const rest=existing.filter(h=>JSON.stringify(h)!==JSON.stringify(copy));
   if(!remove&&rest.length>=HERO_LIMIT){
    setState({heroes:existing,error:'Your hero library is full. Remove a saved copy to make space.'});return;
   }
   const heroes=remove?rest:[copy,...rest];
   writeHeroes(heroes);
   setState({heroes,error:''});
  }catch{setState(prev=>({...prev,error:'Could not update saved heroes on this device.'}));}
 }
 return {...state,remember:(hero:OwnHeroInput)=>change(hero),remove:(hero:OwnHeroInput)=>change(hero,true)};
}

function SavedCard({draft,choose,remove}:{draft:OwnHeroInput;choose:()=>void;remove:()=>void}){
 const painting=usePaintedFigure(ownPortrait(draft));
 const hero=ownHeroPreset(draft,ownHero(draft),painting);
 const [confirm,setConfirm]=useState(false);
 return <li>
  {confirm?<><span>Remove {hero.name} from this device?</span><button type="button" className="qs-link" onClick={()=>setConfirm(false)}>Keep</button><button type="button" className="qs-link" onClick={remove}>Remove</button></>:
   <><button type="button" className="realm-choice saved-hero-pick" onClick={choose} aria-label={'Use '+hero.name+', '+hero.className}>
    <Portrait art={hero.art} face={hero.face} ratio={HERO_ART_RATIO} width={48} height={52} scale={1.55}/>
    <span><strong>{hero.name} · {hero.className}</strong><small>{hero.intro}</small></span>
   </button>
   <button type="button" className="qs-link" aria-label={'Remove '+hero.name} onClick={()=>setConfirm(true)}><Trash2 size={16}/></button></>}
 </li>;
}

export default function SavedHeroes({library,choose,disabled}:{library:ReturnType<typeof useHeroLibrary>;choose:(hero:OwnHeroInput)=>void;disabled:boolean}){
 const [open,setOpen]=useState(true);
 const {heroes,error,remove}=library;
 return <>{error?<p role="status" className="qs-own-taken">{error}</p>:null}
  {heroes.length?<details className="saved-heroes" open={open} inert={disabled} onToggle={e=>setOpen(e.currentTarget.open)}>
   <summary>Saved heroes · {heroes.length}<small>On this device</small></summary>
   <p className="qs-note">Choose a copy to edit or play.</p>
   {open?<ul>{heroes.map(draft=><SavedCard key={JSON.stringify(draft)} draft={draft} choose={()=>choose(draft)} remove={()=>remove(draft)}/>)}</ul>:null}
  </details>:null}</>;
}
