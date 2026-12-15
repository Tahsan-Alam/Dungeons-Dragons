import {SPEECH_VERSION} from './ai-speech.ts';
import {tokenEstimate,type MeteredModel} from './ai-pricing.ts';

// Keep the original hold for audit. Older, pending and uncertain receipts
// have no settlement and continue to count for their entire reservation.
export interface Receipt {campaign:string;group?:string;day:string;month:string;reserved:number;settled?:number;payer?:string;status:'pending'|'done';cacheBytes?:number;result?:unknown;usage?:{input:number;output:number};diagnostic?:{outcome:string;httpStatus?:number};}
export function charge(r:Receipt){
 const amount=r.settled;
 return r.status==='done'&&amount!==undefined&&Number.isSafeInteger(amount)&&amount>0?amount:r.reserved;
}
/** Bound by the server before entering a model adapter. Old receipts have no payer. */
export interface DailyAllowance {payer:string;limit:number}
export interface Ledger {revision:number;entries:Record<string,Receipt>;}
export interface LedgerStore {read():Promise<Ledger>;cas(previous:number,next:Ledger):Promise<boolean>;}
export class MemoryLedger implements LedgerStore {
 private value:Ledger={revision:0,entries:{}};
 async read(){return structuredClone(this.value);}
 async cas(previous:number,next:Ledger){if(this.value.revision!==previous)return false;this.value=structuredClone(next);return true;}
}
export class D1Ledger implements LedgerStore {
 private database:D1Database;
 constructor(database:D1Database){this.database=database;}
 async read(){const row=await this.database.prepare('SELECT payload FROM ai_ledger WHERE id = 1').first<{payload:string}>();return row?JSON.parse(row.payload) as Ledger:{revision:0,entries:{}};}
 async cas(previous:number,next:Ledger){
  const result=previous===0?await this.database.prepare('INSERT OR IGNORE INTO ai_ledger (id, revision, payload) VALUES (1, ?, ?)').bind(next.revision,JSON.stringify(next)).run():
   await this.database.prepare('UPDATE ai_ledger SET revision = ?, payload = ? WHERE id = 1 AND revision = ?').bind(next.revision,JSON.stringify(next),previous).run();
  return result.meta.changes===1;
 }
}
export interface Caps {campaign:number;day:number;month:number;concurrency:number;}
export const DEFAULT_CAPS:Caps={campaign:400_000,day:1_000_000,month:4_000_000,concurrency:8};
export const LEDGER_BYTES=600_000;
const bytes=(value:unknown)=>new TextEncoder().encode(JSON.stringify(value)??'null').length;

// The ledger and its clip cache share one D1 row. A full cache must not block
// later requests. Reclaim completed clips in insertion order, preserving the
// permanent receipt (including its charge) just as for a long, one-shot clip.
// Only mutate the candidate revision. A failed CAS must never evict anything.
function fitReservation(next:Ledger){
 const receipts=Object.values(next.entries);
 // Leave room for the result property, token counts and diagnostic on EACH
 // pending receipt, even if several requests finish together.
 let projected=bytes(next)+receipts.reduce((sum,r)=>sum+(r.status==='pending'?(r.cacheBytes??32_000)+512:0),0);
 if(projected<=LEDGER_BYTES)return true;
 for(const receipt of receipts){
  const clip=receipt.result as {version?:unknown;mulaw?:unknown}|undefined;
  if(receipt.status!=='done'||clip?.version!==SPEECH_VERSION||typeof clip.mulaw!=='string')continue;
  receipt.result={speechDelivered:true};
  projected-=bytes(clip)-bytes(receipt.result);
  if(projected<=LEDGER_BYTES)return true;
 }
 return false;
}
export class BudgetLedger {
 private store:LedgerStore;private caps:Caps;private now:()=>number;private daily?:DailyAllowance;
 constructor(store:LedgerStore,caps:Caps=DEFAULT_CAPS,now=Date.now,daily?:DailyAllowance){this.store=store;this.caps=caps;this.now=now;this.daily=daily;}
 async cached(key:string){const r=(await this.store.read()).entries[key];return r?.status==='done'?r.result:null;}
 async reservedKeys(keys:string[]){
  const {entries}=await this.store.read();
  return new Set(keys.filter(key=>Object.hasOwn(entries,key)));
 }
 async reserve(key:string,campaign:string,reserved:number,cacheBytes=32_000,group?:{id:string;limit:number}):Promise<'reserved'|'blocked'|Receipt>{
  if(!Number.isSafeInteger(cacheBytes)||cacheBytes<0||cacheBytes>LEDGER_BYTES||!Number.isSafeInteger(reserved)||reserved<=0||Object.values(this.caps).some(n=>!Number.isSafeInteger(n)||n<1))return 'blocked';
  for(let attempt=0;attempt<32;attempt++){
   const state=await this.store.read();if(state.entries[key])return state.entries[key];
   const day=new Date(this.now()).toISOString().slice(0,10),month=day.slice(0,7),entries=Object.values(state.entries);
   // Count new jobs in the same atomic revision as budget and deduplication.
   // A cached or in-flight key returned above never takes a second slot.
   if(group&&entries.filter(r=>r.campaign===campaign&&r.group===group.id).length>=group.limit)return 'blocked';
   if(entries.length>=8000||entries.filter(r=>r.status==='pending').length>=this.caps.concurrency)return 'blocked';
   // Count pending and completed work across every adventure and tab. Check
   // against the same revision as the shared caps so two calls cannot race.
   if(this.daily){
    const {payer,limit}=this.daily;
    if(!payer||!Number.isSafeInteger(limit)||limit<1)return 'blocked';
    const spent=entries.reduce((sum,r)=>r.payer===payer&&r.day===day?sum+charge(r):sum,0);
    if(reserved>limit-spent)return 'blocked';
   }
   for(const [scope,limit] of [['campaign',this.caps.campaign],['day',this.caps.day],['month',this.caps.month]] as const){
    // The player allowance replaces the per-adventure pool. Standalone jobs
    // without a player still have their original campaign cap.
    if(this.daily&&scope==='campaign')continue;
    const value={campaign,day,month}[scope];if(entries.filter(r=>r[scope]===value).reduce((sum,r)=>sum+charge(r),0)+reserved>limit)return 'blocked';
   }
   const next=structuredClone(state);next.revision++;next.entries[key]={campaign,...(group?{group:group.id}:{}),day,month,reserved,status:'pending',cacheBytes,...(this.daily?{payer:this.daily.payer}:{})};
   if(!fitReservation(next))return 'blocked';
   if(await this.store.cas(state.revision,next))return 'reserved';
  }return 'blocked';
 }
 async finish(key:string,result:unknown,usage?:Receipt['usage'],diagnostic?:Receipt['diagnostic'],model?:MeteredModel){
  for(let attempt=0;attempt<32;attempt++){
   const state=await this.store.read(),receipt=state.entries[key];if(!receipt||receipt.status==='done')return;
   if(bytes(result)>(receipt.cacheBytes??32_000))throw new Error('AI result exceeds reserved storage');
   const next=structuredClone(state);next.revision++;next.entries[key]={...receipt,status:'done',result,usage,diagnostic};
   // The server adapter supplies the model only for a metered completion.
   // Settle in this same CAS so retries or two simultaneous finishes cannot
   // release the difference twice. Never infer usage from a cached result.
   if(model&&usage&&(diagnostic?.outcome==='accepted'||diagnostic?.outcome==='ok')&&
      Number.isSafeInteger(usage.input)&&usage.input>0&&Number.isSafeInteger(usage.output)&&usage.output>0){
    const estimate=tokenEstimate(model,usage.input,usage.output);
    if(estimate<receipt.reserved)next.entries[key].settled=estimate;
   }
   if(bytes(next)>LEDGER_BYTES)throw new Error('AI ledger storage exhausted');
   if(await this.store.cas(state.revision,next))return;
  }throw new Error('AI receipt could not be persisted');
 }
}
