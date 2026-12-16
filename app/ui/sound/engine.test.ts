import assert from 'node:assert/strict';
import {test} from 'node:test';
import {setImmediate} from 'node:timers/promises';
import {namedCue} from '../../../game/sound-pack.ts';
import {sound} from './engine.ts';
import {worldSong,worldEffect,SCORE_RATE} from './world-score.ts';
import {WORLD_SOUND_THEMES} from '../../../game/world-sound.ts';

test('world instruments produce distinct, bounded action and character cues and a seamless dance loop',()=>{
 for(const theme of WORLD_SOUND_THEMES){
  const attack=worldEffect(theme,'swing',1),voice=worldEffect(theme,'v-imp',1);
  assert.notDeepEqual(attack,voice);
  assert.deepEqual(attack,worldEffect(theme,'swing',1));
  const song=worldSong(theme,'reach-day');
  assert.ok(song.length>=30*SCORE_RATE&&song.length<45*SCORE_RATE);
  assert.ok(song[0]===0&&song.at(-1)===0);
  for(const clip of [song,attack,voice]){
   assert.ok(clip.every(s=>Math.abs(s)<.8));
   assert.ok(clip.some(s=>Math.abs(s)>.15));
  }
 }
});

test('muted buses skip downloads and obsolete music never starts after a fast screen change',async t=>{
 const requests:{url:string;signal:AbortSignal;complete:()=>void}[]=[];
 const started:number[]=[];
 class AudioGraph {
  currentTime=0;
  async resume(){}
  createGain(){return {connect(){},disconnect(){},gain:{setValueAtTime(){},setTargetAtTime(){}}};}
  createBufferSource(){return {buffer:{id:-1},playbackRate:{value:1},connect(){},disconnect(){},start(){started.push(this.buffer.id)},stop(){}};}
  createBuffer(_channels:number,size:number){return {id:size,getChannelData:()=>new Float32Array(size)};}
  async decodeAudioData(bytes:ArrayBuffer){return {id:new Uint8Array(bytes)[0],duration:1,numberOfChannels:1,sampleRate:1000,getChannelData:()=>new Float32Array([.3])};}
 }
 const browser=Object.assign(new EventTarget(),{AudioContext:AudioGraph});
 const page=Object.assign(new EventTarget(),{hidden:false});
 const globals=globalThis as unknown as Record<string,unknown>;
 for(const [key,value] of [['window',browser],['document',page]] as const){
  const before=Object.getOwnPropertyDescriptor(globals,key);
  Object.defineProperty(globals,key,{configurable:true,value});
  t.after(()=>{if(before)Object.defineProperty(globals,key,before);else delete globals[key]});
 }
 t.mock.method(globalThis,'fetch',(url:string,{signal}:{signal:AbortSignal})=>new Promise<Response>(resolve=>{
  const id=requests.length;
  requests.push({url,signal,complete:()=>resolve(new Response(new Uint8Array([id])))});
 }));
 const levels={music:.5,ambience:.5,effects:.5,interface:.5};
 const on={music:true,ambience:true,effects:true,interface:true};
 sound.listen();
 let unlocks=0;
 const cancel=sound.whenUnlocked(()=>assert.fail('unmounted adventure'));
 cancel();
 sound.whenUnlocked(()=>unlocks++);
 assert.equal(unlocks,0);
 sound.setMusic('title');
 sound.setAmbience([{name:'wind',gain:.8}]);
 sound.setLevels(levels,{...on,music:false,ambience:false,effects:false});
 browser.dispatchEvent(new Event('pointerdown'));
 assert.ok(sound.unlocked);
 assert.equal(unlocks,1);
 sound.whenUnlocked(()=>unlocks++);
 assert.equal(unlocks,2);
 assert.equal(sound.previewTheme('droplets'),false);
 sound.preload(['step-soft']);
 assert.equal(requests.length,0);
 sound.setMusic('camp');sound.setAmbience([{name:'birds',gain:.5}]);
 sound.setLevels({...levels,music:0,ambience:0},on);
 assert.equal(requests.length,0);
 sound.setLevels(levels,on);
 assert.deepEqual(requests.map(r=>r.url),['/audio/music/camp.mp3','/audio/ambience/birds.mp3']);
 sound.setMusic('keeper');sound.setMusic('camp');sound.setMusic('camp');
 sound.setAmbience([]);sound.setAmbience([{name:'birds',gain:.6}]);
 assert.deepEqual(requests.map(r=>r.signal.aborted),[true,true,true,false,false]);
 for(const request of requests)request.complete();
 await setImmediate();
 assert.deepEqual(started.sort(),[3,4]);
 sound.setLevels({...levels,music:.4},on);
 assert.equal(requests.length,5);
 sound.preload(['step-soft']);
 assert.equal(requests.length,9);
 for(const request of requests.slice(5))request.complete();
 await setImmediate();
 assert.deepEqual(started.sort(),[3,4]);
 sound.setMusic(null);sound.setAmbience([]);
 // A world request works independently of paid generation and the music switch.
 started.length=0;
 sound.setLevels(levels,{...on,music:false});
 assert.equal(sound.previewTheme('droplets'),true);
 assert.deepEqual(started,[worldEffect('droplets','chest-open',1).length]);
 assert.equal(requests.length,9);
 started.length=0;
 sound.setMusic('reach-day','fart');
 sound.preload(['v-imp']);sound.play('v-imp',{variation:1});
 await setImmediate();
 assert.deepEqual(started,[worldEffect('fart','v-imp',1).length]);
 sound.setLevels(levels,{...on,effects:false});
 sound.play('guard');
 await setImmediate();
 assert.equal(started.length,2);
 assert.ok(started[1]>SCORE_RATE*30);
 assert.equal(requests.length,9);
 // Reusing a region in an ordinary world releases the themed loop.
 sound.setLevels(levels,on);
 sound.setMusic('reach-day');sound.play('v-imp',{variation:1});
 assert.deepEqual(requests.slice(9).map(x=>x.url),['/audio/music/reach-day.mp3','/audio/sfx/v-imp-1.mp3']);
 sound.setMusic(null);
 // Only the current pack may replace local synthesis, even if downloads finish out of order.
 sound.setLevels(levels,{...on,music:false});
 sound.setMusic('reach-day','laser');
 started.length=0;
 const clip='/api/audio/clips/';
 sound.installGenerated({'v-imp':clip+'a'.repeat(64)});
 sound.clearGenerated();
 sound.installGenerated({'v-imp':clip+'b'.repeat(64)});
 requests[12].complete();requests[11].complete();
 await setImmediate();
 sound.play('v-imp',{variation:1});
 assert.deepEqual(started,[12]);
 sound.clearGenerated();
 sound.play('v-imp',{variation:1});
 assert.deepEqual(started,[12,worldEffect('laser','v-imp',1).length]);
 sound.setMusic(null);

 // A named enemy has priority over a general cue only for that enemy.
 const first=requests.length;
 sound.installGenerated({'enemy-steps':'/api/audio/clips/'+'c'.repeat(64),
  [namedCue('enemy-steps','Ice Slime')]:'/api/audio/clips/'+'d'.repeat(64)});
 for(const request of requests.slice(first))request.complete();
 await setImmediate();
 sound.play('step-stone',{effect:'enemy-steps',enemy:'ice slime'});
 sound.play('step-stone',{effect:'enemy-steps',enemy:'forest imp'});
 assert.deepEqual(started.slice(-2),[first+1,first]);
 const before=started.length;
 sound.clearGenerated();
 sound.play('step-stone',{effect:'structure-exit',generatedOnly:true});
 assert.equal(started.length,before);
});
