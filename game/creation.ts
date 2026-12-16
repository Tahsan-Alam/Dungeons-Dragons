import {PLAYER_PROMPT_LIMIT,promptLength} from './player-prompt.ts';
import {characterName,GUIDES,GUISES,INSPIRATIONS,isGuise,isTemperament,rollHero,rollMaster,type Guise,type MasterDesign} from './creator-rolls.ts';
import type {Biome,HeroClass} from './types.ts';
import {HERO_CLASSES} from './types.ts';
import {HERO_COLORS} from './types.ts';
import {chapterStructuresSchema,parseChapterStructures,type ChapterStructure} from './structure-recipe.ts';
import {asksGameMasterOrigin,GAME_MASTER_ORIGIN_REDIRECT,isGameMasterPersonality,isLegacyGameMasterProfile,normalizeGameMasterName,gameMasterDisposition,gameMasterPolicy,gameMasterProfile,revealsGameMasterOrigin,type GameMasterPersonality} from './game-master.ts';
import {parseRealmChapters,realmChaptersSchema,type RealmChapter} from './realm-encounters.ts';
import {parseWorldArt,type WorldArt} from './world-art.ts';
import {isWorldColor,worldColor,type WorldColor} from './world-color.ts';
import {isDrawing,type Drawing} from './hero-look.ts';
import {chooseSoundPlan,parseWorldSoundPlan,soundPlanSchema,type WorldSoundPlan,isWorldSoundTheme,soundDirectionsFor,isSoundOverrides,type SoundOverrides,type WorldSoundTheme} from './world-sound.ts';
import {chooseWorldTheme,parseWorldTheme,resetsTheme,worldThemeSchema,type WorldTheme} from './world-theme.ts';
import {allowsOptionalStructures,excludesOptionalStructures,excludesStructures,namedFoe,realmFixture} from './realm-fixture.ts';
import {chapterStructureRequests,mentionsStructure,reconcileChapterStructures} from './chapter-requests.ts';
import {isMasterVoice,type MasterVoice} from './master-voice.ts';

export const TRAITS={
 personality:['Sarcastic','Bubbly','Compassionate','Mysterious','Playful','Stoic','Curious','Dramatic','Courageous','Gentle'],
 speakingStyle:['Soft-spoken','Theatrical','Dry wit','Poetic','Conversational','Whispery','Booming','Quick-witted','Measured','Lyrical'],
 appearance:['Starry robes','Travel cloak','Clockwork','Woodland','Seafaring','Moonlit','Scholarly','Regal'],
 background:['Wanderer','Scholar','Guardian','Outcast','Artisan','Courtier','Sailor','Healer','Treasure hunter','Apprentice'],
} as const;
export type TraitCategory=keyof typeof TRAITS;
export type TraitSelection=Partial<Record<TraitCategory,string[]>>;
export const NARRATOR_FORMS=['spirit','human','cat','owl','fox','dragon'] as const;
export const NARRATOR_ACCESSORIES=['none','glasses','crown','hood'] as const;
export const NARRATOR_VOICES=['vesper','willow','stone','marin','cedar','gleam','meridian'] as const;
export interface NarratorAvatar {form:typeof NARRATOR_FORMS[number];accessory:typeof NARRATOR_ACCESSORIES[number];}
export interface NarratorProfile {name:string;persona:string;personality:string[];speakingStyle:string[];appearance:string[];model:HeroClass;color:string;avatar?:NarratorAvatar;voice?:typeof NARRATOR_VOICES[number];voiceStyle?:MasterVoice;portrait?:string;disposition?:GameMasterPersonality;guise?:Guise;displayName?:string;temperament?:string;}
export interface StoryBlueprint {title:string;landscape?:string;synopsis:string;timeline:string;world:string;locations:string[];biome:Biome;structures?:ChapterStructure[];encounters?:RealmChapter[];allowOptionalStructures?:boolean;
 /** The pictures chosen or painted for this world (game/world-art.ts); presentation only. */ art?:WorldArt;worldColor?:WorldColor;soundTheme?:WorldSoundTheme;soundOverrides?:SoundOverrides;soundPlan?:WorldSoundPlan;
 /** Default scenery records an explicit reset, even if earlier themed names remain in the story. */
 visualTheme?:WorldTheme;defaultScenery?:true;}
export interface HeroProfile {look?:Drawing;name:string;background:string;personality:string[];heroClass:HeroClass;color:string;
 /** A painted portrait the player chose for their own hero (app/api/ai/paint), as a server id. Presentation only. */
 portrait?:string;}
export interface AdventureBlueprint {narrator:NarratorProfile;story:StoryBlueprint;hero:HeroProfile;}
export const WORLD_PROMPT_LIMIT=PLAYER_PROMPT_LIMIT;
export type CreationAction='master'|'story'|'heroes'|'hero'|'trait'|'guide';
export type CreatorFocus='story'|'hero';
export interface CreatorProposal {baseVersion:number;narrator:null;story:StoryBlueprint|null;hero:HeroProfile|null;}
export interface CreatorGuide {proposal:CreatorProposal|null;}
export interface CreationRequest {action:CreationAction;roll?:number;scope:string;requestId:string;enabled:boolean;prompt:string;message:string;traits:TraitSelection;focus?:CreatorFocus;draftVersion?:number;guideNarrator?:NarratorProfile;narrator?:NarratorProfile;story?:StoryBlueprint;hero?:HeroProfile;category?:TraitCategory;value?:string;history:{role:'player'|'narrator';text:string}[];}
export interface CreationResult {source:'fixture'|'openai';reply:string;master?:MasterDesign;story?:StoryBlueprint;heroes?:HeroProfile[];hero?:HeroProfile;guide?:CreatorGuide;trait?:{accepted:boolean;value:string;suggestion:string};}
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const prose=(value:unknown):unknown=>typeof value==='string'?value.replace(/[\r\n\t]+/g,' ').replace(/ {2,}/g,' ').trim():Array.isArray(value)?value.map(prose):object(value)?Object.fromEntries(Object.entries(value).map(([key,item])=>[key,prose(item)])):value;
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>k in v);
export const creationText=(v:unknown,max:number):v is string=>typeof v==='string'&&!!v.trim()&&v.length<=max&&!/[<>\u0000-\u001f\u007f]/.test(v);
const list=(v:unknown,max=3)=>Array.isArray(v)&&v.length>0&&v.length<=max&&v.every(x=>creationText(x,40))&&new Set(v.map(x=>x.toLowerCase())).size===v.length;
const model=(v:unknown)=>(HERO_CLASSES as readonly string[]).includes(String(v));
/** Ids of painted Game Master portraits: 32 lowercase hex characters. */
export const isPortraitId=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
export function parseNarrator(v:unknown,editing=false):NarratorProfile|null {
 if(object(v)&&'disposition'in v){
  if(!isGameMasterPersonality(v.disposition))return null;
  const displayName=normalizeGameMasterName(v.displayName);
  if('displayName'in v&&!displayName)return null;
  if(v.guise!==undefined&&!isGuise(v.guise))return null;
  if(v.portrait!==undefined&&(!v.guise||!isPortraitId(v.portrait)))return null;
  if(v.temperament!==undefined&&!isTemperament(v.temperament))return null;
  const fixed=gameMasterProfile(v.disposition,displayName,v.guise,v.temperament);
  if(isPortraitId(v.portrait))fixed.portrait=v.portrait;
  if(isMasterVoice(v.voiceStyle)&&v.guise)fixed.voiceStyle=v.voiceStyle;
  const hadFixedName=!displayName&&isLegacyGameMasterProfile(v.name,v.persona);
  const comparable:Record<string,unknown>=hadFixedName?{...v,name:fixed.name,persona:fixed.persona}:{...v,...(displayName?{displayName}:{})};
  return exact(comparable,Object.keys(fixed))&&Object.entries(fixed).every(([key,value])=>JSON.stringify(value)===JSON.stringify(comparable[key]))?fixed:null;
 }
 v=prose(v);const text=(value:unknown,max:number)=>creationText(value,max)||(editing&&value===''),traits=(value:unknown)=>list(value)||(editing&&Array.isArray(value)&&value.length===0);
 if(!object(v)||!exact(v,['name','persona','personality','speakingStyle','appearance','model','color',...('avatar'in v?['avatar']:[]),...('voice'in v?['voice']:[]),...('portrait'in v?['portrait']:[])])||!text(v.name,28)||!text(v.persona,240)||!traits(v.personality)||!traits(v.speakingStyle)||!traits(v.appearance)||!model(v.model)||!HERO_COLORS.includes(String(v.color)))return null;
 if(v.avatar!==undefined&&(!object(v.avatar)||!exact(v.avatar,['form','accessory'])||!NARRATOR_FORMS.includes(v.avatar.form as NarratorAvatar['form'])||!NARRATOR_ACCESSORIES.includes(v.avatar.accessory as NarratorAvatar['accessory'])))return null;
 if(v.voice!==undefined&&!NARRATOR_VOICES.includes(v.voice as NarratorProfile['voice']&string))return null;
 // A painted portrait is only ever an id the server issued (app/api/ai/paint); the picture itself never travels in a save.
 if(v.portrait!==undefined&&!isPortraitId(v.portrait))return null;
 return structuredClone(v) as unknown as NarratorProfile;
}
const storyFields=['title','synopsis','timeline','world','locations','biome'];
const storyOptions=['landscape','structures','encounters','allowOptionalStructures','art','worldColor','soundTheme','soundOverrides','soundPlan','visualTheme','defaultScenery'];
export function parseStory(v:unknown,editing=false):StoryBlueprint|null {
 v=prose(v);const text=(value:unknown,max:number)=>creationText(value,max)||(editing&&value==='');
 if(!object(v)||!exact(v,[...storyFields,...storyOptions.filter(field=>Object.hasOwn(v,field))]))return null;
 if(!text(v.title,80)||!text(v.synopsis,700)||!text(v.timeline,80)||!text(v.world,80)||!Array.isArray(v.locations)||v.locations.length<1||v.locations.length>('encounters' in v?5:4)||!v.locations.every(l=>text(l,60))||!['woodland','ruins','coast'].includes(String(v.biome)))return null;
 if('soundOverrides' in v&&!isSoundOverrides(v.soundOverrides))return null;
 if(('worldColor' in v&&!isWorldColor(v.worldColor))||('soundTheme' in v&&!isWorldSoundTheme(v.soundTheme)))return null;
 if(v.landscape!=null&&!creationText(v.landscape,220))return null;
 const cleanStory={...v};
 if('soundPlan' in v){
  const plan=parseWorldSoundPlan(v.soundPlan);
  if(!plan)return null;
  cleanStory.soundPlan=plan;
 }
 if(cleanStory.landscape===null)delete cleanStory.landscape;
 if('defaultScenery' in v&&(v.defaultScenery!==true||v.visualTheme!=null))return null;
 if(v.visualTheme===null)delete cleanStory.visualTheme;
 else if('visualTheme' in v){
  const theme=parseWorldTheme(v.visualTheme);
  if(!theme)return null;
  cleanStory.visualTheme=theme;
 }
 const structures='structures' in v?parseChapterStructures(v.structures):undefined;
 const encounters='encounters' in v?parseRealmChapters(v.encounters):undefined;
 const art='art' in v?parseWorldArt(v.art):undefined;
 if(structures===null||encounters===null||art===null||(v.allowOptionalStructures!==undefined&&typeof v.allowOptionalStructures!=='boolean'))return null;
 return {...structuredClone(cleanStory),...(structures?{structures}:{}),...(encounters?{encounters}:{}),...(art?{art}:{})} as unknown as StoryBlueprint;
}
/** Only keep supported presentation choices in the shared save. The player
 * can change one on a later revision without discarding the other. */
export function worldPresentation(story:StoryBlueprint,brief:string,previous?:StoryBlueprint|null):StoryBlueprint{
 const next={...story};
 const color=worldColor(brief)??previous?.worldColor;
 // A request about just one cue must not retune the entire local score.
 const plan=chooseSoundPlan(brief,story.soundPlan,previous?.soundPlan);
 if(plan)next.soundPlan=plan;
 const global=plan?.requests.find(r=>r.cue==='all');
 const previousGlobal=previous?.soundPlan?.requests.find(r=>r.cue==='all');
 const {theme:requested,overrides}=soundDirectionsFor(brief);
 let sound=previous?.soundTheme;
 if(global?.prompt!==previousGlobal?.prompt)sound=undefined;
 if(!plan?.requests.length||global)sound=requested??sound;
 const settings={...(requested||global?.prompt!==previousGlobal?.prompt?{}:previous?.soundOverrides??story.soundOverrides),...overrides};
 if(Object.keys(settings).length)next.soundOverrides=settings;
 else delete next.soundOverrides;
 if(color)next.worldColor=color;
 if(sound)next.soundTheme=sound;else delete next.soundTheme;
 const theme=chooseWorldTheme(brief,story.visualTheme,previous);
 if(resetsTheme(brief)||!theme&&previous?.defaultScenery){
  delete next.visualTheme;
  next.defaultScenery=true;
 }else if(theme){
  next.visualTheme=theme;
  delete next.defaultScenery;
 }else delete next.visualTheme;
 if(/\b(?:reset|restore|default|normal|original)\s+(?:(?:the|world)\s+)*(?:colou?rs?|palette)\b/i.test(brief))delete next.worldColor;
 if(/\b(?:reset|restore|default|normal|original)\s+(?:(?:the|world)\s+)*(?:sounds?|effects|music|audio)\b/i.test(brief)){delete next.soundTheme;delete next.soundOverrides;delete next.soundPlan;}
 return next;
}
export function parseHero(v:unknown,editing=false,backgroundLimit=PLAYER_PROMPT_LIMIT):HeroProfile|null {
 v=prose(v);const text=(value:unknown,max:number)=>creationText(value,max)||(editing&&value==='');
 if(!object(v)||('look'in v&&!isDrawing(v.look))||!exact(v,['name','background','personality','heroClass','color',...('look'in v?['look']:[]),...('portrait'in v?['portrait']:[])])||!text(v.name,24)||!text(v.background,backgroundLimit)||(!list(v.personality)&&!(editing&&Array.isArray(v.personality)&&v.personality.length===0))||!model(v.heroClass)||!HERO_COLORS.includes(String(v.color))||(v.portrait!==undefined&&!isPortraitId(v.portrait)))return null;
 return structuredClone(v) as unknown as HeroProfile;
}
export function lastPlannedChapter(story?: StoryBlueprint): number {
 return Math.max(1,...(story?.structures??[]).map(item=>item.chapter),...(story?.encounters??[]).map(item=>item.chapter),story?.locations.length===5?5:1);
}
/** A world planned for more chapters than the chosen length folds its places into fewer chapters rather than dropping
    them: each planned chapter moves to the share of the adventure it belonged to, its creatures join that chapter (up to
    three kinds, taking one from each merged chapter in turn), its event and building stay when the chapter has none, and
    the last chapter keeps the world's final place. A world that already fits is returned unchanged. */
export function fitStoryToLength(story:StoryBlueprint,chapters:number):StoryBlueprint {
 const planned=lastPlannedChapter(story);
 if(planned<=chapters)return story;
 const to=(chapter:number)=>Math.max(1,Math.ceil(chapter*chapters/planned));
 const encounters=Array.from({length:chapters},(_,i)=>i+1).flatMap(chapter=>{
  const merged=(story.encounters??[]).filter(item=>to(item.chapter)===chapter).sort((a,b)=>a.chapter-b.chapter);
  if(!merged.length)return [];
  const enemies:typeof merged[number]['enemies']=[];
  for(let round=0;enemies.length<3&&merged.some(item=>item.enemies[round]);round++)
   for(const item of merged){const enemy=item.enemies[round];if(enemy&&enemies.length<3&&!enemies.some(other=>other.name.toLowerCase()===enemy.name.toLowerCase()))enemies.push(enemy);}
  return [{chapter,enemies,event:[...merged].reverse().find(item=>item.event)?.event??null}];
 });
 const structures=(story.structures??[]).map(item=>({...item,chapter:to(item.chapter)})).filter((item,i,all)=>all.findIndex(other=>other.chapter===item.chapter)===i);
 const locations=Array.from({length:Math.min(chapters,story.locations.length)},(_,i)=>i===chapters-1?story.locations.at(-1)!:story.locations[Math.min(story.locations.length-1,Math.round(i*planned/chapters))]);
 return {...story,locations,...(story.encounters?{encounters}:{}),...(story.structures?{structures}:{})};
}
export function parseBlueprint(v:unknown):AdventureBlueprint|null {
 if(!object(v)||!exact(v,['narrator','story','hero']))return null;
 const narrator=parseNarrator(v.narrator),story=parseStory(v.story),hero=parseHero(v.hero);
 return narrator&&story&&hero?{narrator,story,hero}:null;
}
export function parseCreationRequest(v:unknown):CreationRequest|null {
 if(!object(v)||!['master','story','heroes','hero','trait','guide'].includes(String(v.action))||typeof v.enabled!=='boolean'||typeof v.scope!=='string'||!/^[-a-zA-Z0-9]{1,64}$/.test(v.scope)||typeof v.requestId!=='string'||!/^[-a-zA-Z0-9]{1,64}$/.test(v.requestId)||typeof v.prompt!=='string'||promptLength(v.prompt)>PLAYER_PROMPT_LIMIT||typeof v.message!=='string'||v.message.length>WORLD_PROMPT_LIMIT||!object(v.traits)||Object.entries(v.traits).some(([k,value])=>!(k in TRAITS)||(!list(value,3)&&!(Array.isArray(value)&&value.length===0)))||!Array.isArray(v.history)||v.history.length>6||!v.history.every(h=>object(h)&&['player','narrator'].includes(String(h.role))&&typeof h.text==='string'&&h.text.length<=WORLD_PROMPT_LIMIT&&creationText(prose(h.text),WORLD_PROMPT_LIMIT)))return null;
 if(v.roll!==undefined&&(typeof v.roll!=='number'||!Number.isInteger(v.roll)||!INSPIRATIONS[v.roll]))return null;
 if(v.action==='guide'&&(!['story','hero'].includes(String(v.focus))||!Number.isSafeInteger(v.draftVersion)||Number(v.draftVersion)<0||Number(v.draftVersion)>1_000_000))return null;
 const narrator=v.narrator===undefined?undefined:parseNarrator(v.narrator,true),guideNarrator=v.guideNarrator===undefined?undefined:parseNarrator(v.guideNarrator),story=v.story===undefined?undefined:parseStory(v.story,true),hero=v.hero===undefined?undefined:parseHero(v.hero,true);
 const realm=!!gameMasterPolicy(guideNarrator??narrator)&&(v.action==='story'||v.action==='guide'&&v.focus==='story');
 if(!realm&&(v.action!=='guide'&&v.message.length>400||v.history.some(h=>h.text.length>400)))return null;
 if(narrator===null||guideNarrator===null||story===null||hero===null||(['story','heroes','hero'].includes(String(v.action))&&!narrator)||((v.action==='heroes'||v.action==='hero'&&v.roll===undefined)&&!story))return null;
 if(v.action==='trait'&&(!(String(v.category) in TRAITS)||!creationText(v.value,40)||v.value.trim().split(/\s+/).length>2))return null;
 return {action:v.action as CreationAction,...(typeof v.roll==='number'?{roll:v.roll}:{}),enabled:v.enabled,scope:v.scope,requestId:v.requestId,prompt:v.prompt,message:v.message,traits:structuredClone(v.traits) as TraitSelection,history:prose(v.history) as CreationRequest['history'],...(v.action==='guide'?{focus:v.focus as CreatorFocus,draftVersion:v.draftVersion as number}:{}),...(guideNarrator?{guideNarrator}:{}),...(narrator?{narrator}:{}),...(story?{story}:{}),...(hero?{hero}:{}),...(v.action==='trait'?{category:v.category as TraitCategory,value:String(v.value).trim()}: {})};
}
const obj=(properties:Record<string,unknown>)=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const plain=(max:number)=>({type:'string',pattern:`^[^<>\\u0000-\\u001f\\u007f]{1,${max}}$`});
const labels={type:'array',minItems:1,maxItems:3,items:{type:'string',pattern:'^[^\\s<>]{1,20}(?: [^\\s<>]{1,19})?$'}};
const storySchema=obj({soundPlan:soundPlanSchema,title:plain(80),synopsis:plain(700),timeline:plain(80),world:plain(80),locations:{type:'array',minItems:1,maxItems:4,items:plain(60)},biome:{type:'string',enum:['woodland','ruins','coast']},structures:chapterStructuresSchema});
const realmStorySchema=obj({...storySchema.properties,landscape:{anyOf:[plain(220),{type:'null'}]},visualTheme:{anyOf:[worldThemeSchema,{type:'null'}]},locations:{type:'array',minItems:1,maxItems:5,items:plain(60)},encounters:realmChaptersSchema,allowOptionalStructures:{type:'boolean'}});
const masterSchema=obj({name:plain(28),temperament:plain(40),disposition:{type:'string',enum:['steady','compassionate','severe','mischievous']},guise:{type:'string',enum:GUISES}});
const heroSchema=obj({name:plain(24),background:plain(240),personality:labels,heroClass:{type:'string',enum:[...HERO_CLASSES]},color:{type:'string',enum:HERO_COLORS}});
const nullable=(schema:unknown)=>({anyOf:[schema,{type:'null'}]});
export function creationSchema(action:CreationAction,category?:TraitCategory,draftVersion=0,realm=false){const story=realm?realmStorySchema:storySchema;return obj({reply:plain(400),...(action==='master'?{master:masterSchema}:action==='guide'?{guide:obj({proposal:nullable(obj({baseVersion:{type:'integer',enum:[draftVersion]},narrator:{type:'null'},story:nullable(story),hero:nullable(heroSchema)}))})}:action==='story'?{story}:action==='heroes'?{heroes:{type:'array',minItems:3,maxItems:3,items:heroSchema}}:action==='hero'?{hero:heroSchema}:{trait:obj({accepted:{type:'boolean'},suggestion:{type:'string',enum:category?[...TRAITS[category]]:[...TRAITS.personality]}})})});}
export function parseGuide(v:unknown,baseVersion:number):CreatorGuide|null {
 if(!object(v)||!exact(v,['proposal']))return null;
 if(v.proposal===null)return {proposal:null};
 const p=v.proposal;
 if(!object(p)||!exact(p,['baseVersion','narrator','story','hero'])||p.baseVersion!==baseVersion||!Number.isSafeInteger(baseVersion)||baseVersion<0)return null;
 const story=p.story===null?null:parseStory(p.story),hero=p.hero===null?null:parseHero(p.hero,false,240);
 if(hero?.look||p.narrator!==null||(p.story!==null&&!story)||(p.hero!==null&&!hero)||(!story&&!hero))return null;
 return {proposal:{baseVersion,narrator:null,story,hero}};
}
export function requestedChapterStructures(request: CreationRequest) {
 if(request.action==='story')return chapterStructureRequests(request.message||request.prompt);
 if(request.action==='guide'&&request.focus==='story')return chapterStructureRequests(request.message);
 return [];
}

function preserveStoryStructures(story: StoryBlueprint, request: CreationRequest): StoryBlueprint | null {
 // A text revision cannot supply existing painting IDs. Resolve art only after approval.
 delete story.art;
 const latest=request.message||request.prompt;
 const withoutStructures=!!gameMasterPolicy(request.guideNarrator??request.narrator)&&excludesStructures(latest);
 const structures=withoutStructures?[]:reconcileChapterStructures(story.structures,request.story?.structures,requestedChapterStructures(request),mentionsStructure(latest));
 if(withoutStructures)story={...story,structures:[],allowOptionalStructures:false};
 if(!structures)return null;
 const realm=!!gameMasterPolicy(request.guideNarrator??request.narrator);
 if(realm){
  if(!story.encounters||typeof story.allowOptionalStructures!=='boolean'||revealsGameMasterOrigin(JSON.stringify(story)))return null;
  const previous=request.story;
  if(excludesOptionalStructures(latest)||(previous?.allowOptionalStructures===false&&!allowsOptionalStructures(latest)))story={...story,allowOptionalStructures:false};
  const named=previous?.encounters?.flatMap(entry=>[...entry.enemies.map(enemy=>enemy.name),...(entry.event?[entry.event.name]:[])])??[];
  const revisesEncounters=/\b(?:encounters?|enemies|monsters?|creatures?|foes?|events?|hazards?|omens?|guardians?|storms?|ambush|relief)\b/i.test(latest)
   ||named.some(name=>latest.toLowerCase().includes(name.toLowerCase()));
  if(previous?.encounters&&!revisesEncounters){
   // A visual correction ("give it blue eyes") may change a subject without
   // authorising the writer to replace the cast, chapter or rules.
   const looks=new Map(story.encounters?.flatMap(c=>c.enemies.map(e=>[e.name,e.appearance] as const)));
   story.encounters=previous.encounters.map(c=>({...c,enemies:c.enemies.map(e=>({...e,...(looks.get(e.name)?{appearance:looks.get(e.name)}:{})}))}));
  }
  const requested=namedFoe(latest);
  if(requested&&creationText(requested,40)){
   const enemies=story.encounters?.flatMap(c=>c.enemies)??[];
   const unique=new Set(enemies.map(e=>e.name));
   for(const enemy of enemies)if(unique.size===1||enemy.name.toLowerCase()===requested.toLowerCase())enemy.name=requested;
  }
  if(!story.landscape&&previous?.landscape)story.landscape=previous.landscape;
 }
 return worldPresentation(structures.length?{...story,structures}:story,latest,request.story);
}

export function parseCreationResult(v:unknown,request:CreationRequest):CreationResult|null {
 // Model prose may contain paragraph breaks. Flatten whitespace for plain-text
 // cards and read-aloud input; markup and other control characters still fail.
 v=prose(v);
 const key=request.action;
 if(!object(v)||!exact(v,['reply',key])||!creationText(v.reply,400))return null;
 const realm=!!gameMasterPolicy(request.guideNarrator??request.narrator);
 if(realm&&revealsGameMasterOrigin(v.reply))return null;
 const base={reply:v.reply,source:'openai' as const};
 if(key==='master'){
  const m=v.master;
  if(!object(m)||!exact(m,['name','disposition','guise',...('temperament'in m?['temperament']:[])])||('temperament'in m&&!isTemperament(m.temperament))||!isGameMasterPersonality(m.disposition)||!isGuise(m.guise)||revealsGameMasterOrigin(v.reply))return null;
  const name=normalizeGameMasterName(request.message)??normalizeGameMasterName(characterName(request.prompt))??normalizeGameMasterName(m.name);
  return name?{...base,master:{name,disposition:m.disposition,guise:m.guise,...(isTemperament(m.temperament)?{temperament:m.temperament}:{})}}:null;
 }
 if(key==='guide'){
  const guide=parseGuide(v.guide,request.draftVersion??-1);
  if(!guide||realm&&guide.proposal?.hero)return null;
  if(!guide.proposal?.story)return requestedChapterStructures(request).length?null:{...base,guide};
  const story=preserveStoryStructures(guide.proposal.story,request);
  return story?{...base,guide:{proposal:{...guide.proposal,story}}}:null;
 }
 if(key==='heroes'){
  const values=v.heroes;if(!Array.isArray(values)||values.length!==3)return null;
  const parsed=values.map(value=>parseHero(value,false,240));
  if(!parsed.every(hero=>hero!==null)||parsed.some(hero=>hero.portrait||hero.look)||new Set(parsed.map(hero=>hero.name.toLowerCase())).size!==3)return null;
  return {...base,heroes:parsed};
 }
 if(key==='story'){const draft=parseStory(v.story),story=draft&&preserveStoryStructures(draft,request);return story?{...base,story}:null;}
 if(key==='hero'){
  const hero=parseHero(v.hero,false,240);
  if(!hero||hero.portrait||hero.look)return null;
  const requested=characterName(request.message||request.prompt);
  if(requested&&creationText(requested,24))hero.name=requested;
  return {...base,hero};
 }
 if(key==='trait'){
  const t=v.trait;if(!object(t)||!(exact(t,['accepted','value','suggestion'])||exact(t,['accepted','suggestion']))||typeof t.accepted!=='boolean'||!creationText(request.value,40)||!creationText(t.suggestion,40)||t.suggestion.trim().split(/\s+/).length>2||('value'in t&&(typeof t.value!=='string'||t.value.toLowerCase()!==request.value.toLowerCase())))return null;
  return {...base,trait:{accepted:t.accepted,value:request.value,suggestion:t.suggestion}};
 }
 return null;
}
export function storyHeroIdeas(story:StoryBlueprint):HeroProfile[]{
 return [
  {name:'Wren',heroClass:'ranger',color:HERO_COLORS[4],background:`I drew the last safe route through ${story.locations[0]}. A stranger has returned the map with a new path marked in red.`,personality:['Curious','Courageous']},
  {name:'Orin',heroClass:'mage',color:HERO_COLORS[3],background:`I heard a missing friend’s voice in a spell cast in ${story.world}. Now it whispers the name of a place on the party’s route.`,personality:['Playful','Mysterious']},
  {name:'Sable',heroClass:'cleric',color:HERO_COLORS[2],background:`I left a patient in the care of the healers at ${story.locations[0]}. I promised to return with a spark from the lantern.`,personality:['Compassionate','Stoic']},
 ];
}

export function creationFixture(r:CreationRequest):CreationResult {
 if(r.action==='master'){
  const mood=r.traits.personality?.[0];
  const master=rollMaster(normalizeGameMasterName(r.message)??normalizeGameMasterName(characterName(r.prompt))??'',r.prompt,r.roll??0,isGameMasterPersonality(mood)?mood:undefined,r.narrator?.guise);
  return {source:'fixture',master,reply:GUIDES[master.guise][2]};
 }
 if(r.action==='hero'&&r.roll!==undefined)return {source:'fixture',reply:'Your hero is ready to edit.',hero:rollHero(r.prompt,r.roll,r.story)};
 if(r.action==='guide')return guideFixture(r);
 const personality=r.traits.personality??['Curious'];
 if(r.action==='trait'){
  const value=r.value!,category=r.category!,known=Object.values(TRAITS).flat().some(t=>t.toLowerCase()===value.toLowerCase());
  const customFits={personality:/^(kind|patient|sassy|optimistic|brave|reserved|warm|wry|deadpan|quietly confident)$/i,speakingStyle:/^(eloquent|raspy|breathy|gruff|silvery|deadpan|warm|wry)$/i,appearance:/^(armored|astral|ethereal|shadowy|feathered)$/i,background:/^(bard|ranger|knight|mage|cleric|druid|noble|monk|blacksmith|cartographer)$/i};
  const accepted=TRAITS[category].some(t=>t.toLowerCase()===value.toLowerCase())||(!known&&customFits[category].test(value));
  return {source:'fixture',reply:accepted?`${value} fits. I’ve added it.`:`“${value}” does not clearly describe ${category==='speakingStyle'?'a speaking style':category}. Try ${TRAITS[category][0]}.`,trait:{accepted,value,suggestion:TRAITS[category][0]}};
 }
 if(r.action==='story'){
  const disposition=gameMasterDisposition(r.guideNarrator??r.narrator);
  if(disposition){
   if(asksGameMasterOrigin(r.prompt))return {source:'fixture',reply:GAME_MASTER_ORIGIN_REDIRECT};
   const {reply,story}=realmFixture(r,disposition);
   return {source:'fixture',reply,story:worldPresentation(story,r.message||r.prompt,r.story)};
  }
  const previous=r.story,seed=r.prompt.trim()||'A city built on a sleeping dragon has lost its guiding star.';
  return {source:'fixture',reply:r.message?'I’ve kept your premise and woven in that direction. You can edit every detail below.':'A small beginning, with room for a very strange journey.',story:{title:previous?.title??'The Star Beneath the City',synopsis:r.message?`${(previous?.synopsis??seed).slice(0,380)} ${r.message.slice(0,220)}`:`${seed} Guided by ${r.narrator!.name}, a band of unlikely heroes must recover the lantern shards before the paths between villages vanish. Their final choice will bring the lost light home.`,timeline:previous?.timeline??'An age of wandering magic',world:previous?.world??'Asterfall',locations:previous?.locations??['Starfall market','The hollow observatory','The lantern gate'],biome:previous?.biome??'ruins',...(previous?.structures?{structures:structuredClone(previous.structures)}:{})}};
 }
 const story=r.story!;
 if(r.action==='hero')return {source:'fixture',reply:'Here is your character. Adjust their name, class or background before continuing.',hero:{name:r.hero?.name??'Wren',heroClass:r.hero?.heroClass??'ranger',color:r.hero?.color??HERO_COLORS[4],background:(r.message?`${r.message.slice(0,180)} A traveler of ${story.world}.`:`A ${r.traits.background?.join(', ').toLowerCase()??'wanderer'} from ${story.locations[0]}.`).slice(0,240),personality}};
 if(r.action==='heroes')return {source:'fixture',reply:`Three heroes with a reason to explore ${story.world}.`,heroes:storyHeroIdeas(story)};
 return {source:'fixture',reply:'Tell me what you would like to change.'};
}
/** Generic guide profile for legacy requests and scripted fixtures. */
export const DEFAULT_GUIDE:NarratorProfile={name:'Guide',persona:'An ancient, patient presence who helps a traveler give a new world its first shape.',personality:['Patient','Curious'],speakingStyle:['Measured','Resonant'],appearance:['Starlight','Ethereal'],model:'mage',color:HERO_COLORS[1],avatar:{form:'spirit',accessory:'hood'},voice:'vesper'};
function guideFixture(r:CreationRequest):CreationResult {
 const baseVersion=r.draftVersion??0,narrator=r.narrator??DEFAULT_GUIDE;
 const question=(reply:string):CreationResult=>({source:'fixture',reply,guide:{proposal:null}});
 const proposal=(reply:string,changes:Partial<Omit<CreatorProposal,'baseVersion'>>):CreationResult=>({source:'fixture',reply,guide:{proposal:{baseVersion,narrator:null,story:null,hero:null,...structuredClone(changes)}}});
 const disposition=gameMasterDisposition(r.guideNarrator??r.narrator);
 if(disposition&&r.focus==='story'){
  const message=r.message.trim();
  if(asksGameMasterOrigin(message))return question(GAME_MASTER_ORIGIN_REDIRECT);
  if(!message||/^(?:hi|hello|hey|thanks|thank you|okay)[.!? ]*$/i.test(message))return question(gameMasterPolicy(r.guideNarrator??narrator)!.greeting);
  if(/^(?:how|what|why|who|where|can|will|does|is)\b/i.test(message)&&message.endsWith('?'))return question('Review the world beside our conversation. Tell me what to change before you set out.');
  const {story,reply}=realmFixture(r,disposition);
  return proposal(reply,{story:worldPresentation(story,message,r.story)});
 }
 const conversational=r.message.trim().toLowerCase().replace(/[.!?,]+$/g,'').trim();
 if(/^(?:hi|hello|hey|hiya|greetings|good (?:morning|afternoon|evening))(?: there| guide)?$/.test(conversational))return question('Hello, traveler. What should we find in your world?');
 if(/^(?:thanks|thank you|okay|ok|great|cool|yes|no)$/.test(conversational))return question('Take your time. Describe a change, or use the choices in the editor when you are ready.');
 if(/^(?:how (?:does|do|can)|what (?:should|can|do)|help(?: me)?(?: understand)?\b)/.test(conversational))return question('Describe the world you imagine, then review the proposed changes before keeping them. You can also edit the choices directly.');
 if(r.focus==='story'){
  if(!r.prompt.trim()&&!r.message.trim()&&!r.story)return question('Shall we begin with a place, a mystery, or someone who needs your help? You can also choose a story idea.');
  const draft=creationFixture({...r,action:'story',narrator,prompt:r.prompt||r.message,message:r.story?r.message:''}).story!;
  draft.title=draft.title.trim()||'The Star Beneath the City';draft.timeline=draft.timeline.trim()||'An age of wandering magic';draft.world=draft.world.trim()||'Asterfall';draft.locations=draft.locations.filter(value=>value.trim());if(!draft.locations.length)draft.locations=['The lantern gate'];
  return proposal('A starting point for your adventure. What would you change?',{story:draft});
 }
 if(r.focus==='hero'){
  if(!r.story)return question('Let us give the story a home first. Then we can find a hero with a reason to enter it.');
  const draft=creationFixture({...r,action:'hero',narrator}).hero!;
  draft.name=draft.name.trim()||'Wren';if(!draft.personality.length)draft.personality=['Curious'];
  return proposal('A traveler with a reason to enter your story. Make them your own.',{hero:draft});
 }
 return question('Tell me what you would like to change.');
}
export function narratorTone(profile:NarratorProfile):'warm'|'wry'|'dramatic'{return gameMasterPolicy(profile)?.tone??(profile.personality.includes('Sarcastic')?'wry':profile.personality.includes('Dramatic')?'dramatic':'warm');}
