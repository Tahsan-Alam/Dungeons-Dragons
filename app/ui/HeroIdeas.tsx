'use client';
import {PLAYER_PROMPT_LIMIT} from '../../game/player-prompt.ts';
import {useRef,useState} from 'react';
import {storyHeroIdeas,type HeroProfile,type NarratorProfile,type StoryBlueprint} from '../../game/creation';
import {editHeroIdea,heroIdeasRequest,type OwnHeroInput} from '../../game/own-hero';
import {useAIAvailability,useAIPreference} from './ai-preferences';
import {useCreation} from './useCreation';
import Modal from './Modal';
import {RealmButton} from './RealmKit';
import {ownHeroPreset} from './OwnHeroBuilder';
import './hero-ideas.css';

type Props={
 scope:string;
 story:StoryBlueprint;
 narrator:NarratorProfile;
 generated:HeroProfile[]|null;
 note:string;
 setNote:(note:string)=>void;
 onGenerate:(heroes:HeroProfile[])=>void;
 onEdit:(draft:OwnHeroInput)=>void;
 onClose:()=>void;
};

/** The three built-in hooks are always available. Paid suggestions are requested on a
    separate click and saved with this draft, so comparing drafts never repeats a call. */
export default function HeroIdeas({scope,story,narrator,generated,note,setNote,onGenerate,onEdit,onClose}:Props){
 const [enabled]=useAIPreference(),access=useAIAvailability(enabled);
 const creation=useCreation(scope),results=useRef<HTMLHeadingElement>(null);
 const [useGenerated,setUseGenerated]=useState(!!generated);
 const [local]=useState(()=>storyHeroIdeas(story));
 const heroes=useGenerated&&generated?generated:local;
 const available=enabled&&access?.configured?.adventures&&access.unlocked;
 async function generate(){
  if(!available||creation.pending)return;
  const result=await creation.run(heroIdeasRequest(story,narrator,true,note));
  if(!result?.heroes)return;
  onGenerate(result.heroes);setUseGenerated(true);
  requestAnimationFrame(()=>{
   results.current?.focus({preventScroll:true});
   results.current?.scrollIntoView({block:'start'});
  });
 }
 return <Modal title="Heroes from this world" className="hero-ideas game-menu" wide onClose={onClose}>
  <div className="ideas-body">
   <p className="ideas-intro">Who would risk the journey to <strong>{story.locations[0]}</strong>? Choose someone to edit. Your handmade hero stays in the roster.</p>
   {available?<div className="ideas-request">
    <label htmlFor="hero-direction">What should the heroes have in common? <span>(optional)</span></label>
    <div className="ideas-prompt">
     <textarea rows={2} id="hero-direction" value={note} maxLength={PLAYER_PROMPT_LIMIT} disabled={creation.pending} placeholder="A debt to the missing keeper" onChange={event=>setNote(event.target.value)}/>
     <RealmButton variant="primary" disabled={creation.pending} onClick={()=>void generate()}>{creation.pending?'Writing…':'Suggest three'}</RealmButton>
    </div>
    <p className="qs-note">Uses the shared AI budget. OpenAI receives the approved world, Game Master and this note.</p>
   </div>:enabled?<p className="qs-note">AI suggestions aren’t available right now. You can still choose a built-in hero.</p>:null}
   <div className="ideas-source">
    <h3 className="realm-eyebrow" ref={results} tabIndex={-1}>{heroes===local?'Built-in ideas':'AI suggestions'}</h3>
    {generated?<button type="button" className="qs-link" disabled={creation.pending} onClick={()=>setUseGenerated(!useGenerated)}>{useGenerated?'Show built-in ideas':'Show AI suggestions'}</button>:null}
   </div>
   {creation.pending?<p role="status">The Game Master is writing three backstories…</p>:null}
   {creation.error?<p className="ideas-error" role="alert">{creation.error}</p>:null}
   <div className="ideas-grid">
    {heroes.map(profile=>{
     const draft=editHeroIdea(profile),hero=ownHeroPreset(draft,profile);
     return <article key={hero.name} className="idea-card realm-panel">
      <img src={hero.art} alt=""/>
      <div className="idea-name"><h3>{hero.name}</h3><p className="realm-eyebrow">{hero.className} · {hero.role}</p></div>
      <p className="idea-hook">{profile.background}</p>
      <p className="qs-note">{profile.personality.join(' · ')}</p>
      <RealmButton aria-label={`Edit ${hero.name}`} onClick={()=>{creation.cancel();onEdit(draft)}}>Edit {hero.short}</RealmButton>
     </article>;
    })}
   </div>
  </div>
 </Modal>;
}
