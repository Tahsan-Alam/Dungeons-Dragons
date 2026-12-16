import {cueTheme} from '../../../game/world-sound.ts';
import {soundGroups,type GeneratedCue,type SoundRecipe,type SoundManifest} from '../../../game/sound-pack.ts';
import {CUES,type CueName} from './catalog.ts';

/** Reuse one recording across related cues. Exceptions take precedence even
 * while pending, so they fall back locally rather than playing the wrong clip. */
export function playbackClips(recipe:SoundRecipe,clips:SoundManifest['clips']){
 const result:Partial<Record<CueName|GeneratedCue,string>>={...clips};
 // The planner produces one footstep. A coast or dungeon may never have
 // grass, so install the same clip on its wooden or stone surfaces too.
 const step=clips[soundGroups.steps[0]];
 if(step)for(const name of soundGroups.steps)result[name]=step;
 const global=clips[soundGroups.all[0]];
 if(global){
  for(const name of Object.keys(CUES) as CueName[])if(CUES[name].bus==='effects'&&!cueTheme(name,undefined,recipe.soundOverrides))result[name]=global;
 }
 for(const {cue} of recipe.soundPlan?.requests??[]){
  if(cue==='all'||!(cue in soundGroups))continue;
  const names=soundGroups[cue as keyof typeof soundGroups],url=clips[names[0]];
  for(const name of names){
   if(url)result[name]=url;
   else delete result[name];
  }
 }
 // Specific clips always win over their groups, independent of request order.
 return {...result,...clips};
}

/** Stable application URLs only; provider URLs and arbitrary browser requests are excluded. */
export function validGeneratedUrl(url:unknown):url is string {
 return typeof url==='string'&&(/^\/api\/audio\/clips\/[a-f0-9]{64}$/.test(url)||/^\/audio\/sfx\/[a-z0-9-]+\.mp3$/.test(url));
}
/** In-place peak limiting only lowers loud clips; quiet or empty audio is not amplified. */
export function limitAudio(channels:Float32Array[]){
 let peak=0;
 for(const channel of channels)for(const sample of channel){if(!Number.isFinite(sample))return false;peak=Math.max(peak,Math.abs(sample));}
 if(peak<.0001)return false;
 if(peak>.8){const scale=.8/peak;for(const channel of channels)for(let i=0;i<channel.length;i++)channel[i]*=scale;}
 return true;
}

/** Some two-second clips have over a second of near-silence. Find the first
 * audible 5 ms window across channels, retaining a short attack lead-in. */
export function effectStart(channels:Float32Array[],sampleRate:number){
 const window=Math.max(1,Math.round(sampleRate*.005));
 for(let i=0;i<channels[0].length;i+=window){
  for(const channel of channels){
   let power=0;
   const end=Math.min(i+window,channel.length);
   for(let j=i;j<end;j++)power+=channel[j]*channel[j];
   if(power>=(end-i)*.01**2)return Math.max(0,i-window*2)/sampleRate;
  }
 }
 return 0;
}
