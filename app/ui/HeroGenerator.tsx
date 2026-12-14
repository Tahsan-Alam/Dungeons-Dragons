'use client';
import {editHeroIdea,type OwnHeroInput} from '../../game/own-hero';
import {type NarratorProfile,type StoryBlueprint} from '../../game/creation';
import {nextRoll} from '../../game/creator-rolls';
import {HERO_COLORS} from '../../game/types';
import {useCreation} from './useCreation';
import {CreatorActions,type GeneratorProps} from './CreatorActions';

export type HeroDraft={heroPrompt:string;heroRoll?:number};
export default function HeroGenerator({scope,access,story,narrator,draft,update,onHero,previous}:GeneratorProps&{
 story:StoryBlueprint|null;narrator:NarratorProfile;draft:HeroDraft;update:(patch:Partial<HeroDraft>)=>void;
 onHero:(hero:OwnHeroInput,roll:number)=>void;previous?:OwnHeroInput;
}){
 const creation=useCreation(scope);
 async function generate(enabled:boolean){
  const roll=nextRoll(draft.heroRoll);
  const result=await creation.run({action:'hero',enabled,prompt:draft.heroPrompt,roll,message:'',traits:{},history:[],narrator,
   ...(story?{story:{...story,art:undefined}}:{})});
  if(!result?.hero)return;
  const hero=editHeroIdea(result.hero,draft.heroPrompt);
  if(!draft.heroPrompt.trim()&&previous?.name===hero.name&&previous.heroClass===hero.heroClass&&previous.color===hero.color)
   hero.color=HERO_COLORS[(HERO_COLORS.indexOf(hero.color)+1)%HERO_COLORS.length];
  onHero(hero,roll);
 }
 return <div className="creator-hero">
  <label htmlFor="hero-brief">Describe a hero <small>(optional)</small></label>
  <input id="hero-brief" value={draft.heroPrompt} maxLength={240} placeholder="A runaway mage named Rook…" disabled={creation.pending}
   onChange={e=>update({heroPrompt:e.target.value})}/>
  <CreatorActions creation={creation} label="Generate hero" onGenerate={generate} access={access}/>
  {previous?.paintDescription&&!previous.portrait&&access?.imagesAvailable?<p className="qs-note">For a custom look, choose Change them → Paint a portrait. Your description is ready to edit.</p>:null}
 </div>;
}
