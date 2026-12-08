import type {Biome} from './types.ts';
import {REALM_ENEMY_ART,type RealmEnemyArt} from './realm-encounters.ts';
import type {GameMasterPersonality} from './game-master.ts';
import type {StoryBlueprint} from './creation.ts';

/**
 * World art: the pictures a created world is shown with — one scene for its region (chapter openings, Ask, the world
 * preview, the ending) and a figure for each named creature. Each piece is either curated project art (canvas-approved
 * files in public/art) or a painting made earlier for some world and kept in the asset library (a server image id).
 *
 * The pipeline (server/world-art.ts) first selects from the library and the curated catalogue by how well their tags
 * match the player's brief and the approved plan, with the Game Master's personality as a tie-breaker. Only when the
 * player switched on World art in AI Features, and nothing in the library fits well, does it paint something new —
 * always through the team's style LoRA and a fixed style frame, never in the player's choice of style. Every painted
 * piece keeps a curated fallback, and the browser checks its style before showing it (app/ui/world-art-view.ts).
 * Pictures are presentation only: no rule reads them.
 */

export type CuratedScene='lanternwood'|'reach'|'saltreach';
/** A piece of world art: curated by key, or a painting by server id, with the curated piece shown if it can't be used. */
export type SceneArt={kind:'curated';key:CuratedScene}|{kind:'painted';id:string;fallback:CuratedScene};
export type CreatureArt={kind:'curated';key:RealmEnemyArt}|{kind:'painted';id:string;fallback:RealmEnemyArt};
export interface WorldArt {scene:SceneArt;creatures:Record<string,CreatureArt>}
export type AssetKind='scene'|'creature';
/** A painting in the library, as the server lists it. Tags are the words it was painted for. */
export interface LibraryAsset {id:string;kind:AssetKind;tags:string[];personality:GameMasterPersonality|null}

const PAINTING_ID=/^[a-f0-9]{32}$/;
const PERSONALITIES=['steady','compassionate','severe','mischievous'] as const;
export const isPersonality=(value:unknown):value is GameMasterPersonality=>PERSONALITIES.includes(value as GameMasterPersonality);

/** Curated region scenes. Each has a tale-sized preview and a day and dusk backdrop (public/art/scenes/README.md). */
export const CURATED_SCENES:Record<CuratedScene,{biome:Biome;preview:string;day:string;dusk:string;tags:string[]}>={
 lanternwood:{biome:'woodland',preview:'/art/scenes/tale-lantern.svg',day:'/art/scenes/region-lanternwood-day.svg',dusk:'/art/scenes/region-lanternwood-dusk.svg',
  tags:['forest','wood','tree','grove','glade','lantern','road','path','village','meadow','moss','fern','green','leaf','root','bramble','thorn','hill']},
 reach:{biome:'ruins',preview:'/art/scenes/tale-crown.svg',day:'/art/scenes/region-reach-day.svg',dusk:'/art/scenes/region-reach-dusk.svg',
  tags:['ruin','keep','castle','crown','king','stone','tower','mountain','cliff','ridge','arch','vault','tomb','crypt','throne','fortress','wall','desert']},
 saltreach:{biome:'coast',preview:'/art/scenes/tale-salt.svg',day:'/art/scenes/region-saltreach-day.svg',dusk:'/art/scenes/region-saltreach-dusk.svg',
  tags:['coast','sea','harbour','port','dock','ship','boat','beach','salt','tide','wave','island','shore','lighthouse','reef','cove','fish','pier']},
};
export const SCENE_FOR_REGION:Record<Biome,CuratedScene>={woodland:'lanternwood',ruins:'reach',coast:'saltreach'};

/** The words each curated creature answers to, for matching a creature named in a plan. */
export const CREATURE_TAGS:Record<RealmEnemyArt,string[]>={
 'bramble-imp':['bramble','imp','thorn','briar','sprite','goblin'],'moss-goblin':['moss','goblin','forest','green','gremlin'],
 'thornling':['thorn','thornling','vine','plant','sprout'],'root-guardian':['root','guardian','tree','treant','wood','ent','oak'],
 'clay-sentinel':['clay','sentinel','golem','statue','construct','earth'],'oathbound-guard':['guard','knight','soldier','oath','armour','armor','sentry'],
 'ridge-giant':['giant','ridge','troll','ogre','mountain','stone'],'sealwax-ooze':['ooze','slime','wax','blob','jelly'],
 'mirewisp':['wisp','mire','swamp','bog','marsh','ghost','spirit'],'star-moth':['moth','star','butterfly','insect','night'],
 'mist-eel':['eel','mist','serpent','snake','fog'],'ink-wisp':['ink','wisp','shadow','shade','spirit'],
 'vault-imp':['imp','vault','treasure','gremlin','devil'],'paper-golem':['paper','golem','book','page','library','scroll'],
 'shell-bandit':['bandit','shell','pirate','thief','crab'],'salt-wisp':['salt','wisp','sea','spirit','foam'],
 'crab-knight':['crab','knight','shell','claw','lobster'],'glass-eye':['glass','eye','watcher','orb','crystal'],
 'tide-imp':['tide','imp','sea','water','wave'],'wolf':['wolf','hound','dog','beast','fox'],
 'dragon':['dragon','wyrm','drake','wyvern','fire','scale'],'warden':['warden','tide','guardian','keeper','sea'],
};

/** What each personality brings to a picture: the mood and light it is painted in (never its style), and words it favours in the library. */
export const PERSONALITY_ART:Record<GameMasterPersonality,{mood:string;tags:string[]}>={
 steady:{mood:'calm and balanced, clear even daylight',tags:['calm','clear','day','road','village']},
 compassionate:{mood:'gentle and hopeful, soft warm golden light',tags:['warm','gentle','golden','sunrise','meadow','home']},
 severe:{mood:'stern and foreboding, cold light and long shadows',tags:['cold','storm','dark','shadow','winter','ruin']},
 mischievous:{mood:'playful and whimsical, bright lively colours',tags:['bright','odd','festival','trick','colour','crooked']},
};

const STOP=new Set('a an and are as at be but by for from has have i in into is it its me my of on or our over that the their them then there these they this to under up was we were what when where which while with without would you your chapter world place one two three four five some more very just like called named near far'.split(' '));
const IRREGULAR:Record<string,string>={wolves:'wolf',elves:'elf',dwarves:'dwarf',leaves:'leaf',hooves:'hoof',thieves:'thief',knives:'knife',
 halves:'half',scarves:'scarf',shelves:'shelf',lives:'life',wives:'wife',calves:'calf',men:'man',women:'woman',mice:'mouse',geese:'goose',teeth:'tooth',feet:'foot'};
/** One English plural made singular: tides → tide, foxes → fox, glasses → glass, faeries → faery, wolves → wolf. */
function singular(word:string){
 if(IRREGULAR[word])return IRREGULAR[word];
 if(word.length>4&&word.endsWith('ies'))return word.slice(0,-3)+'y';
 if(word.length>4&&/(?:x|z|ch|sh|ss)es$/.test(word))return word.slice(0,-2);
 if(word.length>3&&word.endsWith('s')&&!/(?:ss|us|is)$/.test(word))return word.slice(0,-1);
 return word;
}
/** Lower-case content words, each made singular, for matching tags. */
export function artWords(text:string):string[]{
 const words=text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g,'').split(/[^a-z]+/).filter(w=>w.length>2&&!STOP.has(w));
 return [...new Set(words.map(singular))];
}
/** The words a world is about: the player's own brief first, then the approved plan's names and places. */
export function worldWords(brief:string,story:StoryBlueprint):string[]{
 return artWords([brief,story.title,story.world,story.locations.join(' '),story.synopsis].join(' '));
}
/** Each distinct creature named in the plan, in chapter order, with the curated art the plan chose for it. */
export function plannedCreatures(story:StoryBlueprint):{name:string;art:RealmEnemyArt}[]{
 const seen=new Map<string,RealmEnemyArt>();
 for(const chapter of story.encounters??[])for(const enemy of chapter.enemies)if(!seen.has(enemy.name))seen.set(enemy.name,enemy.art);
 return [...seen].map(([name,art])=>({name,art}));
}

/** How well a library painting fits: shared words count twice, the same personality once more. */
export function assetScore(asset:Pick<LibraryAsset,'tags'|'personality'>,words:string[],personality:GameMasterPersonality){
 const tags=new Set(asset.tags);
 return words.reduce((score,word)=>score+(tags.has(word)?2:0),0)+(asset.personality===personality?1:0);
}
/** A library scene is used when it shares at least two of the world's words (or one plus the personality). */
export const SCENE_MATCH=4;
/** A library creature is used when every word of the creature's name is in its tags. */
export function creatureMatches(asset:Pick<LibraryAsset,'tags'>,name:string){
 const words=artWords(name);return words.length>0&&words.every(word=>asset.tags.includes(word));
}

export interface WorldArtSelection {
 art:WorldArt;
 /** What nothing in the library fits well: the scene, and creature names, which painting would add. */
 missing:{scene:boolean;creatures:string[]};
}
/** The best art for a world from the library and the curated catalogue. Pure and deterministic. */
export function selectWorldArt(input:{brief:string;story:StoryBlueprint;personality:GameMasterPersonality;library:LibraryAsset[]}):WorldArtSelection{
 const {brief,story,personality,library}=input,words=worldWords(brief,story),fallback=SCENE_FOR_REGION[story.biome];
 const scenes=library.filter(asset=>asset.kind==='scene').map(asset=>({asset,score:assetScore(asset,words,personality)}))
  .sort((a,b)=>b.score-a.score||a.asset.id.localeCompare(b.asset.id));
 const bestScene=scenes[0]&&scenes[0].score>=SCENE_MATCH?scenes[0].asset:undefined;
 const creatures:Record<string,CreatureArt>={},missingCreatures:string[]=[];
 for(const {name,art} of plannedCreatures(story)){
  const found=library.filter(asset=>asset.kind==='creature'&&creatureMatches(asset,name))
   .sort((a,b)=>assetScore(b,words,personality)-assetScore(a,words,personality)||a.id.localeCompare(b.id))[0];
  if(found)creatures[name]={kind:'painted',id:found.id,fallback:art};
  else{creatures[name]={kind:'curated',key:art};missingCreatures.push(name);}
 }
 return {art:{scene:bestScene?{kind:'painted',id:bestScene.id,fallback}:{kind:'curated',key:fallback},creatures},missing:{scene:!bestScene,creatures:missingCreatures}};
}

/** Words that would change the art style. They are removed from anything the player wrote before it reaches the painter. */
const STYLE_WORDS=/\b(photo\w*|realistic|realism|hyper\w*|3d|three[- ]d|render\w*|cgi|octane|unreal|blender|anime|manga|chibi|cartoon\w*|pixel\w*|voxel|low[- ]poly|oil\s*paint\w*|watercolou?r\w*|acrylic|gouache|pastel\w*|sketch\w*|pencil|charcoal|ink\s*drawing|line\s*art|comic\w*|cel[- ]shad\w*|cinematic|hdr|8k|4k|bokeh|film\s*grain|vintage|retro|neon|glitch|vaporwave|painterly|impasto|(?:in\s+the\s+)?style\s+of\s+[\w ]+|in\s+the\s+style\b|art\s*style|drawn\s+like\s+[\w ]+|painted\s+like\s+[\w ]+)\b/gi;
/** A player's words, cleaned for a painting prompt: no style instructions, no markup, at most `max` characters. */
export function styleSafeSubject(text:string,max=180){
 return text.replace(/[<>{}[\]\\|`~^]/g,' ').replace(STYLE_WORDS,' ').replace(/\s+/g,' ').replace(/\s+([,.;:!?])/g,'$1').trim().slice(0,max).replace(/[,;:\s]+$/,'');
}
/** The fixed style frame for world art. It matches the LoRA's training captions and the curated art: flat colour, clean outlines. */
export const WORLD_STYLE='PRSTYLE, flat colour storybook illustration, clean dark outlines, simple flat shapes, limited muted palette';
const SCENE_FRAME='wide landscape establishing view, no people, no figures, no text, no border, no frame, no signature';
const CREATURE_FRAME='full body, whole creature inside the frame, standing, side view, centered, plain white background, no ground, no glow halo, no border, no text, no signature';
/** The prompt for a world's scene: the style frame, the player's subject, the personality's mood and light. */
export function worldScenePrompt(subject:string,personality:GameMasterPersonality){
 return `${WORLD_STYLE}, ${SCENE_FRAME}, ${styleSafeSubject(subject)}, ${PERSONALITY_ART[personality].mood}`;
}
/** The prompt for one creature: the style frame, its name in the world's setting, the personality's mood. */
export function worldCreaturePrompt(name:string,setting:string,personality:GameMasterPersonality){
 return `${WORLD_STYLE}, fantasy creature, ${styleSafeSubject(name,60)} from ${styleSafeSubject(setting,80)}, ${PERSONALITY_ART[personality].mood}, ${CREATURE_FRAME}`;
}
/** The words a new painting is filed under in the library, so later worlds can find it. */
export function libraryTags(kind:AssetKind,words:string[],name?:string){
 return [...new Set([...(name?artWords(name):[]),...words])].slice(0,kind==='scene'?24:12);
}

/** Validates world art from a save, a room or a request; anything unknown is refused, never passed through. */
export function parseWorldArt(value:unknown):WorldArt|null{
 const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
 const scene=(v:unknown):SceneArt|null=>{
  if(!object(v))return null;
  if(v.kind==='curated'&&Object.keys(v).length===2&&Object.hasOwn(CURATED_SCENES,String(v.key)))return {kind:'curated',key:v.key as CuratedScene};
  if(v.kind==='painted'&&Object.keys(v).length===3&&typeof v.id==='string'&&PAINTING_ID.test(v.id)&&Object.hasOwn(CURATED_SCENES,String(v.fallback)))return {kind:'painted',id:v.id,fallback:v.fallback as CuratedScene};
  return null;
 };
 const creature=(v:unknown):CreatureArt|null=>{
  if(!object(v))return null;
  if(v.kind==='curated'&&Object.keys(v).length===2&&REALM_ENEMY_ART.includes(v.key as RealmEnemyArt))return {kind:'curated',key:v.key as RealmEnemyArt};
  if(v.kind==='painted'&&Object.keys(v).length===3&&typeof v.id==='string'&&PAINTING_ID.test(v.id)&&REALM_ENEMY_ART.includes(v.fallback as RealmEnemyArt))return {kind:'painted',id:v.id,fallback:v.fallback as RealmEnemyArt};
  return null;
 };
 if(!object(value)||Object.keys(value).length!==2||!object(value.creatures))return null;
 const parsedScene=scene(value.scene);if(!parsedScene)return null;
 const entries=Object.entries(value.creatures);if(entries.length>12)return null;
 const creatures:Record<string,CreatureArt>={};
 for(const [name,art] of entries){
  const parsed=creature(art);
  if(!parsed||!name.trim()||name.length>40||/[<>\u0000-\u001f\u007f]/.test(name))return null;
  creatures[name]=parsed;
 }
 return {scene:parsedScene,creatures};
}
/** The painting id for a named creature in a world, if it has one (the engine copies it to the creature, for display only). */
export function creaturePainting(story:Pick<StoryBlueprint,'art'>|undefined,name:string){
 const art=story?.art?.creatures[name];return art?.kind==='painted'?art.id:undefined;
}
