/** An unavailable download can be tried again on a later visit. A malformed
 * painting is unusable even if the connection is fine. */
export type ArtFailure='invalid'|'unavailable';
type Entry<T>={value:T|ArtFailure;bytes:number;retryAfter:number};

/** Holds the currently displayed art and a small reserve for recent worlds.
 * Evicting a mounted image makes its next render start another decode, which
 * can loop on a board with more visible images than the cache holds. */
export class WorldArtCache<T extends object>{
 private entries=new Map<string,Entry<T>>();
 private pending=new Map<string,Promise<T|ArtFailure>>();
 private listeners=new Map<string,Set<()=>void>>();
 private bytes=0;
 private load:(key:string)=>Promise<T|'invalid'>;
 private size:(key:string,value:T)=>number;
 private maxBytes:number;
 private maxEntries:number;

 constructor(load:(key:string)=>Promise<T|'invalid'>,size:(key:string,value:T)=>number,maxBytes=24*1024*1024,maxEntries=24){
  this.load=load;this.size=size;this.maxBytes=maxBytes;this.maxEntries=maxEntries;
 }

 /** React reads this synchronously. Starting work is reserved for subscriptions and approvals. */
 peek(key:string){return this.entries.get(key)?.value;}

 watch(key:string,notify:()=>void){
  const group=this.listeners.get(key)??new Set();
  group.add(notify);
  this.listeners.set(key,group);
  void this.get(key);
  return ()=>{
   group.delete(notify);
   if(group.size===0){
    this.listeners.delete(key);
    this.trim();
   }
  };
 }

 get(key:string):Promise<T|ArtFailure>{
  const task=this.pending.get(key);
  if(task)return task;
  const found=this.entries.get(key);
  if(found){
   this.entries.delete(key);
   if(!found.retryAfter||Date.now()<found.retryAfter){
    this.entries.set(key,found);
    return Promise.resolve(found.value);
   }
   this.bytes-=found.bytes;
  }
  const next=this.load(key).catch(()=>'unavailable' as const).then(value=>{
   const bytes=typeof value==='string'?0:this.size(key,value);
   this.entries.set(key,{value,bytes,retryAfter:value==='unavailable'?Date.now()+30_000:0});
   this.bytes+=bytes;
   this.pending.delete(key);
   this.trim();
   for(const notify of this.listeners.get(key)??[])notify();
   return value;
  });
  this.pending.set(key,next);
  return next;
 }

 private trim(){
  for(const [key,entry] of this.entries){
   if(this.entries.size<=this.maxEntries&&this.bytes<=this.maxBytes)break;
   if(this.listeners.has(key))continue;
   this.entries.delete(key);
   this.bytes-=entry.bytes;
  }
 }
}
