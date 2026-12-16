'use client';
/* One Web Audio graph for the whole game: music, ambience, effects and interface each have a level under a master
   that falls silent while the tab is hidden. Nothing sounds before the player's first press or key (browsers require
   it, and so do we); cues asked for before then are dropped, not queued. Files load on first use and stay cached. */
import {CUES,MUSIC_ONCE,ambienceUrl,cueUrl,musicUrl,type AmbienceName,type Bed,type Bus,type Cue,type CueName,type MusicName} from './catalog.ts';

import {validGeneratedUrl,limitAudio,effectStart} from './generated-audio.ts';
import {SCORE_RATE,worldEffect,worldSong} from './world-score.ts';
import {effectFor,namedCue,type GeneratedCue} from '../../../game/sound-pack.ts';
import {cueTheme,type EventEffect,type SoundOverrides,type WorldSoundTheme} from '../../../game/world-sound.ts';

export interface SoundLevels {music:number;ambience:number;effects:number;interface:number}
export interface PlayOptions {effect?:EventEffect;enemy?:string;generatedOnly?:boolean;/** Seconds from now. */delay?:number;gain?:number;/** Playback rate before the cue's own pitch spread. */rate?:number;/** Which variation (1-based); random otherwise. */variation?:number}

const FADE=1.6;

class SoundEngine{
 private theme?:WorldSoundTheme;
 private overrides?:SoundOverrides;
 private localEffects=new Map<string,AudioBuffer>();
 private generated=new Map<string,AudioBuffer>();
 private generatedEpoch=0;
 private offsets=new WeakMap<AudioBuffer,number>();
 private effectEpoch=0;
 private effects=new Set<AudioBufferSourceNode>();
 private ctx:AudioContext|null=null;
 private master:GainNode|null=null;
 private buses:Partial<Record<Bus,GainNode>>={};
 private buffers=new Map<string,{audio:Promise<AudioBuffer|null>;controller:AbortController}>();
 private levels:SoundLevels={music:.5,ambience:.6,effects:.8,interface:.45};
 private on:Record<Bus,boolean>={music:true,ambience:true,effects:true,interface:true};
 private lastVariation=new Map<string,number>();
 private music:{name:MusicName;source:AudioBufferSourceNode;gain:GainNode}|null=null;
 private wantedMusic:MusicName|null=null;
 private requestedMusic:string|null=null;
 private beds=new Map<AmbienceName,{source:AudioBufferSourceNode;gain:GainNode;level:number}>();
 private wantedBeds:Bed[]=[];
 private wantedGulls=false;
 private gullTimer:ReturnType<typeof setTimeout>|null=null;
 private ducked=false;
 private pausedForVideo=false;
 private listening=false;
 unlocked=false;
 private unlockListeners=new Set<()=>void>();
 whenUnlocked(callback:()=>void){
  if(this.unlocked)callback();
  else this.unlockListeners.add(callback);
  return ()=>{this.unlockListeners.delete(callback)};
 }

 /** Call once on the client: the first press or key opens the audio graph. */
 listen(){
  if(this.listening||typeof window==='undefined')return;this.listening=true;
  const unlock=(event:Event)=>{
   if(this.pausedForVideo)return;
   // A first press on Mute must not start the title track before the click takes effect.
   if(('key' in event&&event.key==='Tab')||(typeof Element!=='undefined'&&event.target instanceof Element&&event.target.closest('[data-quiet-start]')))return;
   this.unlock();if(this.unlocked){window.removeEventListener('pointerdown',unlock,true);window.removeEventListener('keydown',unlock,true)}};
  window.addEventListener('pointerdown',unlock,true);window.addEventListener('keydown',unlock,true);
  document.addEventListener('visibilitychange',()=>this.applyMaster());
 }
 private unlock(){
  if(this.unlocked)return;
  try{
   const Ctx=window.AudioContext??(window as unknown as {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;if(!Ctx)return;
   const ctx=new Ctx();this.ctx=ctx;
   this.master=ctx.createGain();this.master.connect(ctx.destination);
   for(const bus of ['music','ambience','effects','interface'] as Bus[]){const g=ctx.createGain();g.connect(this.master);this.buses[bus]=g}
   void ctx.resume().catch(()=>{});
   this.unlocked=true;this.applyLevels();this.applyMaster();
   this.syncMusic();this.syncAmbience();
   for(const notify of this.unlockListeners)notify();
   this.unlockListeners.clear();
  }catch{this.ctx=null;this.unlocked=false}
 }
 private applyMaster(forceResume=false){
  if(!this.ctx||!this.master)return;
  const silent=this.pausedForVideo||(typeof document!=='undefined'&&document.hidden);
  this.master.gain.setTargetAtTime(silent?0:1,this.ctx.currentTime,.08);
  if(silent)this.cancelEffects();
  if(!silent&&(forceResume||this.ctx.state==='suspended'))void this.ctx.resume().catch(()=>{});
 }
 /** Freeze the title track in place without touching the player's saved mix. */
 pauseForVideo(paused:boolean){
  this.pausedForVideo=paused;
  // Queue resume even if the earlier suspend is still pending.
  this.applyMaster(!paused);
  if(paused&&this.ctx)void this.ctx.suspend().catch(()=>{});
 }
 private applyLevels(){
  if(!this.ctx)return;
  for(const bus of Object.keys(this.buses) as Bus[]){
   const target=this.on[bus]?this.levels[bus]*(bus==='music'&&this.ducked?.45:1):0;
   this.buses[bus]!.gain.setTargetAtTime(target,this.ctx.currentTime,target===0?.012:.12);
  }
 }
 private audible(bus:Bus){return this.on[bus]&&this.levels[bus]>0}
 setLevels(levels:SoundLevels,on:Record<Bus,boolean>){
  const music=this.audible('music'),ambience=this.audible('ambience');
  this.levels=levels;this.on=on;this.applyLevels();
  if(music!==this.audible('music'))this.syncMusic();
  if(ambience!==this.audible('ambience'))this.syncAmbience();
 }
 /** Lower the music while a voice reads the story. */
 duck(active:boolean){if(this.ducked===active)return;this.ducked=active;this.applyLevels()}

 private load(url:string){
  const cached=this.buffers.get(url);
  if(cached)return cached.audio;
  const controller=new AbortController();
  const audio=fetch(url,{signal:controller.signal}).then(async response=>{
   if(!response.ok)throw new Error('Sound unavailable');
   const reader=response.body?.getReader();
   if(!reader)throw new Error('No audio');
   const chunks:Uint8Array[]=[];let size=0;
   for(;;){
    const part=await reader.read();if(part.done)break;
    size+=part.value.length;
    if(size>8_000_000){await reader.cancel();throw new Error('Audio too large');}
    chunks.push(part.value);
   }
   if(controller.signal.aborted||!this.ctx)return null;
   const bytes=new Uint8Array(size);let offset=0;
   for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
   const decoded=await this.ctx.decodeAudioData(bytes.buffer);
   return controller.signal.aborted?null:decoded;
  }).catch(()=>{
   // A fast return to the same track may already have started a fresh download.
   if(this.buffers.get(url)?.controller===controller)this.buffers.delete(url);
   return null;
  });
  this.buffers.set(url,{audio,controller});
  return audio;
 }
 /** Music and ambience decode to tens of megabytes each; a long adventure passes through many of them, and phones close
     a page that holds them all. Once a track has faded out its decoded copy is let go; it decodes again if it returns. */
 private release(url:string){
  this.buffers.get(url)?.controller.abort();
  this.buffers.delete(url);
 }
 /** Fetch cues ahead of the moment they are needed (a chapter's voices, the dice). */
 preload(names:readonly CueName[]){
  if(!this.ctx)return;
  for(const name of names){
   const cue=CUES[name];
   if(!this.audible(cue.bus)||(this.theme&&cue.bus==='effects'))continue;
   for(let v=1;v<=cue.variations;v++)void this.load(cueUrl(name,v));
  }
 }

 private render(samples:Float32Array){
  const buffer=this.ctx!.createBuffer(1,samples.length,SCORE_RATE);
  buffer.getChannelData(0).set(samples);
  return buffer;
 }
 private themedEffect(name:CueName,variation:number){
  const theme=cueTheme(name,this.theme,this.overrides);
  if(!theme||CUES[name].bus!=='effects')return;
  const key=name+'-'+variation;
  let buffer=this.localEffects.get(key);
  if(!buffer){
   buffer=this.render(worldEffect(theme,name,variation));
   this.localEffects.set(key,buffer);
  }
  return buffer;
 }
 clearGenerated(){this.generatedEpoch++;this.generated.clear();}
 installGenerated(clips:Partial<Record<CueName|GeneratedCue,string>>){
  if(!this.ctx||!this.audible('effects'))return;
  const epoch=this.generatedEpoch;
  for(const [name,url] of Object.entries(clips)){
   const allowed=name==='all'||effectFor(name)||(Object.hasOwn(CUES,name)&&CUES[name as CueName].bus==='effects');
   if(this.generated.has(name)||!allowed||!validGeneratedUrl(url))continue;
   void this.load(url).then(buffer=>{
    if(!buffer||buffer.duration<=0||buffer.duration>4||epoch!==this.generatedEpoch)return;
    const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
    if(limitAudio(channels)){
     this.offsets.set(buffer,effectStart(channels,buffer.sampleRate));
     this.generated.set(name,buffer);
    }
   });
  }
 }
 cancelEffects(){
  this.effectEpoch++;
  for(const source of this.effects){try{source.stop()}catch{/* Already stopped. */}}
  this.effects.clear();
 }
 previewTheme(theme?:WorldSoundTheme,name:CueName='chest-open'){
  if(!this.ctx||!this.audible('effects'))return false;
  this.play(name,{},theme);
  return true;
 }
 play(name:CueName,options:PlayOptions={},preview?:WorldSoundTheme){
  const ctx=this.ctx,cue:Cue=CUES[name];
  if(!ctx||this.pausedForVideo||!this.on[cue.bus]||this.levels[cue.bus]<=0||document.hidden)return;
  const effect=options.effect;
  const specific=effect&&cue.bus==='effects'
   ? (options.enemy?this.generated.get(namedCue(effect,options.enemy)):undefined)??this.generated.get(effect)
   : undefined;
  const generated=specific??this.generated.get(options.generatedOnly?'all':name);
  if(options.generatedOnly&&!generated)return;
  let variation=options.variation??1;
  if(options.variation===undefined&&cue.variations>1){
   const last=this.lastVariation.get(name);
   do variation=1+Math.floor(Math.random()*cue.variations);while(variation===last);
   this.lastVariation.set(name,variation);
  }
  const at=ctx.currentTime+(options.delay??0),epoch=this.effectEpoch;
  // Exactly one source per cue. A ready clip replaces the temporary local sound.
  const playBuffer=(buffer:AudioBuffer|null|undefined)=>{
   if(!buffer||!this.ctx||epoch!==this.effectEpoch||document.hidden||!this.on[cue.bus]||this.levels[cue.bus]<=0||this.ctx.currentTime>at+.25)return;
   const source=this.ctx.createBufferSource(),gain=this.ctx.createGain();
   source.buffer=buffer;
   const spread=cue.pitch??0;source.playbackRate.value=(options.rate??1)*(1+(Math.random()*2-1)*spread);
   gain.gain.value=cue.gain*(options.gain??1);
   source.connect(gain);gain.connect(this.buses[cue.bus]!);
   this.effects.add(source);
   source.onended=()=>{this.effects.delete(source);source.disconnect();gain.disconnect()};
   source.start(Math.max(at,this.ctx.currentTime),this.offsets.get(buffer)??0);
  };
  const ready=preview?this.render(worldEffect(preview,name,1)):generated??this.themedEffect(name,variation);
  if(ready)playBuffer(ready);
  else void this.load(cueUrl(name,variation)).then(playBuffer);
 }

 /** Music and effects share the world's instruments but keep independent levels. */
 setMusic(name:MusicName|null,theme?:WorldSoundTheme,overrides?:SoundOverrides){
  if(theme!==this.theme||JSON.stringify(overrides)!==JSON.stringify(this.overrides)){
   this.overrides=overrides;
   this.theme=theme;this.localEffects.clear();this.clearGenerated();this.cancelEffects();
  }
  this.wantedMusic=name;this.syncMusic();
 }
 private syncMusic(){
  if(!this.ctx)return;
  const name=this.audible('music')?this.wantedMusic:null;
  const theme=name&&!MUSIC_ONCE.has(name)?this.theme:undefined;
  const key=name?(theme?theme+'/'+name:musicUrl(name)):null;
  if(this.requestedMusic===key&&(!key||theme||this.buffers.has(key)))return;
  if(this.requestedMusic)this.release(this.requestedMusic);
  this.requestedMusic=key;
  const ctx=this.ctx,old=this.music;this.music=null;
  if(old){old.gain.gain.setTargetAtTime(0,ctx.currentTime,FADE/4);try{old.source.stop(ctx.currentTime+FADE*1.5)}catch{/* Already stopped. */}}
  if(!name||!key)return;
  // Only plain values cross into the callback: a closure that mentions the outgoing track keeps it (and, through its
  // own handlers, every track before it) decoded in memory for as long as the new one plays.
  const fadeIn=old?FADE*.4:0;
  const pending=theme?Promise.resolve(this.render(worldSong(theme,name))):this.load(key);
  void pending.then(buffer=>{
   if(!buffer||this.requestedMusic!==key||!this.ctx||this.music)return;
   const source=this.ctx.createBufferSource(),gain=this.ctx.createGain();
   source.buffer=buffer;source.loop=!MUSIC_ONCE.has(name);
   gain.gain.setValueAtTime(0,this.ctx.currentTime);gain.gain.setTargetAtTime(name==='title'?.6:1,this.ctx.currentTime+fadeIn,FADE/4);
   source.connect(gain);gain.connect(this.buses.music!);source.start();
   source.onended=()=>{source.disconnect();gain.disconnect();if(this.music?.source===source)this.music=null};
   this.music={name,source,gain};
  });
 }
 get currentMusic(){return this.music?.name??this.wantedMusic}

 /** The beds under the music: each fades to its level, beds no longer wanted fade out. */
 setAmbience(beds:Bed[],gulls=false){
  this.wantedBeds=beds;this.wantedGulls=gulls;this.syncAmbience();
 }
 private syncAmbience(){
  if(!this.ctx)return;
  const beds=this.audible('ambience')?this.wantedBeds:[];
  const gulls=this.audible('ambience')&&this.wantedGulls;
  const ctx=this.ctx,wanted=new Map(beds.filter(b=>b.name).map(b=>[b.name,b.gain]));
  for(const [name,bed] of this.beds){
   if(wanted.has(name)){const level=wanted.get(name)!;if(level!==bed.level){bed.level=level;bed.gain.gain.setTargetAtTime(level,ctx.currentTime,FADE/3)}continue}
   bed.gain.gain.setTargetAtTime(0,ctx.currentTime,FADE/3);try{bed.source.stop(ctx.currentTime+FADE*2)}catch{/* Already stopped. */}
   this.beds.delete(name);this.release(ambienceUrl(name));
  }
  for(const [name,level] of wanted){
   if(this.beds.has(name))continue;
   const gain=ctx.createGain();gain.gain.setValueAtTime(0,ctx.currentTime);gain.connect(this.buses.ambience!);
   const source=ctx.createBufferSource();source.loop=true;
   const entry={source,gain,level};this.beds.set(name,entry);
   void this.load(ambienceUrl(name)).then(buffer=>{
    if(!buffer||this.beds.get(name)!==entry){
     if(this.beds.get(name)===entry)this.beds.delete(name);
     gain.disconnect();return;
    }
    source.buffer=buffer;source.connect(gain);source.start(ctx.currentTime,Math.random()*buffer.duration);
    gain.gain.setTargetAtTime(level,ctx.currentTime,FADE/3);
    source.onended=()=>{source.disconnect();gain.disconnect()};
   });
  }
  if(gulls!==!!this.gullTimer)this.scheduleGulls(gulls);
 }
 private scheduleGulls(active:boolean){
  if(this.gullTimer){clearTimeout(this.gullTimer);this.gullTimer=null}
  if(!active)return;
  const next=()=>{this.gullTimer=setTimeout(()=>{this.play('gull',{gain:.6+Math.random()*.4});next()},9000+Math.random()*16000)};
  next();
 }
}

/** The game's one sound engine. Safe to import on the server: nothing runs until listen() on the client. */
export const sound=new SoundEngine();
export const playSound=(name:CueName,options?:PlayOptions)=>{if(typeof window!=='undefined')sound.play(name,options)};
