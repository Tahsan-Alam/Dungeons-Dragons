'use client';
import {PLAYER_PROMPT_LIMIT} from '../../game/player-prompt.ts';
import {useAIPreference} from './ai-preferences';
import {editHeroIdea,type OwnHeroInput} from '../../game/own-hero';
import {useEffect,useRef,useState} from 'react';
import {requestPainting} from './request-painting';
import {addPainting} from '../../game/own-paintings';
import {type NarratorProfile,type StoryBlueprint} from '../../game/creation';
import {characterName,nextRoll} from '../../game/creator-rolls';
import {HERO_COLORS} from '../../game/types';
import {useCreation} from './useCreation';
import {CreatorActions,type GeneratorProps} from './CreatorActions';

export default function HeroGenerator({scope,access,story,narrator,previous,onHero,setBusy,heroRoll,keepName,keepStory}:GeneratorProps&{
 setBusy:(busy:boolean)=>void;story:StoryBlueprint|null;narrator:NarratorProfile;previous:OwnHeroInput;heroRoll?:number;keepName:boolean;keepStory:boolean;
 onHero:(hero:OwnHeroInput,roll:number)=>void;
}){
 const prompt=previous.paintDescription??'';
 const reuse=previous.mode!=='paint';
 const creation=useCreation(scope);
 const [enabled]=useAIPreference();
 const canPaint=enabled&&access?.unlocked&&access.configured?.adventures&&access.imagesAvailable;
 const active=useRef<AbortController|null>(null);
 const [painting,setPainting]=useState(false);
 const [failed,setRetry]=useState<{hero:OwnHeroInput;roll:number;source:OwnHeroInput}|null>(null);
 const retry=failed?.source===previous?failed:null;
 useEffect(()=>()=>active.current?.abort(),[]);
 async function paint(hero:OwnHeroInput,roll:number){
  if(active.current)return;
  const controller=new AbortController();
  active.current=controller;setBusy(true);setPainting(true);creation.setError('');
  const brief=hero.paintDescription??'';
  const description=brief.length>=3?brief:`${brief} ${hero.name}. ${hero.who}`.trim().slice(0,PLAYER_PROMPT_LIMIT);
  try{
   const id=await requestPainting({kind:'hero',heroClass:hero.heroClass,presentation:hero.presentation},description,controller.signal);
   if(controller.signal.aborted)return;
   setRetry(null);
   onHero({...hero,paintDescription:description,mode:'paint',paintings:addPainting(previous.paintings??[],id),portrait:id},roll);
  }catch(error){
   if(!controller.signal.aborted){
    setRetry({hero,roll,source:previous});
    creation.setError(error instanceof Error?error.message:'Could not paint this hero.');
   }
  }finally{if(active.current===controller){active.current=null;setPainting(false);setBusy(false);}}
 }
 async function generate(enabled:boolean){
  setBusy(true);setRetry(null);
  const roll=nextRoll(heroRoll);
  const mentioned=characterName(prompt);
  const requested=(!keepName&&mentioned?mentioned:previous.name).trim().slice(0,24);
  const result=await creation.run({action:'hero',enabled,prompt,roll,message:requested?'Named '+requested:'',traits:{},history:[],narrator,
   ...(story?{story:{...story,art:undefined}}:{})});
  if(!result?.hero){setBusy(false);return;}
  const hero=editHeroIdea({...result.hero,name:requested||result.hero.name},prompt);
  if(mentioned&&requested&&mentioned!==requested&&hero.who.includes(mentioned))hero.who=hero.who.replace(mentioned,()=>requested);
  hero.presentation=previous.presentation;
  hero.paintings=previous.paintings;
  if(keepStory)hero.who=previous.who;
  if(!prompt.trim()&&previous.name===hero.name&&previous.heroClass===hero.heroClass&&previous.color===hero.color)
   hero.color=HERO_COLORS[(HERO_COLORS.indexOf(hero.color)+1)%HERO_COLORS.length];
  if(enabled&&canPaint&&!reuse)await paint(hero,roll);
  else {onHero(hero,roll);setBusy(false);}
 }
 return <div className="creator-hero">
  <p className="qs-note">{keepStory?'Generate a class and keep your backstory.':'Generate a class and backstory from your description, or fill them in yourself.'}</p>
  <CreatorActions creation={creation} kind="hero" onGenerate={generate} access={access} reuse={reuse}
   onCancel={painting||creation.pending?()=>{creation.cancel();active.current?.abort();active.current=null;setPainting(false);setBusy(false)}:undefined}
   retry={!!retry} onPaint={retry?()=>paint(retry.hero,retry.roll):undefined}/>
  {retry&&!painting?<button className="qs-link" onClick={()=>{setRetry(null);creation.setError('');onHero(retry.hero,retry.roll)}}>Use {retry.hero.name} without painting</button>:null}
 </div>;
}
