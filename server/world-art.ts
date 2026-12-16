import {followPaintings,paintKey} from './world-paint-jobs.ts';
import type {AssetLibrary} from './world-art-library.ts';
export {D1AssetLibrary,MemoryAssetLibrary,type AssetLibrary} from './world-art-library.ts';
import {hash} from '../game/seed.ts';
import {RoomError} from './rooms.ts';
import type {BudgetLedger} from './ai-ledger.ts';
import {descriptionFlagged,paintAsset,imagesConfigured,type ImageEnv,type ImageStore} from './ai-image.ts';
import {borrowedName} from '../game/paint-words.ts';
import {WORLD_PROMPT_LIMIT,creationText,parseStory,type StoryBlueprint} from '../game/creation.ts';
import {artWords,creatureRequest,creatureShape,libraryTags,isPersonality,plannedCreatures,sceneSubject,selectWorldArt,worldCreaturePrompt,worldScenePrompt,worldSheetPrompt,
 type AssetKind,type CreatureShape,type LibraryAsset,type WorldArt} from '../game/world-art.ts';
import type {GameMasterPersonality} from '../game/game-master.ts';

/* The world-art pipeline (game/world-art.ts explains the art model). For an approved world it:
   1. selects from the asset library (earlier paintings) and the curated catalogue — free, always;
   2. only when the player asked for paid World art and the owner configured painting, paints missing pieces.
      A requested fresh landscape goes first, within the same four-painting limit;
   3. files every new painting in the library under its own subject, so later worlds can reuse it at no cost.
   Each painting has its own ledger reservation and counts against the player's daily world-art allowance; anything
   refused, flagged or failed keeps its curated fallback. The browser checks each painting's style before showing it
   and reports one that fails, which takes it out of the library. */

/** New creature paintings per world at most; the rest use the library or curated art. */
export const MAX_NEW_CREATURES=3;
const SCENE_SIZE={width:1280,height:720},CREATURE_SIZE={width:768,height:768},SHEET_SIZE={width:1024,height:1024};
/** LoRA strength for world art. Lower than hero painting's: the LoRA was trained on robed, upright figures, and at full
    strength it turns any creature into one. At these strengths it still carries the palette and light; the player's
    description decides the body (and the browser applies the colour rule again, app/ui/art-grade.ts). */
export const WORLD_LORA_SCALE={scene:.7,creature:.55,sheet:.45};

export interface WorldArtRequest {brief:string;story:StoryBlueprint;personality:GameMasterPersonality;generate:boolean;freshScene?:boolean;requestId:string}
/** A world-art request: the brief (may be empty for a starter world), the approved plan, the personality, whether to paint. */
export function parseWorldArtRequest(v:Record<string,unknown>):WorldArtRequest|null{
 const brief=typeof v.brief==='string'?v.brief.replace(/\s+/g,' ').trim():'';
 if(brief&&!creationText(brief,WORLD_PROMPT_LIMIT))return null;
 const story=parseStory(v.story);
 if(!story||!isPersonality(v.personality)||typeof v.generate!=='boolean'||typeof v.requestId!=='string'||!/^[a-zA-Z0-9-]{8,64}$/.test(v.requestId))return null;
 const {art:_drop,...plan}=story;void _drop;
 return {brief,story:plan,personality:v.personality,generate:v.generate,freshScene:v.freshScene===true,requestId:v.requestId};
}

export interface WorldArtResult {
 art:WorldArt;
 /** How the art was found: paintings reused from the library, and paintings made for this world. */
 reused:number;painted:number;
 /** Why painting was skipped or stopped early, in words for the player (omitted when nothing was skipped). */
 note?:string;
}
type Deps={env:ImageEnv;ledger:BudgetLedger;store:ImageStore;library:AssetLibrary;fetcher?:typeof fetch;now?:number;signal?:AbortSignal;
 /** Takes one painting from the player's daily allowance; false when it is used up. */ allow:()=>Promise<boolean>};

/** Selects, and when asked, paints the art for one world. Never fails for lack of painting: curated art is always there. */
export async function prepareWorldArt(request:WorldArtRequest,deps:Deps):Promise<WorldArtResult>{
 // An unreadable library (for example, a database not yet migrated) only means nothing earlier can be reused.
 const now=deps.now??Date.now(),library=await deps.library.list(request.story.visualTheme).catch(()=>[] as LibraryAsset[]);
 const selection=selectWorldArt({brief:request.brief,story:request.story,personality:request.personality,library,seed:request.requestId});
 const art=structuredClone(selection.art);
 const theme=request.story.visualTheme,color=request.story.worldColor;
 const hits=[...(art.sheet?[art.sheet]:[]),...[art.scene,...Object.values(art.creatures)].flatMap(piece=>piece.kind==='painted'?[piece.id]:[])];
 let reused=hits.length;
 if(reused)await deps.library.used?.(hits,now).catch(()=>{});
 const needsSheet=!!theme&&!art.sheet;
 const wanted=request.freshScene||needsSheet||selection.missing.scene||selection.missing.creatures.length>0;
 if(!request.generate||!wanted)return {art,reused,painted:0};
 if(!imagesConfigured(deps.env))return {art,reused,painted:0,note:'Painting is not set up on this server, so the closest existing art is used.'};
 // The player's words reach the painter only after the same checks as hero painting.
 // Moderation sees everything the player wrote; the scene is painted from their words about the place.
 const scene=sceneSubject(request.brief,request.story);
 const creatures=plannedCreatures(request.story).map(({name})=>name+' '+creatureRequest(request.brief,request.story,name));
 const props=theme?[theme.name,theme.tree,theme.wall,theme.rock,theme.chest].join('\n'):'';
 const subject=[request.brief,props,scene,...creatures].join('\n');
 const borrowed=borrowedName(subject);
 if(borrowed)return {art,reused,painted:0,note:`“${borrowed}” belongs to another story, so the closest existing art is used.`};
 try{if(await descriptionFlagged(subject,deps.env,deps.fetcher??fetch,deps.signal))return {art,reused,painted:0,note:'That world can’t be painted, so the closest existing art is used.'};}
 catch{return {art,reused,painted:0,note:'The painter couldn’t check the description just now, so the closest existing art is used.'};}

 type Job={kind:AssetKind|'sheet';name?:string;shape?:CreatureShape;said:string;prompt:string;size:{width:number;height:number}};
 const jobs:Job[]=[];
 if(needsSheet)jobs.push({kind:'sheet',said:props,prompt:worldSheetPrompt(theme,color),size:SHEET_SIZE});
 if(request.freshScene||selection.missing.scene){
  const variation=request.freshScene?hash(request.requestId):undefined;
  const landscape:Job={kind:'scene',said:scene,prompt:worldScenePrompt(scene,request.personality,color,theme,variation),size:SCENE_SIZE};
  if(request.freshScene)jobs.unshift(landscape);
  else jobs.push(landscape);
 }
 const creatureLimit=needsSheet?MAX_NEW_CREATURES-1:MAX_NEW_CREATURES;
 for(const name of selection.missing.creatures.slice(0,creatureLimit))
  {const said=creatureRequest(request.brief,request.story,name);
   jobs.push({kind:'creature',name,said,shape:creatureShape(`${name}. ${said}`),prompt:worldCreaturePrompt(name,said,request.personality,color,theme),size:CREATURE_SIZE});}
 // Claim the actual painting, not the player, before drawing on anyone's
 // allowance. Each approval retains its own idempotent four billing slots.
 const pool=deps.library.jobs,owner=crypto.randomUUID();
 // Fresh covers share retries of this approval, never a different world's job.
 const keys=await Promise.all(jobs.map(job=>paintKey(job.kind==='scene'&&request.freshScene?'scene:'+request.requestId:job.kind,job.prompt)));
 // A retry can hit a paid receipt even when the library has no matching row.
 // Look up the whole approval once before spending any daily image slots.
 const slots=jobs.map((_,slot)=>`world-art:${request.requestId}:slot-${slot}`);
 const reserved=await deps.ledger.reservedKeys(slots).catch(()=>null);
 if(!reserved)return {art,reused,painted:0,note:'The painting allowance is unavailable. Using existing pictures.'};
 const owned=pool?await pool.acquire(keys,owner,now).catch(()=>null):new Set(keys);
 if(!owned)return {art,reused,painted:0,note:'The shared art library is unavailable. Using existing pictures.'};
 const waiting=keys.filter(key=>!owned.has(key));
 const shared=pool&&waiting.length?followPaintings(pool,waiting,deps.signal):undefined;
 const day=new Date(now).toISOString().slice(0,10);
 const allowed=new Set<number>();
 let short=false;
 for(const [slot,key] of keys.entries()){
  if(!owned.has(key))continue;
  if(reserved.has(slots[slot])){allowed.add(slot);continue;}
  if(!short&&!deps.signal?.aborted&&await deps.allow().catch(()=>false))allowed.add(slot);
  else short=true;
 }
 const results=await Promise.all(jobs.map(async(job,slot)=>{
  const key=keys[slot];
  if(!owned.has(key))return (await shared)?.get(key);
  let published:string|undefined;
  try{
   if(!allowed.has(slot))return;
   const id=await paintAsset({kind:job.kind,prompt:job.prompt,...job.size,key:slots[slot],cacheOnly:reserved.has(slots[slot]),scope:`world-art:${day}`,loraScale:WORLD_LORA_SCALE[job.kind]},deps);
   const tags=libraryTags(job.kind,artWords(job.said),job.name,job.shape,color,theme);
   // An image can still serve this world when filing fails. Only advertise
   // it to waiters once its library row exists.
   const filed=await deps.library.add({id,kind:job.kind==='sheet'?'scene':job.kind,tags,personality:request.personality,subject:job.name?`${job.name}: ${job.said}`:job.said},now)
    .then(()=>true,()=>false);
   if(filed)published=id;
   return id;
  }catch{return;}
  finally{await pool?.finish(key,owner,published,deps.now??Date.now()).catch(()=>{});}
 }));
 let painted=0;
 const borrowedIds:string[]=[];
 for(const [index,id] of results.entries()){
  if(!id)continue;
  const job=jobs[index];
  if(owned.has(keys[index])&&!reserved.has(slots[index]))painted++;
  else {borrowedIds.push(id);reused++;}
  if(job.kind==='sheet')art.sheet=id;
  else if(job.kind==='scene'){
   if(art.scene.kind==='painted')reused--; // The library match was only a fallback.
   art.scene={kind:'painted',id,fallback:art.scene.kind==='curated'?art.scene.key:art.scene.fallback};
  }
  else if(job.name){const before=art.creatures[job.name];art.creatures[job.name]={kind:'painted',id,fallback:before.kind==='curated'?before.key:before.fallback};}
 }
 if(borrowedIds.length)await deps.library.used?.(borrowedIds,now).catch(()=>{});
 if(painted)await deps.library.maintain?.(now).catch(()=>{});
 const note=short&&!allowed.size?'Today’s world painting allowance is used up, so the closest existing art is used.'
  :short?'Today’s world painting allowance ran out partway. The rest uses the closest existing art.'
  :results.some(id=>!id)?'Some pictures couldn’t be painted, so those use the closest existing art.':undefined;
 return {art,reused,painted,...(note?{note}:{})};
}

/** A rejection report from a browser whose style check failed: the painting leaves the library (it can never be promoted back). */
export async function rejectWorldAsset(id:unknown,library:AssetLibrary){
 if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id))throw new RoomError('That is not a painting id.');
 return {rejected:await library.reject(id)};
}
