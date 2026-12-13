'use client';
import {useEffect,useRef,useState} from 'react';
import {Mic,MicOff,PhoneOff,Volume2,VolumeX} from 'lucide-react';
import {parseStory,WORLD_PROMPT_LIMIT,type StoryBlueprint} from '../../game/creation';
import {asksGameMasterOrigin,GAME_MASTER_ORIGIN_REDIRECT,GAME_MASTER_ART,GAME_MASTER_ART_DESCRIPTION,GAME_MASTER_TITLE,GAME_MASTER_PERSONALITIES,gameMasterName,gameMasterProfile,type GameMasterPersonality} from '../../game/game-master';
import {TALES} from '../../game/presets';
import {requestWorldArt,useWorldScene,worldArtSummary} from './world-art-view';
import {useCreation} from './useCreation';
import {useLiveNarrator} from './useLiveNarrator';
import {adoptLegacyAIUnlock,useAIPreference,useAIAvailability} from './ai-preferences';
import LiveTranscript from './LiveTranscript';
import RequestedStructures from './RequestedStructures';
import {RealmButton,RealmTools,QuestSteps} from './RealmKit';
import './world-creation.css';

type Line={role:'player'|'narrator';text:string};
type Props={scope:string;name:string;personality:GameMasterPersonality;initialBrief:string;approved:StoryBlueprint|null;onApprove:(story:StoryBlueprint,brief:string)=>void;onBack:()=>void;onContinue:()=>void;onAISettings?:()=>void};

export default function WorldCreation({scope,name,personality,initialBrief,approved,onApprove,onBack,onContinue,onAISettings}:Props){
 const [savedAI,setSavedAI]=useAIPreference();
 const access=useAIAvailability(savedAI);
 const creation=useCreation(scope), profile=gameMasterProfile(personality,name);
 const speaker=gameMasterName(profile)??GAME_MASTER_TITLE;
 const [lines,setLines]=useState<Line[]>([{role:'narrator',text:GAME_MASTER_PERSONALITIES[personality].greeting}]);
 const [message,setMessage]=useState(''),[brief,setBrief]=useState(initialBrief),[starter,setStarter]=useState(TALES[0].id);
 const [proposalKind,setProposalKind]=useState<'AI proposal'|'Built-in proposal'|'Starter world'>('Starter world');
 const [proposal,setProposal]=useState<StoryBlueprint|null>(null);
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
 useEffect(()=>{if(access)adoptLegacyAIUnlock(access.unlocked);},[access]);

 const checkingAI=savedAI&&access===undefined;
 const aiBlocked=savedAI&&(!access?.unlocked||!access.configured?.adventures);
 const voiceAvailable=savedAI&&!aiBlocked&&!!access?.audioAvailable;
 const shown=proposal??approved,paintArt=!!access?.worldArtAvailable;
 const preview=useWorldScene(shown??undefined,shown?.biome??'woodland','preview');
 const context=JSON.stringify({focus:'story',personality,world:shown?.world,synopsis:shown?.synopsis.slice(0,400)});
 const live=useLiveNarrator({enabled:voiceAvailable,scope,narrator:profile,context,onRequest:text=>requestRef.current(text)});
 const liveActive=['connecting','listening','speaking'].includes(live.status);

 async function converse(text:string,fromVoice=false){
  const said=text.trim().slice(0,WORLD_PROMPT_LIMIT);
  if(!said||creation.pending||aiBlocked||artWork!=='idle')return null;
  if(asksGameMasterOrigin(said)){
   setLines(previous=>[...previous,{role:'player' as const,text:said},{role:'narrator' as const,text:GAME_MASTER_ORIGIN_REDIRECT}].slice(-12));
   return {reply:GAME_MASTER_ORIGIN_REDIRECT};
  }
  const sent=version.current, current=proposal??approved;
  const history=lines.slice(-4).filter(line=>line.role!=='player'||line.text!==brief).map(line=>({...line,text:line.text.slice(0,300)}));
  const common={enabled:savedAI,narrator:profile,traits:{personality:profile.personality},history};
  const result=current
   ? await creation.run({...common,action:'guide',prompt:brief,message:said,focus:'story',draftVersion:sent,story:current})
   : await creation.run({...common,action:'story',prompt:said,message:''});
  if(!result||version.current!==sent)return null;
  if(!current)setBrief(said);
  setLines(previous=>[...previous,{role:'player' as const,text:said},{role:'narrator' as const,text:result.reply}].slice(-12));
  const draft=result.story??result.guide?.proposal?.story;
  if(draft){
   // A conversation can reply while the player is already typing the next message.
   showPreview.current=!fromVoice&&prompt.current?.value===text&&!document.querySelector('dialog[open]');
   setProposalKind(result.source==='openai'?'AI proposal':'Built-in proposal');setProposal(parseStory(draft));
  }
  if(!fromVoice&&!live.speakerMuted)void live.speak(result.reply);
  return {reply:result.reply};
 }
 useEffect(()=>{requestRef.current=text=>converse(text,true);});
 async function send(){const sent=message;if(await converse(sent))setMessage(current=>current===sent?'':current);}
 function previewStarter(){
  const tale=TALES.find(candidate=>candidate.id===starter);
  if(tale){version.current++;showPreview.current=true;creation.setError('');setProposalKind('Starter world');setProposal(tale.story);setBrief('');}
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
  setProposal(null);
 }
 function leave(next:()=>void){version.current++;setArtWork('idle');creation.cancel();live.disconnect();next();}
 const lastReply=lines.filter(line=>line.role==='narrator').at(-1)?.text;
 return <main className={`realm qs world-creation${voiceAvailable?" with-voice":""}`} aria-labelledby="world-title">
  <div className="qs-scroll">
  <header className="qs-top"><h1 id="world-title" tabIndex={-1} ref={heading}>Create your world</h1><div className="qs-top-end"><RealmTools/><QuestSteps current={1}/></div></header>
  <div className="world-columns">
   <section className="realm-panel world-conversation" aria-label="World prompt and conversation">
    <div className="world-speaker"><img src={GAME_MASTER_ART} alt={GAME_MASTER_ART_DESCRIPTION}/><div><strong>{speaker}</strong>{speaker!==GAME_MASTER_TITLE?<span>{GAME_MASTER_TITLE}</span>:null}<span>{GAME_MASTER_PERSONALITIES[personality].label} · {checkingAI?'Checking AI…':aiBlocked?'AI unavailable':savedAI?'AI storyteller':'Built-in storyteller'}</span></div></div>
    <p className="world-reply" role="status">{creation.pending?`${speaker} is shaping your world…`:lastReply}</p>
    <form className="world-form" onSubmit={event=>{event.preventDefault();void send();}}>
     <label htmlFor="world-message">{shown?'What would you change?':'Describe the world you want to play in'}</label>
     <textarea ref={prompt} id="world-message" maxLength={WORLD_PROMPT_LIMIT} value={message} rows={5} onChange={e=>setMessage(e.target.value)}
      placeholder={shown?'Ask a question or describe a change to the draft.':'A coastal city named Veyra. Chapter 1 has a tower called the Bellhouse. Monsters: glass wolves. Event: a sudden storm.'}
      onKeyDown={e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();void send();}}}/>
     {checkingAI?null:aiBlocked?<p role="status">AI adventures are unavailable here. Use the built-in storyteller or check AI Features. Your message stays here.</p>
      :creation.error?<p role="alert">{creation.error}</p>:null}
     <div className="world-actions"><RealmButton type="submit" variant="primary" disabled={creation.pending||aiBlocked||artWork!=='idle'||!message.trim()}>{shown?'Send message':'Create world'}</RealmButton>
      {creation.pending?<button type="button" className="qs-link" onClick={creation.cancel}>Cancel</button>:null}
      {savedAI&&!checkingAI&&!creation.pending&&(aiBlocked||creation.error)?<button type="button" className="qs-link" onClick={()=>{creation.setError('');setSavedAI(false);}}>Use built-in storyteller</button>:null}
      {!creation.pending&&onAISettings?<button type="button" className="qs-link" onClick={onAISettings}>AI Features</button>:null}
     </div>
    </form>
    {lines.length>1?<details className="world-history"><summary>Conversation</summary><ol>{lines.map((entry,index)=><li key={index}><strong>{entry.role==='player'?'You':speaker}</strong><p>{entry.text}</p></li>)}</ol></details>:null}
   </section>
   <section ref={review} tabIndex={-1} className="realm-panel world-review" aria-label={shown?`World preview, ${shown.title}`:'World preview'}>
    {shown?<><img className={`world-preview-art${preview.painted?' painted':''}`} src={preview.src} alt=""/>
     <div className="world-preview-body">
      <p className="realm-eyebrow">{proposal?proposalKind:'Approved world'} · {shown.biome}</p>
      <h2>{shown.title}</h2><p>{shown.world} · {shown.timeline}</p><p>{shown.synopsis}</p>
      <h3>Places</h3><ol>{shown.locations.map((place,index)=><li key={index}>{place}</li>)}</ol>
      <RequestedStructures structures={shown.structures}/>
      {shown.encounters?.length?<><h3>Encounters</h3><ul>{shown.encounters.map(entry=><li key={entry.chapter}>
       <strong>Chapter {entry.chapter}</strong>{entry.enemies.length?<p>{entry.enemies.map(enemy=>enemy.name).join(' · ')}</p>:null}
       {entry.event?<p>{entry.event.name} · {entry.event.kind}. {entry.event.description}</p>:null}</li>)}</ul></>:null}
      {shown.allowOptionalStructures===false?<p>Only the structures listed here will appear.</p>:null}
      {!proposal&&shown.art?<p className="world-art-source">{worldArtSummary(shown.art)}</p>:null}
      {artNote&&!proposal?<p className="world-art-note" role="status">{artNote}</p>:null}
      {proposal?<><div className="world-actions"><RealmButton variant="primary" disabled={creation.pending||artWork!=='idle'} onClick={()=>void approve()}>{artWork==='painting'?'Painting your world…':artWork==='choosing'?'Choosing art…':'Approve world'}</RealmButton>
       <RealmButton disabled={creation.pending||artWork!=='idle'} onClick={revise}>Revise</RealmButton>
       <button type="button" className="qs-link" disabled={creation.pending||artWork!=='idle'} onClick={()=>{version.current++;setBrief(initialBrief);setProposal(null);setArtNote('');revise();}}>Discard proposal</button></div>
       <p className="world-art-hint">{paintArt?'Approving can use the shared allowance to paint new scenes and creatures.':'On approval, the server matches your brief and world to existing art for free.'}</p></>:null}
     </div></>:<div className="world-preview-body">
      <h2>World preview</h2><p>Your world appears here for review. The Game Master uses the closest available boards and creatures.</p>
      <label className="world-starter">Starter worlds<select value={starter} onChange={event=>setStarter(event.target.value as typeof starter)}>{TALES.map(tale=><option key={tale.id} value={tale.id}>{tale.title}</option>)}</select></label>
      <RealmButton disabled={creation.pending} onClick={previewStarter}>Preview starter world</RealmButton>
     </div>}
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
  <footer className="qs-footer"><RealmButton onClick={()=>leave(onBack)}><span>Back<span className="qs-back-detail"> to personality</span></span></RealmButton>
   {proposal?<RealmButton onClick={reviewWorld}>Review world</RealmButton>
    :<RealmButton variant="primary" disabled={!approved||creation.pending||artWork!=='idle'} onClick={()=>leave(onContinue)}>Continue to hero</RealmButton>}</footer>
 </main>;
}
