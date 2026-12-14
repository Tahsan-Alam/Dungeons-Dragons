import {artThemeKey,isPersonality,isSheetAsset,libraryTheme,type LibraryAsset} from '../game/world-art.ts';
import type {WorldTheme} from '../game/world-theme.ts';
import {D1PaintJobs,MemoryPaintJobs,type PaintJobs} from './world-paint-jobs.ts';

type Asset=LibraryAsset&{subject:string};
export interface AssetLibrary {
 jobs?:PaintJobs;
 list(theme?:WorldTheme):Promise<LibraryAsset[]>;
 add(asset:Asset,now:number):Promise<void>;
 reject(id:string):Promise<boolean>;
 used?(ids:string[],now:number):Promise<void>;
 maintain?(now:number):Promise<void>;
}
type Row={id:string;kind:string;tags:string;personality:string|null;subject:string;use_count:number;last_used:number};
function unpack(row:Row):LibraryAsset[]{
 let tags:unknown;try{tags=JSON.parse(row.tags)}catch{return []}
 return (row.kind==='scene'||row.kind==='creature')&&Array.isArray(tags)&&tags.every(t=>typeof t==='string')
  ?[{id:row.id,kind:row.kind,subject:row.subject,tags:tags as string[],personality:isPersonality(row.personality)?row.personality:null,
   useCount:row.use_count,lastUsed:row.last_used}]:[];
}
const columns='id,kind,tags,personality,subject,use_count,last_used';
const oldAge=90*86_400_000;

/** Only ready metadata is reusable. Saved quests address immutable image bytes
 * directly and never depend on an entry still being listed here. */
export class D1AssetLibrary implements AssetLibrary {
 private db:D1Database;
 jobs:D1PaintJobs;
 constructor(db:D1Database){this.db=db;this.jobs=new D1PaintJobs(db);}
 async list(theme?:WorldTheme){
  // One busy theme or a flood of new enemies should not evict a good
  // landscape. Pre-migration rows have no key and still go through matching.
  const keys=[artThemeKey('scene',theme),artThemeKey('creature',theme),...(theme?[artThemeKey('sheet',theme)]:[])];
  const queries=keys.map(key=>this.db.prepare(`SELECT ${columns} FROM world_assets
    WHERE match_key=? AND status='ready' ORDER BY last_used DESC LIMIT 240`).bind(key));
  queries.push(this.db.prepare(`SELECT ${columns} FROM world_assets WHERE match_key IS NULL AND status='ready'
    ORDER BY last_used DESC,created_at DESC LIMIT 400`));
  const rows=await this.db.batch<Row>(queries);
  return rows.flatMap(batch=>batch.results.flatMap(unpack));
 }
 async catalog(theme?:WorldTheme){
  // Prefer relevant board pieces, then a small selection of recent scenery and creatures.
  const query=this.db.prepare(`SELECT ${columns} FROM world_assets WHERE status='ready' AND match_key=?
    ORDER BY last_used DESC LIMIT 4`).bind(artThemeKey('sheet',theme));
  const recent=this.db.prepare(`SELECT ${columns} FROM world_assets WHERE status='ready' ORDER BY last_used DESC LIMIT 48`);
  const results=await this.db.batch<Row>(theme?[query,recent]:[recent]);
  return results.flatMap(batch=>batch.results.flatMap(unpack));
 }
 async add(asset:Asset,now:number){
  const key=artThemeKey(isSheetAsset(asset)?'sheet':asset.kind,libraryTheme(asset));
  await this.db.prepare("INSERT OR IGNORE INTO world_assets (id,kind,tags,personality,subject,status,created_at,match_key,last_used,use_count) VALUES (?,?,?,?,?,'ready',?,?,?,1)")
   .bind(asset.id,asset.kind,JSON.stringify(asset.tags),asset.personality,asset.subject.slice(0,240),now,key,now).run();
 }
 async used(ids:string[],now:number){
  if(!ids.length)return;
  await this.db.prepare(`UPDATE world_assets SET use_count=use_count+1,last_used=MAX(last_used,?)
    WHERE status='ready' AND id IN (${ids.map(()=>'?').join(',')})`).bind(now,...ids).run();
 }
 async reject(id:string){
  const [result]=await this.db.batch([
   this.db.prepare("UPDATE world_assets SET status='rejected',tags='[]',subject='',match_key=NULL WHERE id=? AND status='ready'").bind(id),
   this.db.prepare('DELETE FROM world_paint_jobs WHERE image_id=?').bind(id),
  ]);
  return (result.meta?.changes??0)>0;
 }
 async maintain(now:number){
  // Bound cleanup to a small batch of cold, never-reused entries beyond the
  // newest 2,000. A browser can hold an offline save that D1 cannot enumerate.
  await this.db.prepare(`DELETE FROM world_assets WHERE id IN (
    SELECT id FROM world_assets WHERE status='ready' AND use_count<=1 AND last_used<? AND created_at<?
     AND last_used<(SELECT last_used FROM world_assets WHERE status='ready' ORDER BY last_used DESC LIMIT 1 OFFSET 1999)
    ORDER BY last_used LIMIT 32)`).bind(now-oldAge,now-oldAge).run();
 }
}

export class MemoryAssetLibrary implements AssetLibrary {
 jobs=new MemoryPaintJobs();
 rows=new Map<string,Asset&{status:'ready'|'rejected'}>();
 async list(){return [...this.rows.values()].filter(r=>r.status==='ready').map(({id,kind,tags,personality,subject,useCount,lastUsed})=>({id,kind,tags,personality,subject,useCount,lastUsed}));}
 async add(asset:Asset,now=Date.now()){if(!this.rows.has(asset.id))this.rows.set(asset.id,{...asset,status:'ready',useCount:1,lastUsed:now});}
 async used(ids:string[],now:number){
  for(const id of new Set(ids)){
   const row=this.rows.get(id);if(row?.status!=='ready')continue;
   row.useCount=(row.useCount??0)+1;row.lastUsed=Math.max(now,row.lastUsed??0);
  }
 }
 async reject(id:string){
  const row=this.rows.get(id);if(!row||row.status!=='ready')return false;
  row.status='rejected';this.jobs.reject(id);return true;
 }
}
