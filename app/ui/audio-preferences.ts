/** Levels and on/off choices for each kind of sound. Playback itself always waits for the player's first press or key. */
type Channels={musicOn:boolean;effectsOn:boolean;interfaceOn:boolean};
export interface AudioPreferences extends Channels{beforeMute?:Channels;muteReplies:boolean;voiceVolume:number;speechRate:number;musicVolume:number;interfaceVolume:number;hoverSounds:boolean;ambienceVolume:number;effectsVolume:number;generatedSfx:boolean;/** The device voice the player chose for the narrator; empty picks the best for each personality. */narratorVoice:string}
export const AUDIO_PREFERENCES_KEY='painted-realms.audio.v1';
export const DEFAULT_AUDIO_PREFERENCES:AudioPreferences={muteReplies:false,voiceVolume:.75,speechRate:.95,musicVolume:.5,interfaceVolume:.45,hoverSounds:true,ambienceVolume:.6,effectsVolume:.8,musicOn:true,effectsOn:true,interfaceOn:true,generatedSfx:true,narratorVoice:''};
function bounded(value:unknown,min:number,max:number,fallback:number){return typeof value==='number'&&Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback}
/** Chapter narration is never restored (it starts with a choice each visit); music, effects and interface sounds keep the player's on/off choice and still wait for a gesture. */
export function normalizeAudioPreferences(value:unknown):AudioPreferences{
 const v=value&&typeof value==='object'?value as Partial<AudioPreferences>:{};
 const previous=v.beforeMute;
 const restore=previous&&v.musicOn===false&&v.effectsOn===false&&v.interfaceOn===false
  &&typeof previous.musicOn==='boolean'&&typeof previous.effectsOn==='boolean'&&typeof previous.interfaceOn==='boolean'&&!gameMuted(previous);
 return{...(restore?{beforeMute:{musicOn:previous.musicOn,effectsOn:previous.effectsOn,interfaceOn:previous.interfaceOn}}:{}),muteReplies:v.muteReplies===true,voiceVolume:bounded(v.voiceVolume,0,1,DEFAULT_AUDIO_PREFERENCES.voiceVolume),speechRate:bounded(v.speechRate,.5,1.5,DEFAULT_AUDIO_PREFERENCES.speechRate),musicVolume:bounded(v.musicVolume,0,1,DEFAULT_AUDIO_PREFERENCES.musicVolume),interfaceVolume:bounded(v.interfaceVolume,0,1,DEFAULT_AUDIO_PREFERENCES.interfaceVolume),hoverSounds:typeof v.hoverSounds==='boolean'?v.hoverSounds:DEFAULT_AUDIO_PREFERENCES.hoverSounds,
  ambienceVolume:bounded(v.ambienceVolume,0,1,DEFAULT_AUDIO_PREFERENCES.ambienceVolume),effectsVolume:bounded(v.effectsVolume,0,1,DEFAULT_AUDIO_PREFERENCES.effectsVolume),
  musicOn:typeof v.musicOn==='boolean'?v.musicOn:true,effectsOn:typeof v.effectsOn==='boolean'?v.effectsOn:true,interfaceOn:typeof v.interfaceOn==='boolean'?v.interfaceOn:true,generatedSfx:v.generatedSfx===undefined?DEFAULT_AUDIO_PREFERENCES.generatedSfx:v.generatedSfx===true,
  narratorVoice:typeof v.narratorVoice==='string'&&v.narratorVoice.length<=200?v.narratorVoice:''};
}

export const gameMuted=(p:Channels)=>!p.musicOn&&!p.effectsOn&&!p.interfaceOn;
/** Keep individual levels and restore only the channels that were enabled. */
export function toggleGameMute(p:AudioPreferences):Partial<AudioPreferences>{
 if(gameMuted(p))return p.beforeMute??{musicOn:true,effectsOn:true,interfaceOn:true};
 const {musicOn,effectsOn,interfaceOn}=p;
 return {musicOn:false,effectsOn:false,interfaceOn:false,beforeMute:{musicOn,effectsOn,interfaceOn}};
}
