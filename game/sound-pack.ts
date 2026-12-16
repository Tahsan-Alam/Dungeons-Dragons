import {HERO_CLASSES,type GameState,type Biome,type HeroClass} from './types.ts';
import {realmChapter} from './realm-encounters.ts';
import {cueTheme,isSoundOverrides,type SoundOverrides,eventEffects,type EventEffect,MAX_CHAPTER_SOUNDS,parseWorldSoundPlan,type WorldSoundPlan,type SoundTarget,isWorldSoundTheme,type WorldSoundTheme} from './world-sound.ts';

export const SOUND_PACK_VERSION='storybook-sfx-v1';
export const VOICES=['v-imp','v-goblin','v-wisp','v-stone','v-beast','v-ooze','v-crab','v-eel','v-moth','v-wolf','v-dragon','v-monster'] as const;
export type Voice=typeof VOICES[number];
const situations=['boss-warning','boss-release','structure-enter','structure-exit','rift','rescue','thorns','wall-break','waystone','landmark','world-event'] as const;
type Situation=typeof situations[number];
export interface SoundRecipe {biome:Biome;classes:HeroClass[];voices:Voice[];seed:string;chapter:number;situations?:Situation[];soundTheme?:WorldSoundTheme;soundOverrides?:SoundOverrides;soundPlan?:WorldSoundPlan}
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
 all:'One universal sound effect','turn-foes':'A low signal announcing the enemy turn','keeper-fall':'A great beast falling to the ground',
 relight:'A lantern flaring back to life',guard:'A defensive stance settling',clash:'A brief metallic clash',revive:'A spark of life returning',
 'hit-heavy':'One powerful critical impact','step-stone':'One footstep on stone','step-wood':'One footstep on hollow timber','step-water':'One splashing footstep',
 'turn-yours':'One signal for a new turn','step-soft':'One short footstep','dice-throw':'One quick tumble of dice',shard:'One sparkling shard pickup',fall:'One soft tumbling thud',drink:'One quick potion gulp',
 hit:'One close, soft wooden impact',swing:'One short sword swish','swing-heavy':'One heavy blade swish',arrow:'One bowstring release and arrow whoosh',
 'spell-cast':'One airy magical shimmer','spell-fire':'One short magical fire burst',heal:'One gentle healing shimmer',shield:'One metal shield settling',
 knife:'One quick dagger swish',song:'One short plucked lute chord',roots:'One twist of roots through soil','chest-open':'One old wooden chest creaking open',gateway:'One lantern gateway whoosh with a small glass bell',
 'v-imp':'One small mischievous creature chitter','v-goblin':'One gruff fantasy creature grunt','v-wisp':'One airy ghostly rustle without words',
 'v-stone':'One stone guardian grinding','v-beast':'One thorn beast growl','v-ooze':'One soft slime squelch','v-crab':'One crab shell clack',
 'v-eel':'One aquatic creature burble','v-moth':'One large moth wing flutter','v-wolf':'One short wolf growl','v-dragon':'One short dragon rumble','v-monster':'One low fantasy creature rumble'
} as const;
type NamedCue=`${EventEffect}:${number}`;
export type GeneratedCue=keyof typeof descriptions|EventEffect|NamedCue;
export function effectFor(cue:string):EventEffect|undefined {
 const [name]=cue.split(':');
 return Object.hasOwn(eventEffects,name)&&(name===cue||/^enemy-[a-z]+:\d{1,10}$/.test(cue))?name as EventEffect:undefined;
}
/** Keep the routing identifier separate from the acoustic prompt. */
export function namedCue(cue:EventEffect,enemy:string):NamedCue {
 return `${cue}:${hashSound(enemy.trim().toLowerCase())}`;
}
export function recordingFor(cue:GeneratedCue){
 const effect=effectFor(cue);
 return effect?eventEffects[effect][0]:cue==='all'?'turn-yours':cue as Exclude<keyof typeof descriptions,'all'>;
}
export interface SoundSpec {cue:GeneratedCue;prompt:string;duration:number;seed:number}
export interface SoundManifest {id:string;source:'fixture'|'fal'|'fallback';state:'ready'|'preparing'|'partial';clips:Partial<Record<GeneratedCue,string>>}
const attacks:Record<HeroClass,GeneratedCue[]>={knight:['swing'],ranger:['arrow'],mage:['spell-cast','spell-fire'],cleric:['heal'],guardian:['shield','swing-heavy'],rogue:['knife'],bard:['song'],druid:['roots']};
export const hashSound=(text:string)=>{let h=2166136261;for(const c of text){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;};
export function parseSoundRecipe(value:unknown):SoundRecipe|null {
 if(!value||typeof value!=='object')return null;
 const v=value as SoundRecipe;
 const soundPlan=parseWorldSoundPlan(v.soundPlan);
 if(v.soundPlan!==undefined&&!soundPlan)return null;
 if(v.situations!==undefined&&(!Array.isArray(v.situations)||v.situations.length>situations.length||v.situations.some(s=>!situations.includes(s))))return null;
 if(!['woodland','ruins','coast'].includes(v.biome)||typeof v.seed!=='string'||v.seed.length>120||!Number.isInteger(v.chapter)||v.chapter<0||v.chapter>4||
 (v.soundOverrides!==undefined&&!isSoundOverrides(v.soundOverrides))||
 (v.soundTheme!==undefined&&!isWorldSoundTheme(v.soundTheme))||
 !Array.isArray(v.classes)||v.classes.length>10||v.classes.some(c=>!HERO_CLASSES.includes(c))||
 !Array.isArray(v.voices)||v.voices.length>12||v.voices.some(c=>!VOICES.includes(c)))return null;
 return {biome:v.biome,seed:v.seed,chapter:v.chapter,...(v.situations?.length?{situations:[...new Set(v.situations)]}:{}),classes:[...new Set(v.classes)].sort(),voices:[...new Set(v.voices)].sort(),...(v.soundTheme?{soundTheme:v.soundTheme}:{}),...(v.soundOverrides?{soundOverrides:{...v.soundOverrides}}:{}),...(soundPlan?{soundPlan}:{})};
}
// Older Luna drafts sometimes put a named movement request in "all" or a
// named strike in "attack". Scope those to the approved enemy on read only.
function chapterPlan(game:GameState,plan:WorldSoundPlan):WorldSoundPlan{
 const enemies=game.options.creation?.story.encounters?.flatMap(c=>c.enemies.map(e=>e.name))??[];
 const requests:WorldSoundPlan['requests']=[];
 for(const request of plan.requests){
  let {cue,enemy}=request;
  const text=request.prompt.toLowerCase();
  if(!enemy&&(cue==='all'||cue==='attack'||cue==='steps')){
   const match=enemies.find(name=>text.includes(name.toLowerCase()));
   if(match){
    const action=/\b(?:moves?|moving|movement|footsteps?|walks?|slithers?)\b/.test(text)?'enemy-steps':
     /\b(?:attacks?|attacking|strikes?)\b/.test(text)?'enemy-attack':undefined;
    if(action){cue=action;enemy=match;}
   }
  }
  const named=enemy?.toLowerCase();
  if(named&&!game.actors.some(a=>a.enemy&&enemyName(a.name)===named))continue;
  if(!requests.some(r=>r.cue===cue&&r.enemy===enemy))requests.push({cue,prompt:request.prompt,...(enemy?{enemy}:{})});
 }
 return {prompt:plan.prompt,requests};
}
export const enemyName=(name:string)=>name.replace(/ \d+$/,'').trim().toLowerCase();
export function recipeForGame(game:GameState,voices:Voice[]):SoundRecipe {
 const {soundTheme,soundOverrides,soundPlan}=game.options.creation?.story??{};
 const relevant:Situation[]=[];
 if(game.actors.some(a=>a.keeper))relevant.push('boss-warning','boss-release');
 if(game.structure?.site)relevant.push('structure-enter','structure-exit');
 if(game.goal?.kind==='rifts')relevant.push('rift');
 if(game.goal?.kind==='rescue')relevant.push('rescue');
 if(realmChapter(game)?.event)relevant.push('world-event');
 if(game.tiles.some(t=>t.terrain==='thorns'))relevant.push('thorns');
 if(game.tiles.some(t=>t.terrain==='cracked'))relevant.push('wall-break');
 if(game.tiles.some(t=>t.waystone))relevant.push('waystone');
 if(game.tiles.some(t=>t.landmark))relevant.push('landmark');
 return parseSoundRecipe({biome:game.options.biome,seed:game.options.seed,chapter:game.scene,classes:game.actors.filter(a=>!a.enemy).map(a=>a.heroClass),voices:[...new Set(voices)],situations:relevant,soundOverrides,soundTheme:isWorldSoundTheme(soundTheme)?soundTheme:undefined,soundPlan:soundPlan&&chapterPlan(game,soundPlan)})!;
}
// One requested sound can cover several existing event variations. Prepare it
// once, even when the chapter has several surfaces or creature families.
export const soundGroups={
 all:['all'],'turn-yours':['turn-yours'],'turn-foes':['turn-foes'],'keeper-fall':['keeper-fall'],
 relight:['relight'],guard:['guard'],clash:['clash'],revive:['revive'],'hit-heavy':['hit-heavy'],
 'step-stone':['step-stone'],'step-water':['step-water'],'step-wood':['step-wood'],
 'swing-heavy':['swing-heavy'],arrow:['arrow'],knife:['knife'],'spell-fire':['spell-fire'],song:['song'],roots:['roots'],
 steps:['step-soft','step-stone','step-water','step-wood'],dice:['dice-throw','dice-shake'],
 hit:['hit','hit-heavy'],attack:['swing','swing-heavy','arrow','knife','blade-draw','quiver'],
 magic:['spell-cast','spell-fire','roots','song'],creature:VOICES,heal:['heal','revive'],
 chest:['chest-open','chest-unlock'],shard:['shard','shard-bell'],gateway:['gateway'],
 shield:['shield','guard','clash'],fall:['fall','keeper-fall'],potion:['drink','uncork'],
} as const satisfies Record<Exclude<SoundTarget,EventEffect>,readonly [GeneratedCue,...string[]]>;

export function planSounds(recipe:SoundRecipe):SoundSpec[] {
 const {soundPlan,soundTheme}=recipe;
 const overrides=new Map<GeneratedCue,string>();
 const covered=new Set<string>();
 for(const {cue,prompt,enemy} of soundPlan?.requests??[]){
  if(!(cue in soundGroups)){
   const effect=cue as EventEffect;
   overrides.set(enemy?namedCue(effect,enemy):effect,prompt);
   // A targeted effect takes the automatic slot for that action. Another
   // explicitly requested enemy still gets its own entry above.
   covered.add(cue);
   if(cue==='sword')covered.add('swing');
   continue;
  }
  const group=soundGroups[cue as keyof typeof soundGroups];
  overrides.set(group[0],prompt);
  for(const name of group)covered.add(name);
 }
 const abilities=recipe.classes.flatMap(c=>attacks[c]);
 const defaults:GeneratedCue[]=['hit','chest-open','gateway',...recipe.voices.slice(0,1),...abilities.slice(0,1)];
 if(soundPlan)defaults.push('step-soft');
 defaults.push(...(recipe.situations??[]),...abilities.slice(1));
 if(soundPlan){
  if(recipe.voices.length)defaults.push('enemy-steps','enemy-attack');
  defaults.push('dice-throw','shard','turn-yours','turn-foes','guard','miss','hit-heavy');
 }
 defaults.push(...recipe.voices.slice(1));
 // An explicit universal sound needs just one recording, plus any exceptions.
 const inferred=overrides.has(soundGroups.all[0])?[]:defaults.filter(cue=>!covered.has(cue));
 const cues=[...new Set([...overrides.keys(),...inferred])].slice(0,MAX_CHAPTER_SOUNDS);
 const setting={woodland:'a quiet woodland',ruins:'an ancient stone ruin',coast:'a wooden harbour pier'}[recipe.biome];
 return cues.map(cue=>{
  // A specific request replaces even the default sound source. For instance,
  // a chest that meows must not also ask the model for a wooden creak.
  const requested=overrides.get(cue);
  const effect=effectFor(cue);
  // Contextual sounds inherit the instrument of the corresponding local cue.
  const instrument=effect==='structure-enter'||effect==='structure-exit'?'gateway':effect?eventEffects[effect][0]:cue;
  const theme=cueTheme(instrument,soundTheme,recipe.soundOverrides);
  const direction=theme?soundDirections[theme]:soundPlan?.prompt;
  const action=effect?eventEffects[effect][1]:descriptions[cue as keyof typeof descriptions];
  // A generic texture alone is too weak to share creature or surface audio.
  // Keep the relevant acoustic context and omit unrelated adventure details.
  const context=effect?.startsWith('enemy-')?recipe.voices.map(v=>v.slice(2)).join(' or '):
   cue==='step-soft'||effect==='structure-enter'||effect==='structure-exit'?setting:'';
  const detail=context?action+(effect?.startsWith('enemy-')?' by a ':' in ')+context:action;
  // Avoid competing sources like wood or metal in an explicit water-drop request.
  const drops=theme==='droplets'?soundDirections.droplets+'. '+(cue==='gateway'?'A cascade of quick bright drops':cue==='hit'?'One deep resonant plop':'Two delicate drops at different pitches'):undefined;
  const sound=requested??drops??(direction?direction+'. Use this sound to imitate: '+detail:action+' in '+setting);
  const style=soundPlan?'':' Warm, close storybook fantasy.';
  const prompt=sound.replace(/[.!?]+$/,'')+'.'+style+' Isolated single sound, immediate onset and short natural decay. No speech, no music.';
  return {cue,duration:2,seed:hashSound(recipe.seed+'|'+recipe.chapter+'|'+cue)%65536,prompt};
 });
}
