'use client';
import {useEffect,useRef} from 'react';
import type {Actor,GameState} from '../../../game/types';
import {useTheme} from '../Theme';
import {ROLL_TUMBLE_MS,sharedRollTiming} from '../turn-playback';
import type {TurnSpeed} from '../controls';
import {sound} from './engine';
import {ambienceForPlay,cuesToPreload,musicForPlay,soundsForChange} from './game-sounds';
import type {MusicName} from './catalog';
import {isWorldSoundTheme,isSoundOverrides} from '../../../game/world-sound';

interface Direction {speed:TurnSpeed;screen:'home'|'games'|'solo'|'online'|'join'|'play'|'replay';game:GameState|null;adventureId:string|null;playerId:string;/** The between-chapters map is open. */road:boolean}

/** Chooses the music and the beds for the screen and the place, and turns each change of the game into its sounds. */
export function useSoundDirector({screen,game,adventureId,playerId,road,speed}:Direction){
 const{resolvedColorMode,reducedMotion}=useTheme(),night=resolvedColorMode==='dark';
 const previous=useRef<{id:string|null;game:GameState|null}>({id:null,game:null});

 // Music and ambience follow the screen; in play they follow the place, the hour, the Keeper and the party's health.
 const playing=screen==='play'&&game;
 const music:MusicName|null=screen==='replay'?'replay':playing?(road&&game.status==='playing'?'road':musicForPlay(game,night)):screen==='online'||screen==='join'?'camp':'title';
 const ambience=playing&&game.status==='playing'?ambienceForPlay(game,night):screen==='online'||screen==='join'?{beds:[{name:'fire' as const,gain:.8}],gulls:false}:{beds:[],gulls:false};
 const bedKey=JSON.stringify(ambience);
 const theme=playing?game.options.creation?.story.soundTheme:undefined;
 const overrides=playing?game.options.creation?.story.soundOverrides:undefined;
 useEffect(()=>{sound.setMusic(music,isWorldSoundTheme(theme)?theme:undefined,isSoundOverrides(overrides)?overrides:undefined)},[music,theme,overrides]);
 useEffect(()=>{sound.setAmbience(ambience.beds,ambience.gulls)},[bedKey]); // eslint-disable-line react-hooks/exhaustive-deps -- keyed by content

 // Fetch a chapter's voices as it opens.
 const chapterKey=playing?`${adventureId}-${game.scene}`:null;
 useEffect(()=>{sound.cancelEffects();if(playing)sound.preload(cuesToPreload(game));return()=>sound.cancelEffects()},[chapterKey]); // eslint-disable-line react-hooks/exhaustive-deps -- once per chapter

 // What just happened: compare with the last state of the same adventure only, so opening a save is silent.
 useEffect(()=>{
  const last=previous.current;previous.current={id:adventureId,game:playing?game:null};
  if(!playing||last.id!==adventureId||!last.game)return;
  const mine=(actor:Actor)=>!actor.enemy&&!actor.bot&&actor.playerId===playerId;
  const ownAttack=game.events.some(event=>event.id>last.game!.eventSequence&&event.attack&&last.game!.actors.some(actor=>actor.id===event.actorId&&mine(actor)));
  const tumble=ownAttack?ROLL_TUMBLE_MS:sharedRollTiming(speed,true,false).tumble;
  for(const cue of soundsForChange(last.game,game,{tumble:reducedMotion?.15:tumble/1000,mine}))
   // The personal chime waits for input to unlock in TurnBanner.
   if(cue.cue!=='turn-yours')sound.play(cue.cue,{delay:cue.at,gain:cue.gain,rate:cue.rate,variation:cue.variation});
 },[game,adventureId,playing,playerId,reducedMotion,speed]);
}
