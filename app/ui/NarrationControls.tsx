'use client';
import {useEffect,useRef,useState} from 'react';
import type {GameState,RoomView,Session} from '../../game/types';
import {Icon} from './Art';
import {requestReading} from './ask-game-master';
import {useAIAvailability} from './ai-preferences';
import type {AudioPreferences} from './audio-preferences';

type Props={
 game:GameState;room:RoomView|null;session:Session|null;caption:string;
 preferences:AudioPreferences;onListen:(caption:string)=>void;
};

/** There is no paid autoplay. Ask only for a saved telling of this exact turn.
    The free device reader is always a separate choice. */
export default function NarrationControls({game,room,session,caption,preferences,onListen}:Props){
 const record=game.story?.narrations.find(n=>n.eventId===game.eventSequence);
 const eligible=!!(game.options.aiEnabled&&record&&record.caption===caption&&caption.length<=600&&session&&room?.hostId===session.playerId);
 const access=useAIAvailability(eligible);
 const canGenerate=eligible&&access?.audioAvailable&&access.configured?.speech;
 const [state,setState]=useState<'idle'|'loading'|'playing'|'ready'|'unavailable'>('idle');
 const pending=useRef<AbortController|null>(null),player=useRef<HTMLAudioElement|null>(null);
 const muted=preferences.voiceVolume===0;

 function stop(){
  pending.current?.abort();pending.current=null;
  if(player.current){player.current.onended=null;player.current.onerror=null;player.current.pause();player.current=null;}
 }
 useEffect(()=>()=>stop(),[]);
 async function read(){
  if(!session||!room||!canGenerate||muted)return;
  if(pending.current||state==='playing'){stop();setState('idle');return;}
  window.speechSynthesis?.cancel();
  const controller=new AbortController();pending.current=controller;
  try{
   if(!player.current){
    setState('loading');
    const clip=await requestReading(session,room.version,controller.signal);
    if(controller.signal.aborted)return;
    if(!clip){setState('unavailable');return;}
    player.current=new Audio(clip);
   }
   const audio=player.current;
   audio.volume=preferences.voiceVolume;audio.playbackRate=preferences.speechRate;
   audio.onended=()=>setState('ready');
   audio.onerror=()=>{stop();setState('unavailable');};
   audio.currentTime=0;
   await audio.play();
   if(!controller.signal.aborted)setState('playing');
  }catch(error){
   if(controller.signal.aborted)return;
   // A mobile browser may require a fresh gesture after the network wait.
   // Retain the decoded clip so that gesture cannot initiate another request.
   if(player.current&&error instanceof DOMException&&error.name==='NotAllowedError')setState('ready');
   else {stop();setState('unavailable');}
  }finally{if(pending.current===controller)pending.current=null;}
 }
 const reading=state==='loading'||state==='playing';
 return <div className="gm-reading">
  {game.options.aiEnabled?<small className="gm-note">{record?.source==='openai'?'AI narration':'Built-in narration'}</small>:null}
  <button type="button" className="gm-link" onClick={()=>{stop();setState('idle');onListen(caption);}} disabled={muted}><Icon name="sound" size={15}/>Device voice</button>
  {canGenerate&&state!=='unavailable'?<button type="button" className="gm-link" onClick={()=>void read()} disabled={muted} aria-pressed={reading}>
   <Icon name={reading?'close':'sound'} size={15}/>{state==='loading'?'Cancel AI reading':state==='playing'?'Stop AI voice':state==='ready'?'Play AI voice':'Read with AI'}
  </button>:null}
  <small role="status" className="gm-note">{muted?'Voice volume is muted.':state==='unavailable'?'AI voice is unavailable. Try the device voice.':state==='loading'?'Preparing voice…':canGenerate&&state==='idle'?'AI uses the shared allowance.':''}</small>
 </div>;
}
