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
   2. only when the player asked for paid World art and the owner configured painting, paints what nothing fits:
      the prop sheet for a themed board, the scene, then creatures, with at most four paintings in total;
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

export interface AssetLibrary {
 list():Promise<LibraryAsset[]>;
 add(asset:LibraryAsset&{subject:string},now:number):Promise<void>;
 reject(id:string):Promise<boolean>;
}
/** The library in D1 (drizzle/0006_world_assets.sql). Only assets not rejected are listed. */
export class D1AssetLibrary implements AssetLibrary {
 private db:D1Database;constructor(db:D1Database){this.db=db;}
 async list(){
  const {results}=await this.db.prepare("SELECT id, kind, tags, personality, subject FROM world_assets WHERE status = 'ready' ORDER BY created_at DESC LIMIT 400").all<{id:string;kind:string;tags:string;personality:string|null;subject:string}>();
  return (results??[]).flatMap(row=>{
   let tags:unknown;try{tags=JSON.parse(row.tags)}catch{return []}
   return (row.kind==='scene'||row.kind==='creature')&&Array.isArray(tags)&&tags.every(t=>typeof t==='string')
    ?[{id:row.id,kind:row.kind as AssetKind,subject:row.subject,tags:tags as string[],personality:isPersonality(row.personality)?row.personality:null}]:[];
  });
 }
 async add(asset:LibraryAsset&{subject:string},now:number){
  await this.db.prepare("INSERT OR IGNORE INTO world_assets (id, kind, tags, personality, subject, status, created_at) VALUES (?, ?, ?, ?, ?, 'ready', ?)")
   .bind(asset.id,asset.kind,JSON.stringify(asset.tags),asset.personality,asset.subject.slice(0,240),now).run();
 }
 async reject(id:string){
  const result=await this.db.prepare("UPDATE world_assets SET status = 'rejected' WHERE id = ? AND status = 'ready'").bind(id).run();
  return (result.meta?.changes??0)>0;
 }
}
export class MemoryAssetLibrary implements AssetLibrary {
 rows=new Map<string,LibraryAsset&{subject:string;status:'ready'|'rejected'}>();
 async list(){return [...this.rows.values()].filter(r=>r.status==='ready').map(({id,kind,tags,personality,subject})=>({id,kind,tags,personality,subject}));}
 async add(asset:LibraryAsset&{subject:string}){if(!this.rows.has(asset.id))this.rows.set(asset.id,{...asset,status:'ready'});}
 async reject(id:string){const row=this.rows.get(id);if(!row||row.status!=='ready')return false;row.status='rejected';return true;}
}

export interface WorldArtRequest {brief:string;story:StoryBlueprint;personality:GameMasterPersonality;generate:boolean;requestId:string}
/** A world-art request: the brief (may be empty for a starter world), the approved plan, the personality, whether to paint. */
export function parseWorldArtRequest(v:Record<string,unknown>):WorldArtRequest|null{
 const brief=typeof v.brief==='string'?v.brief.replace(/\s+/g,' ').trim():'';
 if(brief&&!creationText(brief,WORLD_PROMPT_LIMIT))return null;
 const story=parseStory(v.story);
 if(!story||!isPersonality(v.personality)||typeof v.generate!=='boolean'||typeof v.requestId!=='string'||!/^[a-zA-Z0-9-]{8,64}$/.test(v.requestId))return null;
 const {art:_drop,...plan}=story;void _drop;
 return {brief,story:plan,personality:v.personality,generate:v.generate,requestId:v.requestId};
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
 const now=deps.now??Date.now(),library=await deps.library.list().catch(()=>[] as LibraryAsset[]);
 const selection=selectWorldArt({brief:request.brief,story:request.story,personality:request.personality,library});
 const art=structuredClone(selection.art);
 const theme=request.story.visualTheme,color=request.story.worldColor;
 const reused=(art.sheet?1:0)+(art.scene.kind==='painted'?1:0)+Object.values(art.creatures).filter(c=>c.kind==='painted').length;
 const needsSheet=!!theme&&!art.sheet;
 const wanted=needsSheet||selection.missing.scene||selection.missing.creatures.length>0;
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
 if(selection.missing.scene)jobs.push({kind:'scene',said:scene,prompt:worldScenePrompt(scene,request.personality,color,theme),size:SCENE_SIZE});
 const creatureLimit=needsSheet?MAX_NEW_CREATURES-1:MAX_NEW_CREATURES;
 for(const name of selection.missing.creatures.slice(0,creatureLimit))
  {const said=creatureRequest(request.brief,request.story,name);
   jobs.push({kind:'creature',name,said,shape:creatureShape(`${name}. ${said}`),prompt:worldCreaturePrompt(name,said,request.personality,color,theme),size:CREATURE_SIZE});}
 const allowed:Job[]=[];for(const job of jobs){if(!await deps.allow())break;allowed.push(job);}
 const day=new Date(now).toISOString().slice(0,10);
 const results=await Promise.allSettled(allowed.map(async (job,slot)=>{
  const id=await paintAsset({kind:job.kind,prompt:job.prompt,...job.size,key:`world-art:${request.requestId}:slot-${slot}`,scope:`world-art:${day}`,loraScale:WORLD_LORA_SCALE[job.kind]},deps);
  // The painting is used even if filing it for later worlds fails.
  const tags=libraryTags(job.kind,artWords(job.said),job.name,job.shape,color,theme);
  await deps.library.add({id,kind:job.kind==='sheet'?'scene':job.kind,tags,personality:request.personality,subject:job.name?`${job.name}: ${job.said}`:job.said},now).catch(()=>{});
  return {job,id};
 }));
 let painted=0;
 for(const result of results){
  if(result.status!=='fulfilled')continue;
  const {job,id}=result.value;painted++;
  if(job.kind==='sheet')art.sheet=id;
  else if(job.kind==='scene')art.scene={kind:'painted',id,fallback:selection.art.scene.kind==='curated'?selection.art.scene.key:selection.art.scene.fallback};
  else if(job.name){const before=art.creatures[job.name];art.creatures[job.name]={kind:'painted',id,fallback:before.kind==='curated'?before.key:before.fallback};}
 }
 const short=allowed.length<jobs.length,failed=painted<allowed.length;
 const note=short&&!allowed.length?'Today’s world painting allowance is used up, so the closest existing art is used.'
  :short?'Today’s world painting allowance ran out partway; the rest uses the closest existing art.'
  :failed?'Some pictures couldn’t be painted, so those use the closest existing art.':undefined;
 return {art,reused,painted,...(note?{note}:{})};
}

/** A rejection report from a browser whose style check failed: the painting leaves the library (it can never be promoted back). */
export async function rejectWorldAsset(id:unknown,library:AssetLibrary){
 if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id))throw new RoomError('That is not a painting id.');
 return {rejected:await library.reject(id)};
}
