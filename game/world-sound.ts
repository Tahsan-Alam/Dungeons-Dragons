/** Store only an approved theme. Free-form story text never becomes a sound prompt. */
export const WORLD_SOUND_THEMES=['fart','bell','bubble'] as const;
export type WorldSoundTheme=typeof WORLD_SOUND_THEMES[number];
export const isWorldSoundTheme=(value:unknown):value is WorldSoundTheme=>WORLD_SOUND_THEMES.some(theme=>theme===value);

const voices:Record<WorldSoundTheme,RegExp>={
 fart:/\b(?:farts?|farting|farty|flatulence|flatulent|whoopee cushions?)\b/i,
 bell:/\b(?:bells?|chimes?|chiming|bell[- ]like)\b/i,
 bubble:/\b(?:bubbles?|bubbly|bubbling)\b/i,
};

/** Require an audio direction, so a bell tower or a bubbling spring alone
 * doesn't replace every character cue. Later directions win. */
export function worldSoundTheme(brief:string):WorldSoundTheme|undefined{
 let selected:WorldSoundTheme|undefined;
 for(const clause of brief.split(/[.!?;,\n]|\b(?:but|instead of)\b/i)){
  const target=/\b(?:sounds?(?:[- ]?effects?)?|sfx|noises?|audio)\b/i.exec(clause);
  if(!target||/\b(?:no|not|never|without|avoid|don['’]t|remove|stop)\b/i.test(clause))continue;
  const before=clause.slice(0,target.index).trimEnd(),after=clause.slice(target.index+target[0].length);
  for(const theme of WORLD_SOUND_THEMES){
   const left=voices[theme].exec(before),right=voices[theme].exec(after);
   const direct=left&&left.index+left[0].length===before.length;
   const instruction=right&&right.index<=48&&/^(?:(?:should|to|are|be|must|all|just|like|as|with|of|into|sounds?|a|the|funny|silly|loud|little|tiny|soft|wet|cartoon|comical)\b|[\s:=-])*$/i.test(after.slice(0,right.index));
   if(direct||instruction){
    selected=theme;
    break;
   }
  }
 }
 return selected;
}
