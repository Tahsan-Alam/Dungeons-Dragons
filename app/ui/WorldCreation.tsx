'use client';
import {themeForStory} from '../../game/world-theme';
import {WorldImage} from './WorldInk';
import {useEffect,useRef,useState} from 'react';
import {Mic,MicOff,PhoneOff,Volume2,VolumeX} from 'lucide-react';
import {parseStory,worldPresentation,WORLD_PROMPT_LIMIT,type StoryBlueprint,type NarratorProfile} from '../../game/creation';
import {asksGameMasterOrigin,GAME_MASTER_ORIGIN_REDIRECT,GAME_MASTER_TITLE,GAME_MASTER_PERSONALITIES,gameMasterName,type GameMasterPersonality} from '../../game/game-master';
import {INSPIRATIONS,nextRoll} from '../../game/creator-rolls';
import {GameMasterPortrait} from './GameMasterArt';
import {SCENE_FOR_BIOME,TALES} from '../../game/presets';
import {requestWorldArt,useWorldScene,worldArtSummary} from './world-art-view';
import {useCreation} from './useCreation';
import {useLiveNarrator} from './useLiveNarrator';
import {adoptLegacyAIUnlock,useAIPreference} from './ai-preferences';
import LiveTranscript from './LiveTranscript';
import RequestedStructures from './RequestedStructures';
import QuestDraftTools,{type DraftControls} from './QuestDraftTools';
import {RealmButton,QuestSteps,type QuestNavigation} from './RealmKit';
import './world-creation.css';

type Line={role:'player'|'narrator';text:string};
export type WorldDraft={message:string;starter?:string;lines?:Line[];proposal?:StoryBlueprint;brief?:string;proposalKind?:'AI proposal'|'Built-in proposal'|'Starter world';roll?:number};
export function restoreWorldDraft(raw:unknown):WorldDraft{
 if(!raw||typeof raw!=='object')return {message:''};
 const d=raw as Partial<WorldDraft>;
 const lines=Array.isArray(d.lines)?d.lines.slice(-12).filter(line=>line&&(line.role==='player'||line.role==='narrator')&&typeof line.text==='string')
  .map(line=>({role:line.role,text:line.text.slice(0,Math.max(WORLD_PROMPT_LIMIT,2000))})):undefined;
 return {lines,starter:TALES.find(tale=>tale.id===d.starter)?.id,message:typeof d.message==='string'?d.message.slice(0,WORLD_PROMPT_LIMIT):'',
  brief:typeof d.brief==='string'?d.brief.slice(0,WORLD_PROMPT_LIMIT):undefined,
  proposal:parseStory(d.proposal)??undefined,
  proposalKind:d.proposalKind==='AI proposal'||d.proposalKind==='Starter world'?d.proposalKind:'Built-in proposal',
  roll:typeof d.roll==='number'&&Number.isInteger(d.roll)&&INSPIRATIONS[d.roll]?d.roll:undefined};
}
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
 const {message,proposal,proposalKind,brief=initialBrief}=draft;
 const starter=draft.starter??TALES[0].id;
 const latestMessage=useRef(message);
 const tale = TALES.find(item=>item.id===starter)??TALES[0];
 // Approving chooses (or, with World art on, paints) the world's pictures before it is handed to setup.
 const [artWork,setArtWork]=useState<'idle'|'choosing'|'painting'>('idle'),[artNote,setArtNote]=useState('');
 const version=useRef(0), requestRef=useRef<(text:string)=>Promise<{reply:string}|null>>(async()=>null);
 const heading=useRef<HTMLHeadingElement>(null),review=useRef<HTMLElement>(null),prompt=useRef<HTMLTextAreaElement>(null);
 const showPreview=useRef(false);
 function reviewWorld(){
  review.current?.focus({preventScroll:true});
  review.current?.scrollIntoView({block:'start'});
 }
 function revise(){
  prompt.current?.focus({preventScroll:true});
  prompt.current?.scrollIntoView({block:'center'});
 }
 useEffect(()=>{
  if(!proposal||!showPreview.current)return;
  showPreview.current=false;
  reviewWorld();
 },[proposal]);
 useEffect(()=>{heading.current?.focus({preventScroll:true});},[]);
 useEffect(()=>{if(savedAI&&access)adoptLegacyAIUnlock(access.unlocked);},[access,savedAI]);

 const checkingAI=savedAI&&access===undefined;
 const aiBlocked=savedAI&&(!access?.unlocked||!access.configured?.adventures);
 const voiceAvailable=savedAI&&!aiBlocked&&!!access?.audioAvailable;
 const shown=proposal??approved,paintArt=savedAI&&!aiBlocked&&!!access?.worldArtAvailable;
 const theme=themeForStory(shown??undefined);
 const preview=useWorldScene(shown??undefined,shown?.biome??'woodland','preview');
 const context=JSON.stringify({focus:'story',personality,world:shown?.world,synopsis:shown?.synopsis.slice(0,400)});
 const live=useLiveNarrator({enabled:voiceAvailable,scope,narrator:profile,context,onRequest:text=>requestRef.current(text)});
 const liveActive=['connecting','listening','speaking'].includes(live.status);

 async function converse(text:string,fromVoice=false,reroll=false){
  const said=text.trim().slice(0,WORLD_PROMPT_LIMIT);
  if(creation.pending||aiBlocked||artWork!=='idle')return null;
  if(asksGameMasterOrigin(said)){
   remember(said,GAME_MASTER_ORIGIN_REDIRECT);
   return {reply:GAME_MASTER_ORIGIN_REDIRECT};
  }
  const sent=version.current, current=reroll?null:proposal??approved,roll=nextRoll(draft.roll);
  const history=lines.slice(-4).filter(line=>line.role!=='player'||line.text!==brief).map(line=>({...line,text:line.text.slice(0,300)}));
  const common={enabled:savedAI,narrator:profile,traits:{personality:profile.personality},history};
  const result=current
   ? await creation.run({...common,action:'guide',prompt:brief,message:said,focus:'story',draftVersion:sent,story:current})
   : await creation.run({...common,action:'story',prompt:said,message:'',roll,history:[]});
  if(!result||version.current!==sent)return null;
  remember(said||'Surprise me.',result.reply);
  const story=result.story??result.guide?.proposal?.story;
  if(story){
   // A conversation can reply while the player is already typing the next message.
   showPreview.current=!fromVoice&&(reroll||prompt.current?.value===text)&&!document.querySelector('dialog[open]');
   const parsed=parseStory(story);
   if(!parsed){creation.setError('That world could not be read. Please try again.');return null;}
   if(reroll&&shown&&parsed.title===shown.title&&parsed.synopsis===shown.synopsis){
    creation.setError('That idea matched the last world. Roll again for a different one.');update({roll});return null;
   }
   update({proposalKind:result.source==='openai'?'AI proposal':'Built-in proposal',proposal:worldPresentation(parsed,said,current),brief:current?[brief,said].filter(Boolean).join(' ').slice(-WORLD_PROMPT_LIMIT):said,...(!current?{roll}:{})});
  }
  if(!fromVoice&&!live.speakerMuted)void live.speak(result.reply);
  return {reply:result.reply};
 }
 useEffect(()=>{requestRef.current=text=>converse(text,true);});
 async function send(){
  const sent=message;
  if(shown&&!sent.trim())return;
  if(await converse(sent)&&latestMessage.current===sent){latestMessage.current='';update({message:''});}
 }
 function previewStarter(){
  version.current++;showPreview.current=true;creation.setError('');
  update({proposalKind:'Starter world',proposal:tale.story,brief:''});
 }
 async function approve(){
  if(!proposal||artWork!=='idle')return;
  const sent=++version.current,plan=proposal;
  setArtWork(paintArt?'painting':'choosing');setArtNote('');
  const result=await requestWorldArt({brief,story:plan,personality,paint:paintArt}).catch(()=>null);
  setArtWork('idle');
  if(version.current!==sent)return;
  onApprove(result?{...plan,art:result.art}:plan,brief);
  setArtNote(result?.note??'');
  update({proposal:undefined,brief:undefined});
 }
 function leave(next:()=>void){version.current++;setArtWork('idle');creation.cancel();live.disconnect();next();}
 const lastReply=lines.filter(line=>line.role==='narrator').at(-1)?.text;
 return <main className={`realm qs world-creation${voiceAvailable?" with-voice":""}`} aria-labelledby="world-title">
  <div className="qs-scroll">
  <header className="qs-top"><h1 id="world-title" tabIndex={-1} ref={heading}>Create your world</h1>
   <QuestDraftTools {...controls} disabled={controls.disabled||artWork!=='idle'} onReset={all=>leave(()=>controls.onReset(all))}/>
   <QuestSteps {...navigation} busy={artWork!=='idle'} onGo={step=>{if(step!==1)leave(()=>navigation.onGo(step));}}/></header>
  <div className="world-columns">
   <section className="realm-panel world-conversation" aria-label="World prompt and conversation">
    <div className="world-speaker">{profile.guise?<GameMasterPortrait profile={profile} size={56}/>:<span className="gm-unformed" aria-hidden="true">✦</span>}<div><strong>{speaker}</strong>{speaker!==GAME_MASTER_TITLE?<span>{GAME_MASTER_TITLE}</span>:null}{profile.guise?<span>{GAME_MASTER_PERSONALITIES[personality].label}</span>:null}</div></div>
    <p className="world-reply" role="status">{creation.pending?`${speaker} is shaping your world…`:lastReply}</p>
    <form className="world-form" onSubmit={event=>{event.preventDefault();void send();}}>
     <label htmlFor="world-message">{shown?'What would you change?':'Describe your world (optional)'}</label>
     <textarea ref={prompt} id="world-message" maxLength={WORLD_PROMPT_LIMIT} value={message} rows={4} onChange={e=>{latestMessage.current=e.target.value;update({message:e.target.value});}}
      placeholder={shown?'Ask a question or describe a change to the draft.':'A sudden storm traps us in a coastal city guarded by glass wolves…'}
      onKeyDown={e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();void send();}}}/>
     {checkingAI?null:aiBlocked?<p role="status">The storyteller is unavailable. Your message is still here.</p>
      :creation.error?<p role="alert">{creation.error}</p>:null}
     <div className="world-actions"><RealmButton type="submit" variant="primary" disabled={creation.pending||aiBlocked||artWork!=='idle'||!!shown&&!message.trim()}>{shown?'Send message':!message.trim()?'Surprise me':'Create world'}</RealmButton>
      {creation.pending?<button type="button" className="qs-link" onClick={creation.cancel}>Cancel</button>:null}
      {savedAI&&!checkingAI&&!creation.pending&&(aiBlocked||creation.error)?<button type="button" className="qs-link" onClick={()=>{creation.setError('');setSavedAI(false);}}>Use built-in storyteller</button>:null}
     </div>
    </form>
    {lines.length>1?<details className="world-history"><summary>Conversation</summary><ol>{lines.map((entry,index)=><li key={index}><strong>{entry.role==='player'?'You':speaker}</strong><p>{entry.text}</p></li>)}</ol></details>:null}
   </section>
   <section ref={review} tabIndex={-1} className="realm-panel world-review" aria-label={shown?`World preview, ${shown.title}`:'World preview'}>
    {shown?<><WorldImage story={shown} painted={preview.painted} className={`world-preview-art${preview.painted?' painted':''}`} src={preview.src} alt=""/>
     <div className="world-preview-body">
      <p className="realm-eyebrow">{proposal?proposalKind:'Approved world'} · {theme?.name??shown.biome}</p>
      <h2>{shown.title}</h2><p>{shown.world} · {shown.timeline}</p><p>{shown.synopsis}</p>
      {shown.landscape?<p>{shown.landscape}</p>:null}
      {theme?<details className="world-materials">
       <summary>Board art · {theme.name}</summary>
       <dl>{(['tree','wall','rock','chest'] as const).map(kind=><div key={kind}><dt>{kind}</dt><dd>{theme[kind]}</dd></div>)}</dl>
       <p>These are the planned materials. The board uses illustrated pieces when a custom painting is unavailable.</p>
      </details>:null}
      {shown.worldColor||shown.soundTheme?<p className="world-art-source">{[shown.worldColor&&`Palette · ${shown.worldColor}`,shown.soundTheme&&`Sounds · ${shown.soundTheme}`].filter(Boolean).join('  /  ')}</p>:null}
      <h3>Places</h3><ol>{shown.locations.map((place,index)=><li key={index}>{place}</li>)}</ol>
      <RequestedStructures structures={shown.structures}/>
      {shown.encounters?.length?<><h3>Encounters</h3><ul>{shown.encounters.map(entry=><li key={entry.chapter}>
       <strong>Chapter {entry.chapter}</strong>{entry.enemies.length?<p>{entry.enemies.map(enemy=>enemy.appearance?`${enemy.name} — ${enemy.appearance}`:enemy.name).join(' · ')}</p>:null}
       {entry.event?<p>{entry.event.name} · {entry.event.kind}. {entry.event.description}</p>:null}</li>)}</ul></>:null}
      {shown.allowOptionalStructures===false?<p>Only the structures listed here will appear.</p>:null}
      {!proposal&&shown.art?<p className="world-art-source">{worldArtSummary(shown.art)}</p>:null}
      {artNote&&!proposal?<p className="world-art-note" role="status">{artNote}</p>:null}
      {proposal?<><div className="world-actions"><RealmButton variant="primary" disabled={creation.pending||artWork!=='idle'} onClick={()=>void approve()}>{artWork==='painting'?'Painting your world…':artWork==='choosing'?'Choosing art…':'Approve world'}</RealmButton>
       <RealmButton disabled={creation.pending||artWork!=='idle'} onClick={revise}>Revise</RealmButton>
       <button type="button" className="qs-link" disabled={creation.pending||artWork!=='idle'} onClick={()=>{version.current++;update({brief:undefined,proposal:undefined});setArtNote('');revise();}}>Discard proposal</button></div>
       <p className="world-art-hint">{paintArt?'Approval can use your allowance for up to four new paintings.':theme?'Themed board included. No painting costs.':'Matching existing artwork is free.'}
        {savedAI&&access?.configured?.worldArt&&controls.onAISettings?<>{' '}<button type="button" className="qs-link" onClick={controls.onAISettings} disabled={artWork!=='idle'}>World art · {paintArt?'On':'Off'}</button></>:null}
       </p></>:null}
      {!aiBlocked?<button type="button" className="qs-link world-reroll" disabled={creation.pending||artWork!=='idle'} onClick={()=>void converse(brief,false,true)}>Reroll world</button>:null}
     </div></>:<><img className="world-preview-art" src={SCENE_FOR_BIOME[tale.biome].scene} alt=""/><div className="world-preview-body">
      <h2>Start with a tale</h2><p>Prefer a ready-made world? Pick one to explore or revise.</p>
      <label className="world-starter">Starter worlds<select value={starter} onChange={event=>update({starter:event.target.value})}>{TALES.map(tale=><option key={tale.id} value={tale.id}>{tale.title}</option>)}</select></label>
      <RealmButton disabled={creation.pending} onClick={previewStarter}>Preview starter world</RealmButton>
     </div></>}
   </section>
  </div>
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
    :<p className="world-voice-note">Voice uses the shared allowance. Calls send microphone audio to OpenAI.</p>}
  </div>:null}
  <footer className="qs-footer"><RealmButton onClick={()=>leave(onBack)}>Back</RealmButton>
   {proposal?<RealmButton onClick={reviewWorld}>Review world</RealmButton>
    :<RealmButton variant="primary" disabled={!approved||creation.pending||artWork!=='idle'} onClick={()=>leave(onContinue)}>{nextLabel}</RealmButton>}</footer>
 </main>;
}
