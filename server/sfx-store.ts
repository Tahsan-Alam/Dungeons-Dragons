import type {SoundRecipe} from '../game/sound-pack.ts';
export type JobState='reserved'|'queued'|'ready'|'failed'|'unknown';
export interface SfxAsset {id:string;state:JobState;requestId?:string;statusUrl?:string;resultUrl?:string;contentType?:string;createdAt:number}
export interface SfxPack {id:string;scope:string;recipe:SoundRecipe;assets:{cue:string;id:string}[]}
export interface SfxStore {asset(id:string):Promise<SfxAsset|null>;saveAsset(asset:SfxAsset):Promise<void>;pack(id:string):Promise<SfxPack|null>;savePack(pack:SfxPack):Promise<void>;claimPoll(id:string,now:number):Promise<boolean>}
export class D1SfxStore implements SfxStore {
 private db:D1Database;
 constructor(db:D1Database){this.db=db;}
 async asset(id:string){const row=await this.db.prepare('SELECT payload FROM sfx_assets WHERE id=?').bind(id).first<{payload:string}>();return row?JSON.parse(row.payload) as SfxAsset:null;}
 async saveAsset(asset:SfxAsset){await this.db.prepare('INSERT INTO sfx_assets (id,payload,poll_after) VALUES (?,?,0) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload').bind(asset.id,JSON.stringify(asset)).run();}
 async pack(id:string){const row=await this.db.prepare('SELECT payload FROM sfx_packs WHERE id=?').bind(id).first<{payload:string}>();return row?JSON.parse(row.payload) as SfxPack:null;}
 async savePack(pack:SfxPack){await this.db.prepare('INSERT OR IGNORE INTO sfx_packs (id,payload) VALUES (?,?)').bind(pack.id,JSON.stringify(pack)).run();}
 async claimPoll(id:string,now:number){return !!await this.db.prepare('UPDATE sfx_assets SET poll_after=? WHERE id=? AND poll_after<=? RETURNING id').bind(now+3000,id,now).first();}
}
export class MemorySfxStore implements SfxStore {
 assets=new Map<string,SfxAsset>();packs=new Map<string,SfxPack>();polls=new Map<string,number>();
 async asset(id:string){return structuredClone(this.assets.get(id)??null);}
 async saveAsset(asset:SfxAsset){this.assets.set(asset.id,structuredClone(asset));}
 async pack(id:string){return structuredClone(this.packs.get(id)??null);}
 async savePack(pack:SfxPack){if(!this.packs.has(pack.id))this.packs.set(pack.id,structuredClone(pack));}
 async claimPoll(id:string,now:number){if((this.polls.get(id)??0)>now)return false;this.polls.set(id,now+3000);return true;}
}
export interface SfxMedia {has(id:string):Promise<boolean>;put(id:string,bytes:Uint8Array,contentType:string):Promise<void>;get(id:string):Promise<{bytes:ArrayBuffer;contentType:string}|null>}
export class R2SfxMedia implements SfxMedia {
 private bucket:R2Bucket;
 constructor(bucket:R2Bucket){this.bucket=bucket;}
 async has(id:string){return !!(await this.bucket.head('sfx/'+id));}
 async put(id:string,bytes:Uint8Array,contentType:string){await this.bucket.put('sfx/'+id,bytes,{httpMetadata:{contentType}});}
 async get(id:string){const obj=await this.bucket.get('sfx/'+id);return obj?{bytes:await obj.arrayBuffer(),contentType:obj.httpMetadata?.contentType??'application/octet-stream'}:null;}
}
export class MemorySfxMedia implements SfxMedia {
 files=new Map<string,{bytes:ArrayBuffer;contentType:string}>();
 async has(id:string){return this.files.has(id);}
 async put(id:string,bytes:Uint8Array,contentType:string){this.files.set(id,{bytes:Uint8Array.from(bytes).buffer,contentType});}
 async get(id:string){return this.files.get(id)??null;}
}
