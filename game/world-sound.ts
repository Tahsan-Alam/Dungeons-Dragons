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
export function worldSoundTheme(brief:string):WorldSoundTheme|undefined{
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
