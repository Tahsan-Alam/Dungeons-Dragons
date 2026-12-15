import {hashSound} from '../../../game/sound-pack.ts';
import type {WorldSoundTheme} from '../../../game/world-sound.ts';
import type {CueName,MusicName} from './catalog.ts';

/** Short mono samples stay local, work offline and never consume game RNG. */
export const SCORE_RATE=24000;
type Instrument=WorldSoundTheme|'pluck';
const turn=Math.PI*2;

// A bubble rings upward as a drop enters water.
function plink(time:number,pitch:number){
 return time<0?0:Math.min(1,time*1100)*Math.exp(-time*54)*Math.sin(turn*pitch*(time+.0037*(Math.exp(-time*121)-1)));
}

function note(voice:Instrument,hz:number,duration:number,glide=false){
 const length=Math.round(duration*SCORE_RATE),samples=new Float32Array(length);
 const step=hz*turn/SCORE_RATE;
 let phase=0,seed=length,air=0;
 for(let i=0;i<length;i++){
  const t=i/SCORE_RATE,x=i/length;
  const envelope=Math.min(1,t*220,(length-i)/240);
  let sample:number;
  if(voice==='fart'){
   // Irregular flapping, a raspy overtone and a breathy tail. Effects
   // slide down in pitch while the bass line stays near each written note.
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   air=.91*air+.09*(seed/2147483648-1);
   const pressure=.16*Math.sin(turn*13*t)+.09*Math.sin(turn*31*t)+.58*air;
   phase+=step*(1+pressure)*(glide?1.1-.6*x:1);
   const flap=(.55+.45*Math.sin(.5*phase))*(.76+.24*Math.sin(turn*(7+hz*.04)*t));
   const buzz=Math.tanh(2.9*Math.sin(phase)+.9*Math.sin(3*phase)+air);
   sample=(flap*(buzz+.24*Math.sin(5*phase))+.22*air)*(1-x*x)*.68;
  }else if(voice==='droplets'){
   // A soft impact, a trapped air bubble and a smaller returning droplet.
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   air=.56*air+.44*(seed/2147483648-1);
   const echo=t-duration*.41;
   sample=.6*air*(Math.exp(-t*42)+(echo<0?0:.4*Math.exp(-echo*68)))+
    .85*plink(t-.004,hz)+.32*plink(t-.009,hz*.56)+.16*plink(t-.025,hz*2.1)+.32*plink(echo,hz*1.38);
  }else if(voice==='thunder'||voice==='water'||voice==='fire'){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   const noise=seed/2147483648-1;
   air+=((voice==='thunder'?.045:.32)*(noise-air));
   phase+=step*(1-.6*x);
   if(voice==='thunder')sample=(air*2+.32*Math.sin(phase))*Math.exp(-3*x);
   else if(voice==='water')sample=.65*plink(t,hz*3.7)+(air+.16*Math.sin(phase*(1+x)))*Math.sin(Math.PI*Math.sqrt(x));
   else sample=(air*.5+(noise>.91?.55:0))*Math.exp(-2*x);
  }else if(voice==='laser'||voice==='drum'){
   phase+=step*(voice==='laser'?2.5*Math.exp(-4*x):1+3*Math.exp(-25*x));
   sample=Math.sin(phase)*Math.exp(-4*x);
  }else if(voice==='retro'){
   phase+=step*(x<.3?1:x<.6?1.5:2);
   sample=.45*Math.sign(Math.sin(phase))*(1-x);
  }else if(voice==='ghost'||voice==='cat'){
   phase+=step*(1+.5*Math.sin(Math.PI*x)+.04*Math.sin(turn*8*t));
   sample=(.6*Math.sin(phase)+.22*Math.sin(phase*(voice==='cat'?3:1.03)))*Math.sin(Math.PI*x);
  }else if(voice==='metal'){
   phase+=step;
   sample=(.4*Math.sin(phase)+.32*Math.sin(3.17*phase)+.22*Math.sin(4.23*phase))*Math.exp(-5*x);
  }else if(voice==='bubble'){
   phase+=step*(1+x*(glide?3:.55));
   sample=Math.sin(phase)*Math.exp(-4*x);
  }else if(voice==='bell'){
   phase+=step;
   sample=(.7*Math.sin(phase)+.3*Math.sin(2.71*phase))*Math.exp(-4*x);
  }else{
   phase+=step;
   sample=(.6*Math.sin(phase)+.3*Math.sin(2*phase)+.1*Math.sin(3*phase))*Math.exp(-4*x);
  }
  samples[i]=envelope*Math.max(-1,Math.min(1,sample));
 }
 return samples;
}

export function worldEffect(theme:WorldSoundTheme,cue:CueName,variation:number){
 const hash=hashSound(cue+'-'+variation);
 const short=cue.startsWith('step-'),long=cue.startsWith('v-')||cue.startsWith('keeper-')||cue==='gateway';
 const duration=short?.1:long?.48:.19+(hash%13)/100;
 const hz={fart:68,bell:480,bubble:240,thunder:85,laser:510,retro:290,ghost:330,metal:390,drum:95,water:245,droplets:840,fire:150,cat:440}[theme]*(1+((hash>>>8)%80)/100)*(cue.startsWith('keeper-')?.6:cue.startsWith('v-')?1.55:1);
 const samples=note(theme,hz,duration,true);
 if(theme==='droplets'){
  // Two faint, uneven reflections soften the tail without delaying the initial impact.
  for(let i=0;i<samples.length;i++){
   const reflections=.21*(samples[i-457]??0)+.13*(samples[i-741]??0);
   samples[i]=Math.max(-1,Math.min(1,samples[i]+reflections*Math.min(1,(samples.length-i)/240)));
  }
 }
 for(let i=0;i<samples.length;i++)samples[i]*=.72;
 return samples;
}

/** A little call-and-response dance. The requested sound plays the bass
 * part against a plucked melody. The last release ends before the loop. */
export function worldSong(theme:WorldSoundTheme,music:MusicName){
 const urgent=music==='keeper'||music==='peril',night=music.endsWith('-dusk');
 const beat=60/(urgent?126:night?86:102);
 const root=music.startsWith('saltreach')?82.41:music.startsWith('reach')?65.41:73.42;
 const pitch=(semitones:number)=>root*2**(semitones/12);
 const bass=[0,5,7,0,0,10,7,0, 5,7,10,0,5,0,7,0];
 const melody=[7,10,12,10, 9,5,7,0, 2,5,7,2, 3,0,0,-1,
               7,10,12,15, 14,10,12,7, 5,2,7,10, 12,7,0,-1,
               5,9,12,-1, 14,10,7,-1, 10,12,14,15, 12,7,3,0,
               5,9,12,9, 7,3,0,-1, 2,5,7,10, 12,7,0,-1];
 const samples=new Float32Array(Math.round(melody.length*beat*SCORE_RATE));
 // Synthesize each note only once, including across the two phrases.
 const notes=new Map<string,Float32Array>();
 function play(at:number,length:number,voice:Instrument,hz:number,level:number){
  const key=voice+'-'+hz+'-'+length;
  let clip=notes.get(key);
  if(!clip){clip=note(voice,hz,length*beat);notes.set(key,clip);}
  const offset=Math.round(at*beat*SCORE_RATE);
  for(let j=0;j<clip.length;j++)samples[offset+j]+=level*clip[j];
 }
 for(let i=0;i<melody.length;i++){
  if(melody[i]!==-1)play(i,.94,'pluck',pitch(melody[i]+24),.22);
  const low=bass[Math.floor(i/4)]+(i%4===2?7:0);
  if(i%2===0)play(i,.74,theme,pitch(low)*(theme==='droplets'?11:theme==='bell'?4:theme==='bubble'?2:1),.28);
  else if(i<melody.length-1)play(i+.5,.44,'pluck',pitch(low+12),.17);
 }
 return samples;
}
