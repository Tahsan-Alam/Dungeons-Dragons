/** Only these IDs enter saved games and audio recipes. Player prose stays out of fal prompts. */
export const WORLD_SOUND_THEMES=['fart','bell','bubble','thunder','laser','retro','ghost','metal','drum','droplets','water','fire','cat'] as const;
export type WorldSoundTheme=typeof WORLD_SOUND_THEMES[number];
export const isWorldSoundTheme=(value:unknown):value is WorldSoundTheme=>WORLD_SOUND_THEMES.some(theme=>theme===value);

const voices:Record<WorldSoundTheme,RegExp>={
 fart:/\b(?:farts?|farting|farty|flatulence|flatulent|whoopee cushions?)\b/i,
 bell:/\b(?:bells?|chimes?|chiming|bell[- ]like)\b/i,
 bubble:/\b(?:bubbles?|bubbly|bubbling|popping bubbles?)\b/i,
 thunder:/\b(?:thunder(?:ous|storms?|claps?)?|lightning|storms?|stormy)\b/i,
 laser:/\b(?:lasers?|sci[- ]?fi|pew pew|zaps?|blasters?)\b/i,
 retro:/\b(?:8[- ]?bit|arcade|retro|chiptune|pixel)\b/i,
 ghost:/\b(?:ghosts?|ghostly|spooky|haunted|eerie|creepy)\b/i,
 metal:/\b(?:metal(?:lic)?|clangs?|clanging|steel)\b/i,
 drum:/\b(?:drums?|drumming|drumbeats?|percussive)\b/i,
 droplets:/\b(?:water[- ]?(?:drops?|droplets?|drips?)|rain[- ]?drops?|droplets?|dripping water|drops? of water|water dripping)\b/i,
 water:/\b(?:water(?:y)?|ocean|waves?|splash(?:es|ing)?|underwater)\b/i,
 fire:/\b(?:fire|fiery|flames?|crackling|campfire)\b/i,
 cat:/\b(?:cats?|kittens?|meows?|meowing)\b/i,
};

/** Match explicit sound instructions, not incidental scenery such as a bell tower. */
function globalTheme(brief:string):WorldSoundTheme|undefined{
 let selected:WorldSoundTheme|undefined;
 for(const part of brief.split(/[.!?;,\n]|\bbut\b/i)){
  const clause=part.split(/\binstead of\b/i)[0];
  if(/\b(?:no|not|never|without|avoid|don['’]t|remove|stop)\b/i.test(clause))continue;
  const text=clause.replace(/["“”]/g,'').replace(/\binspired by\b/gi,'like')
   .replace(/[-\u2010-\u2014\s]+(?:themed|inspired|based|style)\b/gi,'');
  // Also accept a short, standalone request such as “water drops everywhere”.
  const drops=voices.droplets.exec(text);
  if(drops&&selected==='water'&&/^\s*(?:with|like|especially|including)\s+$/i.test(text.slice(0,drops.index)))selected='droplets';
  if(drops&&/^(?:(?:please|use|add|play|hear|i|want|to|some|only|just|lots|of|little|tiny|soft|falling|gentle)\b|\s)*$/i.test(text.slice(0,drops.index))&&
     /^(?:\s*(?:please|everywhere|for everything))?\s*$/i.test(text.slice(drops.index+drops[0].length)))selected='droplets';
  for(const target of text.matchAll(/\b(?:sounds?(?:[- ]?(?:effects?|fx))?|sfx|noises?|audio)\b/gi)){
   const before=text.slice(0,target.index).trimEnd().replace(/\s+(?:for|as)(?: (?:all|every|my|the|game|in-game))*$/i,''),after=text.slice(target.index+target[0].length);
   for(const theme of WORLD_SOUND_THEMES){
    const direct=new RegExp(voices[theme].source+'$','i').test(before);
    const right=voices[theme].exec(after);
    const instruction=right&&right.index<=48&&/^(?:(?:should|to|are|be|must|all|just|like|as|with|of|into|made|from|using|based|on|sounds?|a|an|the|funny|silly|loud|little|tiny|soft|gentle|falling|mostly|wet|cartoon|comical|deep|rumbling|distant|crashing|echoing|magical|theme|style)\b|[\s:=-])*$/i.test(after.slice(0,right.index));
    if(direct||instruction){
     selected=theme==='water'&&(selected==='droplets'||drops)?'droplets':theme;
     break;
    }
   }
  }
 }
 return selected;
}

export const SOUND_GROUPS=['steps','attacks','chests','doors','creatures','dice'] as const;
export type SoundGroup=typeof SOUND_GROUPS[number];
export type SoundOverrides=Partial<Record<SoundGroup,WorldSoundTheme>>;
export function isSoundOverrides(value:unknown):value is SoundOverrides{
 return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.entries(value).every(
  ([key,theme])=>SOUND_GROUPS.some(group=>group===key)&&isWorldSoundTheme(theme));
}

const names:Record<SoundGroup,RegExp>={
 steps:/\b(?:footsteps?|steps?|walking|walk|movement)\b/i,
 attacks:/\b(?:attacks?|attacking|hits?|weapons?|swords?|combat|arrows?|spells?)\b/i,
 chests:/\b(?:chests?|treasure|loot|shards?)\b/i,
 doors:/\b(?:doors?|gates?|gateways?|passages?|portals?)\b/i,
 creatures:/\b(?:monsters?|creatures?|enemies|enemy|growls?|roars?)\b/i,
 dice:/\b(?:dice|die rolls?|rolling)\b/i,
};

/** Keep specific requests out of the fallback for all the other effects. */
export function soundDirectionsFor(brief:string){
 const overrides:SoundOverrides={},other:string[]=[];
 for(const phrase of brief.split(/[.!?;,\n]|\b(?:and|but|while|then)\b/i)){
  const text=phrase.split(/\binstead of\b/i)[0];
  if(/\b(?:no|not|never|without|avoid|don['’]t|remove|stop)\b/i.test(text))continue;
  const group=SOUND_GROUPS.find(key=>names[key].test(text));
  const global=/\b(?:all|every)\s+(?:the\s+)?(?:sounds?|noises?|effects?|sfx|audio)\b/i.test(text);
  if(group&&!global){
   const [before,after]=text.split(names[group]);
   const explicit=globalTheme(text);
   const forGroup=/\b(?:for|on|when|as)\s+(?:(?:opening|rolling|the|a|my|all|every)\s+)*$/i.test(before);
   const afterGroup=/^\s*(?:[:=-]|(?:should |must )?(?:use|play|make|like|as|be|go)\b)/i.test(after);
   const theme=explicit??(forGroup?globalTheme(before.replace(/\b(?:for|on|when|as)\s+.*$/i,' sounds')):undefined)
    ??(afterGroup?globalTheme('sounds '+after.replace(/^\s*(?:(?:should|must)\s+)?(?:use|play|make|go)\b/i,'')):undefined);
   if(theme){overrides[group]=theme;continue;}
  }
  other.push(text);
 }
 return {theme:globalTheme(other.join('. ')),overrides};
}

// Only strip a whole, recognized instruction from offline story prose. Any
// unrecognized words may be part of the premise, so leave those sentences alone.
export function soundInstruction(sentence:string){
 const {theme,overrides}=soundDirectionsFor(sentence);
 if(!theme&&!Object.keys(overrides).length)return false;
 let rest=sentence;
 for(const pattern of [...Object.values(voices),...Object.values(names)])
  rest=rest.replace(new RegExp(pattern.source,'gi'),' ');
 rest=rest.replace(/\b(?:please|make|use|add|play|hear|like|want|i|all|every|everything|each|to|the|a|an|game|my|on|and|as|with|of|from|into|for|be|must|should|noises?|sounds?|effects?|audio|sfx|fx|themed|inspired|based|everywhere|when|opening|gentle|little|soft|tiny)\b/gi,'');
 return !/[\p{L}\p{N}]/u.test(rest);
}

export function worldSoundTheme(brief:string){return soundDirectionsFor(brief).theme;}

export function cueTheme(cue:string,fallback?:WorldSoundTheme,overrides?:SoundOverrides){
 if(!overrides)return fallback;
 if(cue.startsWith('step-'))return overrides.steps??fallback;
 if(cue.startsWith('dice-'))return overrides.dice??fallback;
 if(cue.startsWith('chest-')||cue.startsWith('shard'))return overrides.chests??fallback;
 if(cue==='gateway')return overrides.doors??fallback;
 if(/^(?:v-|keeper-)/.test(cue))return overrides.creatures??fallback;
 if(/^(?:swing|hit|clash|blade|knife|arrow|quiver|spell|heal|song|roots|shield|guard|release)(?:-|$)/.test(cue))return overrides.attacks??fallback;
 return fallback;
}
