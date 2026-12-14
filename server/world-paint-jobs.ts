// Only owners reserve budget. A worker that loses a race can follow a job,
// but it never takes over a slow job or retries a possibly billed failure.
const LEASE_MS=180_000,RESULT_MS=30_000;
interface Job {fingerprint:string;owner:string;image_id:string|null;expires_at:number}
export interface PaintJobs {
 acquire(keys:string[],owner:string,now:number):Promise<Set<string>>;
 read(keys:string[]):Promise<Job[]>;
 finish(key:string,owner:string,id:string|undefined,now:number):Promise<void>;
}
export async function paintKey(kind:string,prompt:string){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('world-v1\n'+kind+'\n'+prompt));
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}

export class D1PaintJobs implements PaintJobs {
 private db:D1Database;
 constructor(db:D1Database){this.db=db;}
 async acquire(keys:string[],owner:string,now:number){
  // All four claims are atomic, including expiration after a crashed worker.
  const db=this.db;
  const [,claimed]=await db.batch<{fingerprint:string}>([
   db.prepare('DELETE FROM world_paint_jobs WHERE expires_at<=?').bind(now),
   db.prepare(`INSERT OR IGNORE INTO world_paint_jobs (fingerprint,owner,expires_at)
    VALUES ${keys.map(()=>'(?,?,?)').join(',')} RETURNING fingerprint`)
    .bind(...keys.flatMap(key=>[key,owner,now+LEASE_MS])),
  ]);
  return new Set(claimed.results.map(row=>row.fingerprint));
 }
 async read(keys:string[]){
  // Even a recently published result must still pass the library rejection check.
  const {results}=await this.db.prepare(`SELECT j.* FROM world_paint_jobs j
    LEFT JOIN world_assets a ON j.image_id=a.id
    WHERE j.fingerprint IN (${keys.map(()=>'?').join(',')}) AND (j.image_id IS NULL OR a.status='ready')`)
    .bind(...keys).all<Job>();
  return results;
 }
 async finish(key:string,owner:string,id:string|undefined,now:number){
  if(id)await this.db.prepare('UPDATE world_paint_jobs SET image_id=?,expires_at=? WHERE fingerprint=? AND owner=?')
   .bind(id,now+RESULT_MS,key,owner).run();
  else await this.db.prepare('DELETE FROM world_paint_jobs WHERE fingerprint=? AND owner=?').bind(key,owner).run();
 }
}

export class MemoryPaintJobs implements PaintJobs {
 private jobs=new Map<string,Job>();
 async acquire(keys:string[],owner:string,now:number){
  for(const [key,row] of this.jobs)if(row.expires_at<=now)this.jobs.delete(key);
  const owned=new Set<string>();
  for(const key of keys)if(!this.jobs.has(key)){
   this.jobs.set(key,{fingerprint:key,owner,image_id:null,expires_at:now+LEASE_MS});
   owned.add(key);
  }
  return owned;
 }
 async read(keys:string[]){return keys.flatMap(key=>this.jobs.get(key)??[]);}
 async finish(key:string,owner:string,id:string|undefined,now:number){
  const row=this.jobs.get(key);
  if(row?.owner!==owner)return;
  if(id)this.jobs.set(key,{...row,image_id:id,expires_at:now+RESULT_MS});
  else this.jobs.delete(key);
 }
 reject(id:string){for(const [key,row] of this.jobs)if(row.image_id===id)this.jobs.delete(key);}
}

function delay(ms:number,signal?:AbortSignal){
 return new Promise<void>(resolve=>{
  const finish=()=>{clearTimeout(timer);signal?.removeEventListener('abort',finish);resolve();};
  const timer=setTimeout(finish,ms);
  signal?.addEventListener('abort',finish,{once:true});
  if(signal?.aborted)finish();
 });
}

/** Poll one small batch even if all four paintings are shared. If a leader
 * fails or disappears, keep the built-in art for its unfinished slots. */
export async function followPaintings(jobs:PaintJobs,keys:string[],signal?:AbortSignal){
 const found=new Map<string,string>();
 const start=Date.now();
 let pause=100;
 while(keys.length&&!signal?.aborted&&Date.now()-start<120_000){
  const rows=await jobs.read(keys).catch(()=>[]);
  for(const row of rows)if(row.image_id)found.set(row.fingerprint,row.image_id);
  keys=rows.filter(row=>!row.image_id).map(row=>row.fingerprint);
  if(keys.length){
   await delay(pause,signal);
   pause=Math.min(pause*2,5_000);
  }
 }
 return found;
}
