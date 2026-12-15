import {HERO_CLASSES,type GameState,type Biome,type HeroClass} from './types.ts';
import {cueTheme,isSoundOverrides,type SoundOverrides,isWorldSoundTheme,type WorldSoundTheme} from './world-sound.ts';

export const SOUND_PACK_VERSION='storybook-sfx-v1';
export const VOICES=['v-imp','v-goblin','v-wisp','v-stone','v-beast','v-ooze','v-crab','v-eel','v-moth','v-wolf','v-dragon','v-monster'] as const;
export type Voice=typeof VOICES[number];
export interface SoundRecipe {biome:Biome;classes:HeroClass[];voices:Voice[];seed:string;chapter:number;soundTheme?:WorldSoundTheme;soundOverrides?:SoundOverrides}
const soundDirections:Record<WorldSoundTheme,string>={
 fart:'A funny fart with a low sputtering buzz and a short airy tail',
 bell:'A clear little struck bell with a shimmering chime',
 thunder:'A sudden thunderclap with a short rolling rumble',
 laser:'A bright descending sci-fi laser zap',
 retro:'A crisp 8-bit arcade square-wave chirp',
 ghost:'A spooky, airy spectral wail with a soft echo',
 metal:'A resonant metallic clang with a short ringing tail',
 drum:'A punchy low drumbeat',
 droplets:'Distinct clear water drops plinking into a still pool, a bright hollow drip followed by a smaller drop. Only water droplets, no other source',
 water:'A short splash of water with scattered droplets',
 fire:'A quick burst of crackling fire',
 cat:'One playful rising and falling kitten meow',
 bubble:'A round rising water bubble ending in a playful pop',
};
const descriptions={
 hit:'One close, soft wooden impact',swing:'One short sword swish','swing-heavy':'One heavy blade swish',arrow:'One bowstring release and arrow whoosh',
 'spell-cast':'One airy magical shimmer','spell-fire':'One short magical fire burst',heal:'One gentle healing shimmer',shield:'One metal shield settling',
 knife:'One quick dagger swish',song:'One short plucked lute chord',roots:'One twist of roots through soil','chest-open':'One old wooden chest creaking open',gateway:'One lantern gateway whoosh with a small glass bell',
 'v-imp':'One small mischievous creature chitter','v-goblin':'One gruff fantasy creature grunt','v-wisp':'One airy ghostly rustle without words',
 'v-stone':'One stone guardian grinding','v-beast':'One thorn beast growl','v-ooze':'One soft slime squelch','v-crab':'One crab shell clack',
 'v-eel':'One aquatic creature burble','v-moth':'One large moth wing flutter','v-wolf':'One short wolf growl','v-dragon':'One short dragon rumble','v-monster':'One low fantasy creature rumble'
} as const;
export type GeneratedCue=keyof typeof descriptions;
export interface SoundSpec {cue:GeneratedCue;prompt:string;duration:number;seed:number}
export interface SoundManifest {id:string;source:'fixture'|'fal'|'fallback';state:'ready'|'preparing'|'partial';clips:Partial<Record<GeneratedCue,string>>}
const attacks:Record<HeroClass,GeneratedCue[]>={knight:['swing'],ranger:['arrow'],mage:['spell-cast','spell-fire'],cleric:['heal'],guardian:['shield','swing-heavy'],rogue:['knife'],bard:['song'],druid:['roots']};
export const hashSound=(text:string)=>{let h=2166136261;for(const c of text){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;};
export function parseSoundRecipe(value:unknown):SoundRecipe|null {
 if(!value||typeof value!=='object')return null;
 const v=value as SoundRecipe;
 if(!['woodland','ruins','coast'].includes(v.biome)||typeof v.seed!=='string'||v.seed.length>120||!Number.isInteger(v.chapter)||v.chapter<0||v.chapter>4||
 (v.soundOverrides!==undefined&&!isSoundOverrides(v.soundOverrides))||
 (v.soundTheme!==undefined&&!isWorldSoundTheme(v.soundTheme))||
 !Array.isArray(v.classes)||v.classes.length>10||v.classes.some(c=>!HERO_CLASSES.includes(c))||
 !Array.isArray(v.voices)||v.voices.length>12||v.voices.some(c=>!VOICES.includes(c)))return null;
 return {biome:v.biome,seed:v.seed,chapter:v.chapter,classes:[...new Set(v.classes)].sort(),voices:[...new Set(v.voices)].sort(),...(v.soundOverrides?{soundOverrides:{...v.soundOverrides}}:{}),...(v.soundTheme?{soundTheme:v.soundTheme}:{})};
}
export function recipeForGame(game:GameState,voices:Voice[]):SoundRecipe {
 const theme=game.options.creation?.story.soundTheme;
 return parseSoundRecipe({biome:game.options.biome,seed:game.options.seed,chapter:game.scene,classes:game.actors.filter(a=>!a.enemy).map(a=>a.heroClass),voices:[...new Set(voices)],soundTheme:isWorldSoundTheme(theme)?theme:undefined,soundOverrides:game.options.creation?.story.soundOverrides})!;
}
/** Closed vocabulary only: neither model instructions nor future combat results enter prompts. */
export function planSounds(recipe:SoundRecipe):SoundSpec[] {
 const cues=[...new Set<GeneratedCue>(['hit','chest-open','gateway',...recipe.voices.slice(0,2),...recipe.classes.flatMap(c=>attacks[c])])].slice(0,8);
 const setting={woodland:'a quiet woodland',ruins:'an ancient stone ruin',coast:'a wooden harbour pier'}[recipe.biome];
 return cues.map(cue=>{
 const theme=cueTheme(cue,recipe.soundTheme,recipe.soundOverrides);
 const direction=theme?soundDirections[theme]+'. Use this sound to imitate: ':'';
 return {cue,duration:2,seed:hashSound(recipe.seed+'|'+recipe.chapter+'|'+cue)%65536,
 // Ordinary cue descriptions can make the model produce wood or metal instead of the requested drops.
 prompt:theme==='droplets'?soundDirections.droplets+'. '+(cue==='gateway'?'A cascade of quick bright drops':cue==='hit'?'One deep resonant plop':'Two delicate drops at different pitches')+'. Immediate onset, short natural decay. No music or speech.':
 direction+descriptions[cue]+' in '+setting+'. Warm, close storybook fantasy. Isolated single sound, immediate onset and short natural decay. No speech, no music.'};
 });
}
