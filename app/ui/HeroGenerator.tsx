'use client';
import {PLAYER_PROMPT_LIMIT} from '../../game/player-prompt.ts';
import {ReuseArt} from './PaintPanel';
import {useAIPreference} from './ai-preferences';
import {editHeroIdea,type OwnHeroInput} from '../../game/own-hero';
import {useEffect,useRef,useState} from 'react';
import {requestPainting} from './request-painting';
import {paintedFailed} from './painted-portrait';
import {addPainting} from '../../game/own-paintings';
import {type NarratorProfile,type StoryBlueprint} from '../../game/creation';
import {nextRoll} from '../../game/creator-rolls';
import {HERO_COLORS} from '../../game/types';
import {useCreation} from './useCreation';
import {CreatorActions,type GeneratorProps} from './CreatorActions';

export type HeroDraft={heroPrompt:string;heroRoll?:number};
export default function HeroGenerator({scope,access,story,narrator,draft,update,onHero,previous,setBusy}:GeneratorProps&{
 setBusy:(busy:boolean)=>void;
 story:StoryBlueprint|null;narrator:NarratorProfile;draft:HeroDraft;update:(patch:Partial<HeroDraft>)=>void;
 onHero:(hero:OwnHeroInput,roll:number)=>void;previous?:OwnHeroInput;
}){
 const creation=useCreation(scope);
 const [enabled]=useAIPreference();
 const [reuse,setReuse]=useState(true);
 const canPaint=enabled&&access?.unlocked&&access.configured?.adventures&&access.imagesAvailable;
 const active=useRef<AbortController|null>(null);
 const [painting,setPainting]=useState(false);
 const [retry,setRetry]=useState<{hero:OwnHeroInput;roll:number}|null>(null);
 useEffect(()=>()=>active.current?.abort(),[]);
 async function paint(hero:OwnHeroInput,roll:number){
  if(active.current)return;
  const controller=new AbortController();
  active.current=controller;setBusy(true);setPainting(true);creation.setError('');
  const brief=hero.paintDescription??'';
  const description=brief.length>=3?brief:`${brief} ${hero.name}. ${hero.who}`.trim().slice(0,PLAYER_PROMPT_LIMIT);
  try{
   const id=await requestPainting({kind:'hero',heroClass:hero.heroClass},description,controller.signal);
   if(controller.signal.aborted)return;
   setRetry(null);
   onHero({...hero,paintDescription:description,mode:'paint',paintings:addPainting(previous?.paintings??[],id),portrait:id},roll);
  }catch(error){
   if(!controller.signal.aborted){
    setRetry({hero,roll});
    creation.setError(error instanceof Error?error.message:'Could not paint this hero.');
   }
  }finally{if(active.current===controller){active.current=null;setPainting(false);setBusy(false);}}
 }
 async function generate(enabled:boolean){
  setBusy(true);setRetry(null);
  const roll=nextRoll(draft.heroRoll);
  const result=await creation.run({action:'hero',enabled,prompt:draft.heroPrompt,roll,message:'',traits:{},history:[],narrator,
   ...(story?{story:{...story,art:undefined}}:{})});
  if(!result?.hero){setBusy(false);return;}
  const hero=editHeroIdea(result.hero,draft.heroPrompt);
  if(!draft.heroPrompt.trim()&&previous?.name===hero.name&&previous.heroClass===hero.heroClass&&previous.color===hero.color)
   hero.color=HERO_COLORS[(HERO_COLORS.indexOf(hero.color)+1)%HERO_COLORS.length];
  if(enabled&&canPaint&&!reuse)await paint(hero,roll);
  else {onHero(hero,roll);setBusy(false);}
 }
 return <details className="creator-hero">
  <summary>Generate from an idea</summary>
  <label htmlFor="hero-brief">Describe a hero <small>(optional)</small></label>
  <input id="hero-brief" value={draft.heroPrompt} maxLength={PLAYER_PROMPT_LIMIT} placeholder="A runaway mage named Rook…" disabled={creation.pending||painting}
   onChange={e=>{setRetry(null);creation.setError('');update({heroPrompt:e.target.value})}}/>
  {canPaint?<ReuseArt reuse={reuse} disabled={painting||creation.pending} onChange={v=>{setReuse(v);setRetry(null);creation.setError('')}} hint={reuse?'Generate a story with built-in art.':'Generate a story and a fresh portrait.'}/>:null}
  <CreatorActions creation={creation} kind="hero" onGenerate={generate} access={access} reuse={reuse}
   onCancel={painting||creation.pending?()=>{creation.cancel();active.current?.abort();active.current=null;setPainting(false);setBusy(false)}:undefined}
   retry={!!retry} onPaint={retry?()=>paint(retry.hero,retry.roll):undefined}/>
  {retry&&!painting?<button className="qs-link" onClick={()=>{setRetry(null);creation.setError('');onHero(retry.hero,retry.roll)}}>Use {retry.hero.name} without painting</button>:null}
  {previous?.mode==='paint'&&previous.portrait&&paintedFailed(previous.portrait)?<p role="alert">This picture didn’t fit the board. Choose Change them to draw a hero or paint again.</p>:null}
  {previous?.paintDescription&&!previous.portrait&&access?.imagesAvailable?<p className="qs-note">Choose Change them to edit your hero’s appearance or generate a portrait.</p>:null}
 </details>;
}
