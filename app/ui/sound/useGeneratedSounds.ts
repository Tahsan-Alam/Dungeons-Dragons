'use client';
import {useEffect} from 'react';
import type {GameState,RoomView,Session} from '../../../game/types';
import {playbackClips} from './generated-audio';
import {recipeForGame,type SoundManifest} from '../../../game/sound-pack';
import {voiceOf} from './game-sounds';
import {sound} from './engine';

/** Preparation never participates in the turn command path. A saved adventure id
 * identifies solo packs; a room seat authorizes shared packs and host-only creation. */
export function useGeneratedSounds({game,adventureId,room,session,enabled}:{game:GameState|null;adventureId:string|null;room?:RoomView|null;session?:Session|null;enabled:boolean}){
 const recipe=enabled&&game?recipeForGame(game,game.actors.filter(a=>a.enemy).map(voiceOf)):null;
 const key=JSON.stringify(recipe);
 useEffect(()=>()=>sound.clearGenerated(),[]);
 useEffect(()=>{
  sound.clearGenerated();
  if(!enabled||!game||!recipe||!adventureId)return;
  const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined,stopped=false,attempts=0;
  const refresh=async()=>{
   if(stopped||document.hidden){if(!stopped)timer=setTimeout(()=>void refresh(),3000);return;}
   try{
    const response=await fetch('/api/audio/prepare',{method:'POST',headers:{'Content-Type':'application/json',...(session?{Authorization:'Bearer '+session.token}:{})},
     body:JSON.stringify(room?{room:room.code,generate:room.hostId===session?.playerId}:{adventure:adventureId,recipe,generate:true}),signal:controller.signal});
    if(!response.ok)return;
    const manifest=await response.json() as SoundManifest;
    if(stopped||!manifest||!['fixture','fal','fallback'].includes(manifest.source))return;
    // Fixture URLs point to the ordinary recordings. Keep the requested
    // local instruments until a genuine themed clip is ready.
    if(manifest.source!=='fixture')sound.installGenerated(playbackClips(recipe,manifest.clips));
    else if(!recipe.soundTheme&&!recipe.soundPlan)sound.installGenerated(manifest.clips);
    // A cold provider queue can take several minutes. Keep the same
    // bounded poll count but ease off after the first few updates.
    if(manifest.state==='preparing'&&++attempts<40)timer=setTimeout(()=>void refresh(),attempts<8?3000:attempts<20?6500:12000);
   }catch{/* Bundled sounds remain available; no automatic generation retry after an uncertain error. */}
  };
  void refresh();
  return()=>{stopped=true;controller.abort();if(timer)clearTimeout(timer);};
 // Game events and presentation changes do not regenerate an unchanged recipe.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[key,adventureId,room?.code,room?.hostId,session?.token,session?.playerId,enabled]);
}
