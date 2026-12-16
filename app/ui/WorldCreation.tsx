'use client';
import {sound} from './sound/engine';
import type {CueName} from './sound/catalog';
import {WORLD_SOUND_THEMES,SOUND_GROUPS,isWorldSoundTheme,soundDirectionsFor,type SoundGroup} from '../../game/world-sound';
import {themeForStory} from '../../game/world-theme';
import {WorldImage} from './WorldInk';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,BookOpen,MessageCircle,Mic,MicOff,Pencil,PhoneOff,RefreshCw,Sparkles,Volume2,VolumeX} from 'lucide-react';
import {parseStory,worldPresentation,WORLD_PROMPT_LIMIT,type StoryBlueprint,type NarratorProfile} from '../../game/creation';
import {asksGameMasterOrigin,GAME_MASTER_ORIGIN_REDIRECT,GAME_MASTER_TITLE,GAME_MASTER_PERSONALITIES,gameMasterName,type GameMasterPersonality} from '../../game/game-master';
import {INSPIRATIONS,nextRoll} from '../../game/creator-rolls';
import {GameMasterPortrait} from './GameMasterArt';
import {TALES} from '../../game/presets';
import {builtInTale} from '../../game/lore';
import {requestWorldArt,useWorldScene,worldArtSummary} from './world-art-view';
import {useCreation} from './useCreation';
import {useLiveNarrator} from './useLiveNarrator';
import {adoptLegacyAIUnlock,useAIPreference} from './ai-preferences';
import LiveTranscript from './LiveTranscript';
import RequestedStructures from './RequestedStructures';
import QuestDraftTools,{type DraftControls} from './QuestDraftTools';
import {RealmButton,QuestSteps,type QuestNavigation} from './RealmKit';
import {answerLimit,StarterAtlas,WorldDialogue} from './WorldPaths';
import './world-creation.css';

type Line={role:'player'|'narrator';text:string};
type WorldPath='prompt'|'dialogue'|'atlas';
export type WorldDraft={
 path?:WorldPath;message:string;starter?:string;place?:string;answer?:string;
 lines?:Line[];proposal?:StoryBlueprint;brief?:string;roll?:number;
 editing?:boolean;revision?:string;
};
export function restoreWorldDraft(raw:unknown,approved=false):WorldDraft{
 if(!raw||typeof raw!=='object')return {message:''};
 const d=raw as Partial<WorldDraft>;
 const lines=Array.isArray(d.lines)?d.lines.slice(-12).filter(line=>line&&(line.role==='player'||line.role==='narrator')&&typeof line.text==='string')
  .map(line=>({role:line.role,text:line.text.slice(0,Math.max(WORLD_PROMPT_LIMIT,2000))})):undefined;
 const text=(v:unknown,limit=WORLD_PROMPT_LIMIT)=>typeof v==='string'?v.slice(0,limit):'';
 // Older drafts used one field for both the initial idea and unsent revisions.
 const legacyEdit=!d.path&&d.editing===undefined&&!!(d.proposal||approved)&&!!d.message;
 return {
  lines,path:d.path==='atlas'||d.path==='dialogue'?d.path:'prompt',starter:TALES.find(tale=>tale.id===d.starter)?.id,
  place:text(d.place,answerLimit),answer:text(d.answer,answerLimit),
  message:legacyEdit?text(d.brief):text(d.message),editing:legacyEdit||d.editing===true,revision:text(legacyEdit?d.message:d.revision),
  brief:typeof d.brief==='string'?text(d.brief):undefined,
  proposal:parseStory(d.proposal)??undefined,
  roll:typeof d.roll==='number'&&Number.isInteger(d.roll)&&INSPIRATIONS[d.roll]?d.roll:undefined};
}
const soundSamples:Record<SoundGroup,[string,CueName]>={
 steps:['Footsteps','step-stone'],attacks:['Combat','hit'],chests:['Treasure','chest-open'],
 doors:['Doors & gates','gateway'],creatures:['Creatures','v-wolf'],dice:['Dice','dice-throw']
};
const themeChoices=WORLD_SOUND_THEMES.map(key=><option value={key} key={key}>{key==='droplets'?'Water drops':key==='water'?'Water splashes':key[0].toUpperCase()+key.slice(1)}</option>);
type Props={controls:DraftControls;scope:string;profile:NarratorProfile;navigation:QuestNavigation;nextLabel:string;draft:WorldDraft;update:(patch:Partial<WorldDraft>)=>void;personality:GameMasterPersonality;initialBrief:string;approved:StoryBlueprint|null;onApprove:(story:StoryBlueprint,brief:string)=>void;onBack:()=>void;onContinue:()=>void};

export default function WorldCreation({controls,scope,profile,navigation,nextLabel,draft,update,personality,initialBrief,approved,onApprove,onBack,onContinue}:Props){
 const [savedAI,setSavedAI]=useAIPreference();
 const access=controls.access;
 const creation=useCreation(scope);
 const speaker=gameMasterName(profile)??GAME_MASTER_TITLE;
 const lines:Line[]=draft.lines?.length?draft.lines:[{role:'narrator',text:GAME_MASTER_PERSONALITIES[personality].greeting}];
 function remember(text:string,reply:string){
  update({lines:[...lines,{role:'player' as const,text},{role:'narrator' as const,text:reply}].slice(-12)});
 }
 const {message,proposal,path='prompt',brief=initialBrief,revision='',editing=false}=draft;
 const starter=draft.starter??TALES[0].id;
 const tale = TALES.find(item=>item.id===starter)??TALES[0];
 // Approving chooses (or, with World art on, paints) the world's pictures before it is handed to setup.
 const [artWork,setArtWork]=useState<'idle'|'choosing'|'painting'>('idle'),[artNote,setArtNote]=useState('');
 const version=useRef(0), requestRef=useRef<(text:string)=>Promise<{reply:string}|null>>(async()=>null);
 const heading=useRef<HTMLHeadingElement>(null),stage=useRef<HTMLElement>(null),prompt=useRef<HTMLTextAreaElement>(null);
 const shown=proposal??approved;
 const [soundHint,setSoundHint]=useState('');
 function sample(group?:SoundGroup){
  const [name,cue]=group?soundSamples[group]:['World','chest-open' as const];
  const choice=group?shown?.soundOverrides?.[group]??shown?.soundTheme:shown?.soundTheme;
  setSoundHint(sound.previewTheme(choice,cue)?`${name} · Local sample. Generated clips can vary.`:'Turn on game effects to hear the sample.');
 }
 function changeSound(value:string,group?:SoundGroup){
  if(!shown||busy)return;
  const next={...shown};
  if(group){
   const overrides={...next.soundOverrides};
   if(isWorldSoundTheme(value))overrides[group]=value;
   else delete overrides[group];
   if(Object.keys(overrides).length)next.soundOverrides=overrides;
   else delete next.soundOverrides;
  }else if(isWorldSoundTheme(value))next.soundTheme=value;
  else delete next.soundTheme;
  setSoundHint('');
  if(proposal)update({proposal:next});
  else onApprove(next,initialBrief);
 }
 const screen=shown?editing?'edit':'review':path;
 const focusKey=screen==='dialogue'&&draft.place?'trouble':screen;
 useEffect(()=>{heading.current?.focus({preventScroll:true});},[]);
 useEffect(()=>{
  if(screen==='edit'){
   prompt.current?.focus({preventScroll:true});
   prompt.current?.scrollIntoView({block:'nearest'});
  }else if(document.activeElement!==heading.current&&!document.querySelector('dialog[open]')){
   stage.current?.focus({preventScroll:true});
   stage.current?.scrollIntoView({block:'nearest'});
  }
 },[screen,focusKey]);
 useEffect(()=>{if(savedAI&&access)adoptLegacyAIUnlock(access.unlocked);},[access,savedAI]);

 const checkingAI=savedAI&&access===undefined;
 const aiBlocked=savedAI&&(!access?.unlocked||!access.configured?.adventures);
 const voiceAvailable=savedAI&&!aiBlocked&&!!access?.audioAvailable;
 const busy=creation.pending||artWork!=='idle';
 const paintArt=savedAI&&!aiBlocked&&!!access?.worldArtAvailable;
 const theme=themeForStory(shown??undefined);
 const preview=useWorldScene(shown??undefined,shown?.biome??'woodland','preview');
 const voiceStory=shown??(path==='atlas'?tale.story:null);
 const context=JSON.stringify({focus:'story',personality,temperament:profile.temperament,world:voiceStory?.world,synopsis:voiceStory?.synopsis.slice(0,400)});
 const live=useLiveNarrator({enabled:voiceAvailable,scope,narrator:profile,context,onRequest:text=>requestRef.current(text)});
 const liveActive=['connecting','listening','speaking'].includes(live.status);

 async function converse(text:string,fromVoice=false,reroll=false){
  const setting=fromVoice&&!shown&&path==='dialogue'?draft.place:'';
  const said=(setting?setting+'. '+text.trim():text.trim()).slice(0,WORLD_PROMPT_LIMIT);
  if(creation.pending||aiBlocked||artWork!=='idle')return null;
  if(asksGameMasterOrigin(said)){
   remember(said,GAME_MASTER_ORIGIN_REDIRECT);
   if(!shown&&path!=='prompt')creation.setError(GAME_MASTER_ORIGIN_REDIRECT);
   return {reply:GAME_MASTER_ORIGIN_REDIRECT};
  }
  const sent=version.current, current=reroll?null:fromVoice?voiceStory:shown,roll=nextRoll(draft.roll);
  const history=lines.slice(-4).filter(line=>line.role!=='player'||line.text!==brief).map(line=>({...line,text:line.text.slice(0,300)}));
  const common={enabled:savedAI,narrator:profile,traits:{personality:profile.personality},history};
  const result=current
   ? await creation.run({...common,action:'guide',prompt:brief,message:said,focus:'story',draftVersion:sent,story:current})
   : await creation.run({...common,action:'story',prompt:said,message:'',roll,history:[]});
  if(!result||version.current!==sent)return null;
  remember(said||'Surprise me.',result.reply);
  // Some guide replies acknowledge the request without returning a revised story.
  const audio=soundDirectionsFor(said);
  const story=result.story??result.guide?.proposal?.story??(current&&(audio.theme||Object.keys(audio.overrides).length)?current:undefined);
  setSoundHint('');
  if(story){
   const parsed=parseStory(story);
   if(!parsed){creation.setError('That world could not be read. Please try again.');return null;}
   if(reroll&&shown&&parsed.title===shown.title&&parsed.synopsis===shown.synopsis){
    creation.setError('That idea matched the last world. Roll again for a different one.');update({roll});return null;
   }
   const proposal=worldPresentation(parsed,said,current);
   // A manual override (including Original sounds) wins over stale text on a reroll.
   if(reroll&&shown){
    if(shown.soundTheme)proposal.soundTheme=shown.soundTheme;
    else delete proposal.soundTheme;
    if(shown.soundOverrides)proposal.soundOverrides=shown.soundOverrides;
    else delete proposal.soundOverrides;
   }
   update({proposal,brief:current?[brief,said].filter(Boolean).join(' ').slice(-WORLD_PROMPT_LIMIT):said,
    editing:false,revision:fromVoice||reroll?revision:'',...(!current?{roll}:{})});
  }
  if(!fromVoice&&!live.speakerMuted)void live.speak(result.reply);
  return {reply:result.reply};
 }
 useEffect(()=>{requestRef.current=text=>converse(text,true);});
 function changePath(next:WorldPath){
  if(busy)return;
  creation.setError('');
  update({path:next});
 }
 function addTwist(){
  creation.setError('');
  update({proposal:tale.story,brief:'',editing:true,revision:'',lines:[]});
 }
 async function approve(plan:StoryBlueprint,description:string){
  if(busy)return;
  const sent=++version.current;
  setArtWork(paintArt?'painting':'choosing');setArtNote('');
  const result=await requestWorldArt({brief:description,story:plan,personality,paint:paintArt,freshScene:!builtInTale(plan)}).catch(()=>null);
  setArtWork('idle');
  if(version.current!==sent)return;
  onApprove(result?{...plan,art:result.art}:plan,description);
  update({proposal:undefined,brief:undefined,editing:false,revision:'',path:'prompt'});
  // Keep any fallback notice readable. An ordinary acceptance needs only one click.
  if(result?.note)setArtNote(result.note);
  else leave(onContinue);
 }
 function leave(next:()=>void){version.current++;setArtWork('idle');creation.cancel();live.disconnect();next();}
 const lastReply=lines.filter(line=>line.role==='narrator').at(-1)?.text;
 const invite=lines.length>1?lastReply:shown?'What would you like to change?':'Give me a detail or two, and I’ll weave the tale.';
 const artHint=<div className="world-art-hint">
  {paintArt?proposal&&!builtInTale(proposal)?'New landscape first · up to four paintings.':'May use your allowance for up to four paintings.':'Uses existing artwork for free.'}
  {savedAI&&access?.configured?.worldArt&&controls.onAISettings?<button type="button" className="qs-link" onClick={controls.onAISettings} disabled={busy}>World art · {paintArt?'On':'Off'}</button>:null}
 </div>;
 const portrait=profile.guise?<GameMasterPortrait profile={profile} size={96}/>:<span className="gm-unformed" aria-hidden="true">✦</span>;
 const input=shown?revision:message;
 const composer=<form className="world-form" onSubmit={event=>{
  event.preventDefault();
  if(!shown||input.trim())void converse(input);
 }}>
  <textarea data-quest-action="" id="world-message" ref={prompt} aria-label={shown?'What would you change?':'Describe your world (optional)'}
   maxLength={WORLD_PROMPT_LIMIT} value={input} rows={3} readOnly={busy}
   onChange={event=>update(shown?{revision:event.target.value}:{message:event.target.value})}
   placeholder={shown?'Ask a question or describe what you’d like to change…':'A floating castle with thunder sound effects…'}
   onKeyDown={event=>{if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)){event.preventDefault();event.currentTarget.form?.requestSubmit();}}}/>
  {input.length>=WORLD_PROMPT_LIMIT-500?<p className="world-caption" role="status">{WORLD_PROMPT_LIMIT-input.length} characters left</p>:null}
  <div className="world-actions">
   {shown?<button className="world-link" type="button" disabled={busy} onClick={()=>{creation.setError('');update({editing:false});}}>Cancel</button>:
    <button className="world-link" type="button" disabled={busy} onClick={()=>changePath('atlas')}><BookOpen/>Browse starter worlds</button>}
   <RealmButton type="submit" variant="primary" disabled={busy||aiBlocked||!!shown&&!input.trim()}>
    <Sparkles size={17} aria-hidden="true"/>{shown?'Send message':message.trim()?'Create world':'Surprise me'}
   </RealmButton>
  </div>
 </form>;
 const status=artWork==='painting'?'Painting your world…':artWork==='choosing'?'Choosing artwork…':speaker+' is shaping your world…';
 const unavailable=aiBlocked&&!checkingAI&&(screen==='prompt'||screen==='dialogue'||editing);
 const feedback=creation.error||unavailable?<div className="world-alert">
  <p role="alert">{creation.error||'The storyteller is unavailable. Your draft is safe.'}</p>
  {savedAI?<button type="button" className="qs-link" onClick={()=>{creation.setError('');setSavedAI(false);}}>Use built-in storyteller</button>:null}
 </div>:null;
 const introduction=<div className="world-speaker">
  {portrait}
  <p className="world-reply" role="status">“{invite}”</p>
 </div>;
 return <main className={`realm qs world-creation${voiceAvailable?" with-voice":""}`} aria-labelledby="world-title">
  <div className="qs-scroll">
  <header className="qs-top"><h1 id="world-title" tabIndex={-1} ref={heading}>Create your world</h1>
   <QuestDraftTools {...controls} disabled={controls.disabled||artWork!=='idle'} onReset={all=>leave(()=>controls.onReset(all))}/>
   <QuestSteps {...navigation} busy={artWork!=='idle'} onGo={step=>{if(step!==1)leave(()=>navigation.onGo(step));}}/></header>
  <section ref={stage} tabIndex={-1} className={`world-stage world-${screen}`} data-busy={busy}
   aria-label={shown?'World preview, '+shown.title:screen==='atlas'?'Starter atlas':screen==='dialogue'?'Guided world creation':'World creation'}>
   {shown?<div className="world-preview-body" key={shown.title}>
    <WorldImage story={shown} painted={preview.painted} className={`world-preview-art${preview.painted?' painted':''}`} src={preview.src} alt=""/>
    <div className="world-stack">
     <p className="world-kicker">{shown.world} · {theme?.name??shown.biome}</p>
     <h2>{shown.title}</h2>
     <p className="world-synopsis">{shown.synopsis}</p>
     {shown.worldColor?<p className="world-art-source">Palette · {shown.worldColor}</p>:null}
     {editing?<>{introduction}{composer}</>:<>
      <div className="world-sound-choice">
       <label>Sound effects <select value={shown.soundTheme??''} disabled={busy} onChange={e=>changeSound(e.target.value)}>
        <option value="">Original sounds</option>
        {themeChoices}
       </select></label>
       <button type="button" className="world-link" disabled={busy} onClick={()=>sample()}><Volume2/>Preview sound</button>
      </div>
      <details className="world-cues">
       <summary>Customize individual sounds{shown.soundOverrides?` · ${Object.keys(shown.soundOverrides).length} changed`:''}</summary>
       {SOUND_GROUPS.map(group=><div key={group} className="world-sound-choice">
        <label>{soundSamples[group][0]}
         <select disabled={busy} value={shown.soundOverrides?.[group]??''} onChange={e=>changeSound(e.target.value,group)}>
          <option value="">Use world sound</option>{themeChoices}
         </select>
        </label>
        <button type="button" className="world-link" aria-label={`Preview ${soundSamples[group][0].toLowerCase()}`} disabled={busy} onClick={()=>sample(group)}><Volume2/></button>
       </div>)}
       <small>Try “Water drops for footsteps and thunder for attacks” in your world description.</small>
      </details>
      {soundHint?<p role="status" className="world-art-source">{soundHint}</p>:null}
      {proposal?artHint:null}
      <div className="world-actions">
       {proposal?<RealmButton data-quest-action="" variant="primary" disabled={busy} onClick={()=>void approve(proposal,brief)}>Accept world</RealmButton>:null}
       <button className="world-link" disabled={busy} onClick={()=>update({editing:true})}><Pencil/>Make changes</button>
       {!aiBlocked?<button className="world-link" disabled={busy} onClick={()=>void converse(brief,false,true)}><RefreshCw/>Regenerate</button>:null}
      </div>
      {!proposal&&shown.art?<p className="world-art-source">{worldArtSummary(shown.art)}</p>:null}
      {artNote&&!proposal?<p className="world-art-note" role="status">{artNote}</p>:null}
     </>}
     {feedback}
     <div className="world-details">
      <details>
       <summary>Places &amp; encounters</summary>
       <p>{shown.timeline}</p>
       {shown.landscape?<p>{shown.landscape}</p>:null}
       <ol>{shown.locations.map((place,index)=><li key={index}>{place}</li>)}</ol>
       <RequestedStructures structures={shown.structures}/>
       {shown.encounters?.length?<ul>{shown.encounters.map(entry=><li key={entry.chapter}>
        <strong>Chapter {entry.chapter}</strong>{entry.enemies.length?<p>{entry.enemies.map(enemy=>enemy.appearance?`${enemy.name} — ${enemy.appearance}`:enemy.name).join(' · ')}</p>:null}
        {entry.event?<p>{entry.event.name} · {entry.event.kind}. {entry.event.description}</p>:null}</li>)}</ul>:null}
       {shown.allowOptionalStructures===false?<p>Only the structures listed here will appear.</p>:null}
      </details>
      {theme?<details className="world-materials">
       <summary>Board art · {theme.name}</summary>
       <dl>{(['tree','wall','rock','chest'] as const).map(kind=><div key={kind}><dt>{kind}</dt><dd>{theme[kind]}</dd></div>)}</dl>
       <p>The board uses illustrated pieces when a custom painting is unavailable.</p>
      </details>:null}
      {lines.length>1?<details className="world-history"><summary>Conversation</summary><ol>{lines.map((entry,index)=><li key={index}><strong>{entry.role==='player'?'You':speaker}</strong><p>{entry.text}</p></li>)}</ol></details>:null}
     </div>
     {!editing?introduction:null}
    </div>
   </div>:<>
    {path==='atlas'?<StarterAtlas tale={tale} busy={busy} onPrompt={()=>changePath('prompt')} onPick={starter=>update({starter})}
     onTwist={addTwist} onChoose={()=>void approve(tale.story,'')} cost={artHint}/>:
     path==='dialogue'?<WorldDialogue speaker={speaker} portrait={portrait} place={draft.place} answer={draft.answer??''}
      onPlace={place=>{creation.setError('');update({place,answer:place?'':draft.place});}} onAnswer={answer=>update({answer})} onCreate={text=>void converse(text)}
      busy={busy} blocked={aiBlocked} onAtlas={()=>changePath('atlas')} onPrompt={()=>changePath('prompt')}/>:
     <>
      <div className="world-pan world-dawn" aria-hidden="true"/>
      <div className="world-stack">
       <h2>Where shall we begin?</h2>
       {composer}
       <div className="world-invite">
        {introduction}
        <button className="world-link" disabled={busy} onClick={()=>changePath('dialogue')}><MessageCircle/>Guide me</button>
       </div>
      </div>
     </>}
    {feedback}
   </>}
  </section>
  </div>
  {voiceAvailable?<div className="world-voice-tray">
   <div className="world-voice-controls">
    <div className="world-voice" role="group" aria-label="Voice controls">
     <button type="button" className="world-voice-button" onClick={()=>{live.setSpeakerMuted(!live.speakerMuted);if(!liveActive&&live.speakerMuted&&lastReply)void live.speak(lastReply);}} aria-pressed={!live.speakerMuted} aria-label={live.speakerMuted?`Unmute ${speaker}`:`Mute ${speaker}`}>{live.speakerMuted?<VolumeX size={17}/>:<Volume2 size={17}/>}</button>
     {liveActive?<><button type="button" className="world-voice-button" onClick={()=>void live.setMicMuted(!live.micMuted)} aria-pressed={!live.micMuted} aria-label={live.micMuted?'Unmute microphone':'Mute microphone'}>{live.micMuted?<MicOff size={17}/>:<Mic size={17}/>}</button>
      <button type="button" className="qs-link" onClick={live.disconnect}><PhoneOff size={14}/> {live.status==='connecting'?'Cancel connection':'End call'}</button></>
      :<button type="button" className="qs-link" onClick={()=>void live.connect()}>Talk to {speaker}</button>}
    </div>
    {live.error?<p role="status">{live.error}</p>:null}
   </div>
   {liveActive||live.transcript.length>0?<LiveTranscript lines={live.transcript} active={liveActive} onClear={live.clearTranscript}/>
    :<p className="world-voice-note">Voice uses your allowance. Calls send mic audio to OpenAI.</p>}
  </div>:null}
  <footer className="qs-footer"><RealmButton onClick={()=>leave(onBack)}>{navigation.camp?'Camp':'Back'}</RealmButton>
   {busy?<div className="world-progress" role="status">{status}
    {creation.pending?<button type="button" className="world-link" onClick={creation.cancel}>Cancel generation</button>:null}
   </div>:shown&&!editing?proposal?<button className="world-link" type="button" disabled={busy}
    onClick={()=>{version.current++;creation.setError('');update({brief:undefined,proposal:undefined,revision:'',lines:[]});setArtNote('');}}>
    <ArrowLeft/>{approved?'Keep original world':path==='atlas'?'Back to atlas':'Back to your idea'}
   </button>:<RealmButton variant="primary" disabled={busy} onClick={()=>leave(onContinue)}>{nextLabel}</RealmButton>:null}</footer>
 </main>;
}
