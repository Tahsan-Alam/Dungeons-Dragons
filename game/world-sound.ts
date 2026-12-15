/** Local instruments also work offline. The optional model plan below is for effects only. */
export const WORLD_SOUND_THEMES=['fart','bell','bubble'] as const;
export type WorldSoundTheme=typeof WORLD_SOUND_THEMES[number];
export const isWorldSoundTheme=(value:unknown):value is WorldSoundTheme=>WORLD_SOUND_THEMES.some(theme=>theme===value);

export const MAX_CHAPTER_SOUNDS=10;
// Targets that need context beyond a recording name. The bundled cue remains
// the fallback when a generated version isn't ready.
export const eventEffects={
 'step-grass':['step-soft','One footstep in soft grass'],
 sword:['swing','One short blade swish'],
 'enemy-steps':['step-soft','One creature footfall'],
 'enemy-attack':['swing','One creature striking with a fast rush'],
 'enemy-hurt':['v-monster','One creature flinching in pain'],
 'enemy-defeat':['v-monster','A creature collapsing with a fading sigh'],
 'boss-warning':['keeper-breath','An ominous rising warning before a powerful strike'],
 'boss-release':['release-fire','A powerful attack discharging in one burst'],
 'structure-enter':['step-wood','A door swinging open into an echoing room'],
 'structure-exit':['step-stone','A heavy door closing behind a traveler'],
 'check-pass':['relight','A short rising success chime'],
 'check-fail':['fall','A short falling failure tone'],
 summon:['relight','A creature materializing in a swirl of sparks'],
 rift:['relight','A crackling portal snapping shut'],
 rescue:['chest-unlock','A lock springing open and chains falling away'],
 'wall-break':['clash','A cracked obstacle bursting into fragments'],
 thorns:['roots','A quick scrape through thorny brush'],
 waystone:['relight','An ancient rune awakening with a resonant pulse'],
 landmark:['relight','A magical landmark flaring to life'],
 relic:['shield','A small enchanted relic clicking into place'],
 'world-event':['relight','A sudden atmospheric shift sweeping across the landscape'],
 miss:['swing','A quick passing whoosh without impact'],
 victory:['shard-bell','A brilliant final burst of light'],
 defeat:['fall','A last spark hissing out'],
} as const;
export type EventEffect=keyof typeof eventEffects;
const targets=['all','steps','dice','hit','attack','magic','heal','creature','chest','shard','gateway','shield','fall','potion',
 'turn-yours','turn-foes','keeper-fall','relight','guard','clash','revive','hit-heavy',
 'step-stone','step-water','step-wood','swing-heavy','arrow','knife','spell-fire','song','roots',
 ...(Object.keys(eventEffects) as EventEffect[])] as const;
export type SoundTarget=typeof targets[number];
export interface WorldSoundPlan {
 /** Luna's acoustic direction for unspecified effects. */
 prompt:string;
 /** Explicit requests take precedence over the world and biome. */
 requests:{cue:SoundTarget;prompt:string;enemy?:string}[];
}
const line={type:'string',pattern:'^[^<>\\u0000-\\u001f\\u007f]{1,140}$'};
export const soundPlanSchema={
 type:'object',additionalProperties:false,required:['prompt','requests'],
 properties:{prompt:line,requests:{type:'array',maxItems:MAX_CHAPTER_SOUNDS,items:{
  type:'object',additionalProperties:false,required:['cue','prompt','enemy'],properties:{
   cue:{type:'string',enum:targets},prompt:line,enemy:{anyOf:[{type:'string',pattern:'^[^<>\\u0000-\\u001f]{1,40}$'},{type:'null'}]}
  }
 }}}
};

// Validate again on load and at the solo API boundary. Only short acoustic
// descriptions and known triggers can cross into the provider request.
function soundLine(value:unknown):value is string {
 return typeof value==='string'&&value.length<=140&&/\p{L}/u.test(value)
  &&/^[\p{L}\p{M}\p{N} ,:;.'’“”"()!?–—-]+$/u.test(value)
  &&!/(?:\bwww\.|\w\.\w|\bsk-[a-z0-9]{8})/i.test(value);
}
export function parseWorldSoundPlan(value:unknown):WorldSoundPlan|null {
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==2)return null;
 const {prompt,requests}=value as WorldSoundPlan;
 if(!soundLine(prompt)||!Array.isArray(requests)||requests.length>MAX_CHAPTER_SOUNDS)return null;
 const seen=new Set<string>();
 const clean:WorldSoundPlan['requests']=[];
 for(const item of requests){
  if(!item||typeof item!=='object'||Array.isArray(item)||Object.keys(item).some(k=>!['cue','prompt','enemy'].includes(k))||
    !targets.includes(item.cue)||!soundLine(item.prompt))return null;
  if(item.enemy!=null&&(!item.cue.startsWith('enemy-')||!soundLine(item.enemy)||item.enemy.length>40))return null;
  const enemy=item.enemy?.trim();
  const key=item.cue+'|'+(enemy?.toLowerCase()??'');
  if(seen.has(key))return null;
  seen.add(key);
  clean.push({cue:item.cue,prompt:item.prompt.trim(),...(enemy?{enemy}:{})});
 }
 return {prompt:prompt.trim(),requests:clean};
}

/** Keep approved requests across unrelated revisions, even when the writer
 * omits an existing exception. An explicit replacement or removal may retire it. */
export function chooseSoundPlan(brief:string,proposed?:WorldSoundPlan,previous?:WorldSoundPlan){
 if(!proposed)return previous;
 if(!previous?.requests.length)return proposed;
 const replacing=/\b(?:no|without|remove|stop|instead|replace|all|every|everything|silent|silence)\b/i.test(brief);
 const audio=/\b(?:sounds?|sfx|audio|noises?|effects?|hear|music|silent|silence)\b/i.test(brief);
 if(replacing&&(audio||proposed.requests.some(r=>r.cue==='all')))return proposed;
 const omitted=previous.requests.filter(r=>!proposed.requests.some(n=>n.cue===r.cue&&n.enemy===r.enemy));
 return {...proposed,requests:[...proposed.requests,...omitted].slice(0,MAX_CHAPTER_SOUNDS)};
}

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
