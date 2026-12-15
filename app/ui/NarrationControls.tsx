'use client';
import {useEffect,useEffectEvent,useRef,useState} from 'react';
import type {GameState,RoomView,Session} from '../../game/types';
import {currentNarration,savedReading} from '../../game/ai';
import {gameMasterDisposition,gameMasterName} from '../../game/game-master';
import {masterVoice} from '../../game/master-voice';
import {Icon} from './Art';
import {Pause,Play,Square} from 'lucide-react';
import {requestReading} from './ask-game-master';
import {useAIAvailability} from './ai-preferences';
import {sound} from './sound/engine';
import type {useAudio} from './useAudio';

type State='idle'|'loading'|'playing'|'paused'|'ready'|'blocked'|'unavailable'|'fallback';
type Props={game:GameState|null;room:RoomView|null;session:Session|null;audio:ReturnType<typeof useAudio>};

/** One reader for the sound menu, chapter, ending and Ask dialogs. Enabling
 * paid playback is an explicit choice for this table, never a stored default. */
export function useNarration({game,room,session,audio}:Props){
 const record=game&&savedReading(game);
 const caption=game?currentNarration(game):'';
 const profile=game?.options.creation?.narrator;
 const personality=masterVoice(profile,game?.options.narratorPrompt)??gameMasterDisposition(profile)??null;
 const name=gameMasterName(profile)??'Storyteller';
 const scope=game?.options.aiEnabled&&!game.options.builtInOnly&&room&&session&&session.code===room.code
  ?room.code+':'+session.playerId:'';
 const access=useAIAvailability(!!scope);
 const host=!!session&&room?.hostId===session.playerId;
 const available=!!(scope&&access?.audioAvailable&&access.configured?.speech);
 const key=scope&&record&&record.caption===caption&&caption.length<=600&&room?.game&&
  savedReading(room.game)?.eventId===record.eventId?[scope,record.eventId,personality,caption].join(':'):'';
 const {voiceVolume:volume,speechRate:rate}=audio.preferences;
 const [enabledFor,setEnabledFor]=useState('');
 const [status,setStatus]=useState<State>('idle');
 const lineId=available&&volume>0?key:'';
 const [lastLine,setLastLine]=useState(lineId);
 if(lastLine!==lineId){setLastLine(lineId);setStatus('idle');}
 const pending=useRef<AbortController|null>(null),player=useRef<HTMLAudioElement|null>(null);
 const cached=useRef<{key:string;clip:string}|null>(null);
 const automatic=!!enabledFor&&enabledFor===scope&&available;
 const paused=status==='paused'||audio.paused;
 const reading=status==='playing'||status==='paused'||status==='loading';
 const speaking=audio.speaking||status==='playing';
 const muted=volume===0;
 const canRead=!!(available&&key&&!muted);
 const lastAttempt=useRef('');
 // A fresh visit, a revoked feature, or leaving the table ends opt-in.
 if(enabledFor&&!automatic)setEnabledFor('');

 function stop(){
  pending.current?.abort();pending.current=null;
  if(player.current){player.current.onended=null;player.current.onerror=null;player.current.pause();player.current=null;}
 }
 function cancel(){
  stop();
  audio.stopSpeech();
  setStatus('idle');
 }
 function device(line:string){
  cancel();
  audio.readCaption(line,personality);
 }
 async function read(fallback:boolean){
  if(!session||!room||!canRead)return;
  cancel();
  const controller=new AbortController();
  pending.current=controller;
  function failed(){
   if(controller.signal.aborted)return;
   stop();
   if(fallback&&audio.available){
    audio.readCaption(caption,personality);
    setStatus('fallback');
   }else setStatus('unavailable');
  }
  try{
   let clip=cached.current?.key===key?cached.current.clip:null;
   if(!clip){
    setStatus('loading');
    clip=await requestReading(session,room.version,controller.signal);
    if(controller.signal.aborted)return;
    if(!clip){failed();return;}
    cached.current={key,clip};
   }
   const output=new Audio(clip);
   player.current=output;
   output.volume=volume;output.playbackRate=rate;
   output.onended=()=>{if(player.current===output)setStatus('ready');};
   output.onerror=failed;
   await output.play();
   if(!controller.signal.aborted)setStatus('playing');
  }catch(error){
   if(controller.signal.aborted)return;
   // Keep the clip for a user gesture without charging again.
   if(player.current&&error instanceof DOMException&&error.name==='NotAllowedError')setStatus('blocked');
   else failed();
  }
 }
 useEffect(()=>{
  lastAttempt.current='';
  if(!scope)cached.current=null;
  return ()=>stop();
 },[key,available,muted,scope]);
 const autoRead=useEffectEvent(()=>{
  if(!automatic||!canRead||lastAttempt.current===key)return;
  lastAttempt.current=key;
  void read(true);
 });
 useEffect(()=>{autoRead();},[automatic,canRead,key]);
 useEffect(()=>{
  if(player.current){player.current.volume=volume;player.current.playbackRate=rate;}
 },[rate,volume,status]);
 useEffect(()=>{sound.duck(speaking);},[speaking]);
 const repliesMuted=audio.preferences.muteReplies;
 function toggleReplies(){
  if(!repliesMuted)cancel();
  audio.setMuteReplies(!repliesMuted);
 }
 // Table answers always use device speech, even if a chapter recording has been enabled.
 function readReplies(text:string){
  if(!repliesMuted&&!muted&&!paused&&audio.available)device(text);
 }
 function pause(){
  const current=player.current;
  if(current&&status==='playing'){current.pause();setStatus('paused')}
  else if(current&&status==='paused'){
   void current.play().then(()=>{if(player.current===current)setStatus('playing')})
    .catch(()=>{if(player.current===current)setStatus('blocked')});
  }else audio.togglePause();
 }
 function toggleDevice(){
  cancel();setEnabledFor('');audio.toggleVoice();
 }
 function toggleAI(){
  cancel();
  if(audio.voice)audio.toggleVoice();
  lastAttempt.current='';
  setEnabledFor(automatic?'':scope);
 }
 const note=muted?'Voice volume is muted.':status==='loading'?'Preparing voice…':status==='blocked'?'Tap Play voice to listen.':
  status==='fallback'?'Recording unavailable. Using the device voice for this passage.':
  status==='unavailable'?'Recording unavailable. Try the device voice.':
  automatic&&!key?'Waiting for the next chapter.':status==='playing'?'Playing narration…':status==='paused'?'Narration paused.':'';
 function listen(line:string){
  if(automatic&&canRead&&line===caption){
   if(reading)cancel();
   else void read(true);
  }else device(line);
 }
 const transport=(speaking||paused||status==='loading')?<span className="gm-transport">
  {status!=='loading'?<button type="button" aria-label={paused?'Resume Game Master':'Pause Game Master'} title={paused?'Resume':'Pause'} onClick={pause}>{paused?<Play size={15}/>:<Pause size={15}/>}</button>:null}
  <button type="button" aria-label="Stop Game Master" title="Stop" onClick={cancel}><Square size={14}/></button>
 </span>:null;
 const chatControls=audio.available?<div className="gm-chat-voice">
  <button type="button" aria-label={repliesMuted?'Unmute Game Master replies':'Mute Game Master replies'} title={repliesMuted?'Unmute replies on this device':'Mute replies on this device'} onClick={toggleReplies}><Icon name={repliesMuted||muted?'mute':'sound'} size={17}/></button>
  <input aria-label="Game Master volume" title="Voice volume on this device" type="range" min={0} max={100} value={Math.round(volume*100)} onChange={e=>audio.setVoiceVolume(Number(e.target.value)/100)}/>
  {transport}
 </div>:transport;
 const controls=<>
  {available?<label><input type="checkbox" checked={automatic} disabled={muted&&!automatic} onChange={toggleAI}/>{name}’s voice · OpenAI</label>:null}
  <label><input type="checkbox" checked={audio.voice} disabled={!audio.available||muted&&!audio.voice} onChange={toggleDevice}/>Device voice</label>
  <label><input type="checkbox" checked={audio.available&&!repliesMuted} disabled={!audio.available} onChange={toggleReplies}/>Read chat replies aloud</label>
  {transport}
  <small className="ph-voice-note">{available?
   (host?'OpenAI reads story passages using the shared allowance.':'Play the host’s saved recordings.')+(audio.available?' Device voice is the fallback.':''):
   scope&&access===undefined?'Checking voice availability…':scope?'OpenAI voice unavailable. Check AI Features in Settings.':'This quest uses device narration.'}</small>
  {note?<small className="ph-voice-note" role="status">{note}</small>:null}
  {canRead&&(status==='blocked'||status==='ready'||reading)?<button type="button" className="ph-link" onClick={()=>reading?cancel():void read(false)}>{reading?'Stop reading':'Play voice'}</button>:null}
 </>;
 const readingControls=<div className="gm-reading">
  <button type="button" className="gm-link" onClick={()=>device(caption)} disabled={muted||!audio.available}><Icon name="sound" size={15}/>Device voice</button>
  {available&&key?<button type="button" className="gm-link" onClick={()=>reading?cancel():void read(false)} disabled={muted} aria-pressed={reading}>
   <Icon name={reading?'close':'sound'} size={15}/>{status==='loading'?'Cancel reading':reading?'Stop reading':status==='ready'||status==='blocked'?'Play voice':'Read aloud'}
  </button>:null}
  <small role="status" className="gm-note">{note||(canRead&&status==='idle'?(host?'OpenAI voice uses the shared allowance.':'Plays a saved recording if available.'):'')}</small>
 </div>;
 return {controls,readingControls,chatControls,paused,readReplies,device,enabled:automatic||audio.voice,speaking,listen,toggleDevice,
  preview:()=>{cancel();audio.previewVoice();}};
}
