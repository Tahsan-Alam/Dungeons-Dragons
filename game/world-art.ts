import type {Biome} from './types.ts';
import {REALM_ENEMY_ART,type RealmEnemyArt} from './realm-encounters.ts';
import type {GameMasterPersonality} from './game-master.ts';
import type {StoryBlueprint} from './creation.ts';
import type {WorldColor} from './world-color.ts';
import type {WorldTheme} from './world-theme.ts';
import {artPhrase,chooseVariant,compatibleArt,SHEET_TAG} from './art-match.ts';
export {artPhrase,artThemeKey,isSheetAsset,libraryTheme} from './art-match.ts';

/**
 * World art: the pictures a created world is shown with — one scene for its region (chapter openings, Ask, the world
 * preview, the ending), a figure for each named creature and an optional sheet of four board props for themed worlds.
 * Each piece is either curated project art (canvas-approved
 * files in public/art) or a painting made earlier for some world and kept in the asset library (a server image id).
 *
 * The pipeline (server/world-art.ts) first selects from the library and the curated catalogue by how well their tags
 * match the player's brief and the approved plan, with the Game Master's personality as a tie-breaker. Only when the
 * player switched on World art in AI Features, and nothing in the library fits well, does it paint something new.
 * The player's request decides what is painted (subject, body shape, features, colours they name); the game decides only
 * the colour treatment and light, in the prompt and again in the browser (app/ui/art-grade.ts). A body shape the
 * player asked for is enforced: a blob is never shown as a figure on two legs (app/ui/shape-check.ts). Every painted
 * piece keeps a curated fallback for anything that fails those checks (app/ui/world-art-view.ts).
 * Pictures are presentation only: no rule reads them.
 */

export type CuratedScene='lanternwood'|'reach'|'saltreach';
/** A piece of world art: curated by key, or a painting by server id, with the curated piece shown if it can't be used. */
export type SceneArt={kind:'curated';key:CuratedScene}|{kind:'painted';id:string;fallback:CuratedScene};
export type CreatureArt={kind:'curated';key:RealmEnemyArt}|{kind:'painted';id:string;fallback:RealmEnemyArt};
/** Sheet quadrants, in reading order: tree, wall, rock, closed treasure chest. */
export interface WorldArt {scene:SceneArt;creatures:Record<string,CreatureArt>;sheet?:string}
export type AssetKind='scene'|'creature';
/** The body a creature must have, when the player's words (or its name) say so. Enforced in the prompt and by a silhouette check. */
export type CreatureShape='blob'|'serpent'|'quadruped'|'winged'|'humanoid';
/** A painting in the library, as the server lists it. Tags are the words it was painted for. */
export interface LibraryAsset {id:string;kind:AssetKind;subject?:string;tags:string[];personality:GameMasterPersonality|null;useCount?:number;lastUsed?:number}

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
/** A loosely described scene needs at least two shared words. */
export const SCENE_MATCH=4;
/** A library creature is used when every word of the creature's name is in its tags and, when the player asked for a
    body shape, it was painted (and checked) for that shape. */
export function creatureMatches(asset:Pick<LibraryAsset,'tags'>,name:string,shape?:CreatureShape){
 const words=artWords(name);
 return words.length>0&&words.every(word=>asset.tags.includes(word))&&(!shape||asset.tags.includes(`shape:${shape}`));
}

export interface WorldArtSelection {
 art:WorldArt;
 /** What nothing in the library fits well: the scene, and creature names, which painting would add. */
 missing:{scene:boolean;creatures:string[]};
}
// Preserve the full art direction in a reserved tag. A changed prop or palette
// must not match the old sheet even if the theme still has the same name.
// The library's subject column truncates long descriptions at 240 characters.
function themeTag(theme:WorldTheme){
 const {name,motif,ground,water,accent,highlight,tree,wall,rock,chest}=theme;
 return 'theme:'+JSON.stringify([name,motif,ground,water,accent,highlight,tree,wall,rock,chest]).toLowerCase();
}
// Search tags omit small words and counts. In particular they cannot tell a
// tower with windows from one without, or two red towers from three blue ones.
const precise=/\d|\b(?:no|not|never|without|avoid|except|only|exclude|excluding|omit|one|two|three|four|five|six|seven|eight|nine|ten|red|orange|yellow|gold|green|teal|blue|purple|violet|lavender|magenta|cyan|pink|black|white|gray|grey|brown|silver)\b/i;
function sceneScorer(brief:string,story:StoryBlueprint,personality:GameMasterPersonality){
 const description=sceneDescription(brief,story)||sceneSubject(brief,story);
 const place=artWords(description),phrase=artPhrase(description);
 const strict=!!story.landscape||precise.test(description);
 return (asset:LibraryAsset)=>{
  const subject=asset.subject??'';
  // sceneSubject appends the world and place names. D1 can cut off that
  // suffix, so first recognize a complete brief even without the final colon.
  const split=subject.lastIndexOf('. ',subject.lastIndexOf(': '));
  const original=split<0?subject:subject.slice(0,split);
  const truncated=subject.length===240&&split<0&&subject.startsWith(description+'. ');
  if(phrase&&(truncated||original===description||artPhrase(original)===phrase))
   return 2*(place.length+1)+Number(personality===asset.personality);
  if(strict||precise.test(original))return;
  const score=assetScore(asset,place,personality);
  if(score>=SCENE_MATCH&&score>=2*Math.ceil(place.length*.75))return score;
 };
}
/** The best art for a world from the library and the curated catalogue. Pure and deterministic. */
export function selectWorldArt(input:{brief:string;story:StoryBlueprint;personality:GameMasterPersonality;library:LibraryAsset[];seed?:string}):WorldArtSelection{
 const {brief,story,personality,seed=story.world+'\n'+story.title}=input,fallback=SCENE_FOR_REGION[story.biome];
 // A tinted world can recolour any matching painting locally. Other worlds
 // should never inherit a deliberately monochrome scene or creature by accident.
 const library=compatibleArt(input.library.filter(asset=>PAINTING_ID.test(asset.id)
  &&(story.worldColor||!asset.tags.some(tag=>tag.startsWith('palette:')))),story.visualTheme);
 const sheet=chooseVariant(library.sheet,'sheet:'+seed,()=>0)?.id;
 const bestScene=chooseVariant(library.scene,'scene:'+seed,sceneScorer(brief,story,personality));
 const creatures:Record<string,CreatureArt>={},missingCreatures:string[]=[];
 for(const {name,art} of plannedCreatures(story)){
  const request=creatureRequest(brief,story,name),shape=creatureShape(`${name}. ${request}`);
  // Legacy tags may also contain every other monster in the world. Check the
  // original subject, including explicit colours, counts and exclusions.
  const prefix=name+': ',details=artPhrase(request);
  const found=chooseVariant(library.creature,name+':'+seed,asset=>{
   const mood=Number(asset.personality===personality);
   if(asset.subject===undefined)return !appearanceOf(story,name)&&creatureMatches(asset,name,shape)?mood:undefined;
   if(!asset.subject.startsWith(prefix)||shape&&!asset.tags.includes('shape:'+shape))return;
   if(!request)return 2+mood;
   if(prefix.length+request.length<=240&&details===artPhrase(asset.subject.slice(prefix.length)))return 2+mood;
  });
  if(found)creatures[name]={kind:'painted',id:found.id,fallback:art};
  else{creatures[name]={kind:'curated',key:art};missingCreatures.push(name);}
 }
 return {art:{scene:bestScene?{kind:'painted',id:bestScene.id,fallback}:{kind:'curated',key:fallback},creatures,...(sheet?{sheet}:{})},missing:{scene:!bestScene,creatures:missingCreatures}};
}

/* Prompts. The player's request comes first and decides what is painted: the subject, its shape, its features and any
   colours they name. The game's rule comes second and covers only colour treatment and light (COLOUR_RULE); the browser
   then applies that rule to the finished picture (app/ui/art-grade.ts). Only words about rendering technique, lighting
   effects or medium are removed from the player's text, since those are the game's to decide. */
const RENDER_WORDS=/\b(photo\w*|photoreal\w*|realistic|realism|hyper[- ]?real\w*|3d|three[- ]d|render\w*|cgi|octane|unreal\s*engine|blender|ray[- ]?trac\w*|hdr|8k|4k|bokeh|depth\s+of\s+field|film\s*grain|lens\s*flare|cinematic(?:\s+lighting)?|volumetric(?:\s+lighting)?|studio\s+lighting|dramatic\s+lighting|rim\s+light\w*|god\s*rays|bloom|oil\s*paint\w*|watercolou?r\w*|acrylic|gouache|impasto|airbrush\w*|sepia|monochrome|gr[ae]yscale|vaporwave|synthwave)\b/gi;
/** A player's words, cleaned for a painting prompt: no rendering or lighting instructions, no markup, at most `max` characters. */
export function styleSafeSubject(text:string,max=180){
 return text.replace(/[<>{}[\]\\|`~^]/g,' ').replace(RENDER_WORDS,' ').replace(/\s+/g,' ').replace(/\s+([,.;:!?])/g,'$1').replace(/(?:,\s*){2,}/g,', ').trim().slice(0,max).replace(/[,;:\s]+$/,'');
}
/** The game's rule for every generated picture: how colour and light are rendered, never what is drawn. */
export const COLOUR_RULE='rendered with flat colour fills and only minimal soft gradients, soft even storybook lighting, muted harmonious palette';
/** The LoRA trigger. It is kept at reduced strength (server/ai-image.ts) so it carries colour and light rather than body shapes. */
export const STYLE_TRIGGER='PRSTYLE';

/** Each body shape, in words the painter cannot read as a person; the checks in app/ui/shape-check.ts enforce it. */
export const SHAPE_BODY:Record<CreatureShape,string>={
 blob:'its body is one single rounded blob shape with no legs, no feet, no arms and no hands, not humanoid, not a person, no clothing, holding nothing',
 serpent:'its body is one long limbless serpentine shape with no legs and no arms, not humanoid, not a person, no clothing',
 quadruped:'an animal on four legs with a horizontal body, not standing upright, not humanoid, not a person, no clothing',
 winged:'a winged creature, with the specified body and wings',
 humanoid:'an upright humanoid body',
};
// Checked in this order, so the player's explicit words win: "a humanoid slime" stays humanoid, "a slime wolf" a blob.
const SHAPE_WORDS:[CreatureShape,RegExp][]=[
 ['humanoid',/\b(humanoid|bipedal|two[- ]legged|walks? upright|person|man|woman|knight|soldier|warrior|bandit|goblin|troll|ogre|giant)\b/],
 ['blob',/\b(blob\w*|slime\w*|ooze\w*|jell(?:y|ies)|gelatinous|sphere|spherical|orb|ball|globe|round(?:ed)? (?:body|shape|form)|bubble|amoeba|puddle|droplet|mound)\b/],
 ['serpent',/\b(serpent\w*|snake\w*|worm\w*|eel|eels|limbless|slither\w*|naga)\b/],
 ['quadruped',/\b(four[- ]legged|quadruped|hound\w*|wol(?:f|ves)|dog\w*|cat|cats|bear\w*|boar\w*|beast\w*|lizard\w*|horse\w*|stag\w*|fox\w*|tiger\w*|lion\w*)\b/],
 ['winged',/\b(winged|wings?|bird\w*|bats?|moths?|butterfl\w*|flying)\b/],
];
/** The body shape a creature's description asks for, if any. */
export function creatureShape(text:string):CreatureShape|undefined{
 const lower=text.toLowerCase().replace(/\b(?:no|not|non|without)[- ]+(?:a |any )?(?:humanoid|human|person|wings?|arms?|legs?|clothing)\b/g,'');
 return SHAPE_WORDS.find(([,pattern])=>pattern.test(lower))?.[0];
}
const sentences=(text:string)=>text.split(/(?<=[.!?;])\s+|\n+/).map(s=>s.trim()).filter(Boolean);
// In a themed plan, standalone chest edits belong to the prop sheet. Avoid
// feeding e.g. "paint a wolf on the chest" into the wolf's own description.
const chestEdit=/^(?:(?:please|also|then) )*(?:(?:make|paint|change|turn|replace|give|recolour|recolor|decorate|redesign) (?:only )?)?(?:(?:the|a|our|this|that|all) )?(?:treasure |loot )?(?:chests?|coffers?)\b/i;
function sceneLines(brief:string,story:StoryBlueprint){
 const lines=sentences(brief);
 if(!story.visualTheme)return lines;
 return lines.filter(line=>!chestEdit.test(line)&&!/^paint .+ on (?:the |a )?(?:treasure )?chest\b/i.test(line));
}
/** Whether a sentence is about a creature: it names it, or uses its main noun ("the slime" for Prism Slime). A word it
    merely shares ("glass towers" and a Glass Wolf) does not count. */
function mentionsCreature(sentence:string,name:string){
 const words=artWords(name),said=artWords(sentence);
 return words.length>0&&(words.every(w=>said.includes(w))||said.includes(words.at(-1)!));
}
function appearanceOf(story:StoryBlueprint,name:string){
 return story.encounters?.flatMap(c=>c.enemies).find(e=>e.name===name&&e.appearance)?.appearance;
}
/** Everything the player (and the approved plan) said about one creature: sentences of the brief that name it or a word
    of its name, and plan events that describe it. This is what its painting is made from. */
export function creatureRequest(brief:string,story:StoryBlueprint,name:string){
 // The approved description incorporates revisions and resolves pronouns.
 const approved=appearanceOf(story,name);
 if(approved)return approved;
 const others=plannedCreatures(story).filter(c=>c.name!==name);
 const mentions=(s:string)=>mentionsCreature(s,name)&&(!others.some(c=>s.toLowerCase().includes(c.name.toLowerCase()))||s.toLowerCase().includes(name.toLowerCase()));
 const lines=sceneLines(brief,story);
 const said=lines.filter((s,i)=>mentions(s)||i>0&&/^(?:it|its|they|their)\b/i.test(s)&&mentions(lines[i-1]));
 const events=(story.encounters??[]).filter(c=>c.enemies.some(e=>e.name===name)).flatMap(c=>c.event?[c.event.description]:[]).filter(mentions);
 const own=[...said,...events];
 // A plan event about the only creature in its chapter describes it even without its name ("a glossy blob…").
 if(!events.length)for(const c of story.encounters??[])if(c.event&&c.enemies.length===1&&c.enemies[0].name===name)own.push(c.event.description);
 return [...new Set(own)].join(' ');
}
/** What the scene shows: the player's words about the place (not the creatures, which have their own pictures), then the world and its places. */
function sceneDescription(brief:string,story:StoryBlueprint){
 const creatures=plannedCreatures(story);
 const lines=sceneLines(brief,story);
 return story.landscape??lines.filter((s,i)=>!creatures.some(c=>mentionsCreature(s,c.name)||i>0&&/^(?:it|its|they|their)\b/i.test(s)&&mentionsCreature(lines[i-1],c.name))).join(' ');
}
export function sceneSubject(brief:string,story:StoryBlueprint){
 return [sceneDescription(brief,story),`${story.world}: ${story.locations.join(', ')}`].filter(Boolean).join('. ');
}
const SCENE_FRAME='a wide landscape establishing view of the place, no characters, no creatures, no people, no text, no border, no frame, no signature';
const CREATURE_FRAME='full body, the whole creature inside the frame, centered, plain white background, no ground, no scenery, no text, no border, no signature';
function themeDirection(theme:WorldTheme,color?:WorldColor){
 const palette=color?`use shades of ${color}`:`palette ${theme.ground}, ${theme.water}, ${theme.accent}, ${theme.highlight}`;
 return `Make the ${styleSafeSubject(theme.name)} theme unmistakable in the shapes and materials, ${palette}`;
}
/** One reusable cutout per quadrant. The client can fall back to local props
 * without requesting more paintings when a cutout is unusable. */
export function worldSheetPrompt(theme:WorldTheme,color?:WorldColor){
 return [STYLE_TRIGGER,'square 2x2 game sprite sheet of exactly four separate upright objects',themeDirection(theme,color),
  `top left tree: ${styleSafeSubject(theme.tree)}`,`top right single wall segment: ${styleSafeSubject(theme.wall)}`,
  `bottom left rock: ${styleSafeSubject(theme.rock)}`,`bottom right closed treasure chest: ${styleSafeSubject(theme.chest)}`,
  'one whole outlined object centered in each equal quadrant, consistent front view slightly from above, fully isolated, bold silhouettes',
  'solid pure white background, generous blank white margins on all four sides of EACH object including wide white gutters across the center',
  'no borders, no grid lines, no labels, no letters or text, no floor, no shadows, no people or extra objects',COLOUR_RULE].join(', ');
}
/** The prompt for a world's scene: the player's place first, then the framing, then the colour and light rule and the personality's mood. */
const compositions=['a low view past foreground silhouettes','a high overlook with a winding path into the distance','a sweeping panorama framed on one side','an eye-level view through a natural opening'];
export function worldScenePrompt(subject:string,personality:GameMasterPersonality,color?:WorldColor,theme?:WorldTheme,variation?:number){
 const depth=variation===undefined?'':`Painted Realms storybook illustration with layered depth, ${compositions[variation%compositions.length]}, a distinct midground landmark and distant atmospheric silhouettes`;
 const palette=color?`use shades of ${color} throughout the entire landscape including sky, ground, water, foliage and buildings`:'';
 const setting=theme?`${themeDirection(theme,color)}. Landscape motifs: ${[theme.tree,theme.wall,theme.rock].map(item=>styleSafeSubject(item)).join(', ')}`:'';
 return [STYLE_TRIGGER,styleSafeSubject(subject,320),setting,palette,depth,SCENE_FRAME,COLOUR_RULE,PERSONALITY_ART[personality].mood].filter(Boolean).join(', ');
}
/** The prompt for one creature: the player's description of it first, its body shape stated plainly, the framing the
    cut-out needs, then the colour and light rule and the personality's mood. */
export function worldCreaturePrompt(name:string,request:string,personality:GameMasterPersonality,color?:WorldColor,theme?:WorldTheme){
 const shape=creatureShape(`${name}. ${request}`),said=styleSafeSubject(request,300);
 const palette=color?`use shades of ${color} throughout the creature, keep the background pure white`:'';
 const details=theme?`${themeDirection(theme,color)} in the creature's own detailing while preserving its specified body, features and colors`:'';
 return [STYLE_TRIGGER,`a fantasy creature called ${styleSafeSubject(name,60)}`,said,palette,shape?SHAPE_BODY[shape]:'',details,CREATURE_FRAME,COLOUR_RULE,PERSONALITY_ART[personality].mood].filter(Boolean).join(', ');
}
/** The words a new painting is filed under in the library, so later worlds can find it; a creature also carries its shape. */
export function libraryTags(kind:AssetKind|'sheet',words:string[],name?:string,shape?:CreatureShape,color?:WorldColor,theme?:WorldTheme){
 const tags=[...(kind==='sheet'?[SHEET_TAG]:[]),...(theme?[themeTag(theme)]:[]),...(color?[`palette:${color}`]:[]),...(shape?[`shape:${shape}`]:[])];
 return [...new Set([...tags,...(name?artWords(name):[]),...words])].slice(0,kind==='creature'?16:24);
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
 if(!object(value)||Object.keys(value).length!==('sheet' in value?3:2)||!object(value.creatures))return null;
 if('sheet' in value&&(typeof value.sheet!=='string'||!PAINTING_ID.test(value.sheet)))return null;
 const parsedScene=scene(value.scene);if(!parsedScene)return null;
 const entries=Object.entries(value.creatures);if(entries.length>12)return null;
 const creatures:Record<string,CreatureArt>={};
 for(const [name,art] of entries){
  const parsed=creature(art);
  if(!parsed||!name.trim()||name.length>40||/[<>\u0000-\u001f\u007f]/.test(name))return null;
  creatures[name]=parsed;
 }
 return {scene:parsedScene,creatures,...(typeof value.sheet==='string'?{sheet:value.sheet}:{})};
}
/** The painting id for a named creature in a world, if it has one (the engine copies it to the creature, for display only). */
export function creaturePainting(story:Pick<StoryBlueprint,'art'>|undefined,name:string){
 const art=story?.art?.creatures[name];return art?.kind==='painted'?art.id:undefined;
}
