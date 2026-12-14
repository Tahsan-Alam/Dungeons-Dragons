import {aiCaps} from './ai-config.ts';
import {BudgetLedger,charge,D1Ledger,MemoryLedger,type Caps,type LedgerStore} from './ai-ledger.ts';

export const PLAYER_DAY={openai:5_000_000,fal:2_000_000} as const;
type Provider=keyof typeof PLAYER_DAY;

function name(request:Request){
 return (new URL(request.url).protocol==='https:'?'__Host-':'')+'painted-realms-player';
}

function browserId(request:Request){
 const prefix=name(request)+'=';
 const values=(request.headers.get('cookie')??'').split(';').map(v=>v.trim()).filter(v=>v.startsWith(prefix));
 const id=values.length===1?values[0].slice(prefix.length):'';
 return /^[0-9a-f]{32}$/.test(id)?id:null;
}

/** A guest identifier, never an access credential or a room token. */
export function playerCookie(request:Request){
 if(browserId(request))return null;
 const secure=new URL(request.url).protocol==='https:'?'; Secure':'';
 return name(request)+'='+crypto.randomUUID().replaceAll('-','')+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000'+secure;
}

export async function payerKey(request:Request,provider:Provider){
 const id=browserId(request);
 // No fresh allowance per request if cookies are absent. A shared fallback
 // also covers clients which reach a paid route before the access check.
 const identity=id?'browser:'+id:'network:'+(request.headers.get('cf-connecting-ip')??'local-preview');
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(provider+':'+identity));
 return provider+':'+Array.from(new Uint8Array(digest,0,16),b=>b.toString(16).padStart(2,'0')).join('');
}

/** Bind the provider and player on the server, independently of mutable
 * character names, room codes, prompts and client-supplied creation scopes. */
export async function requestLedger(request:Request,env:Cloudflare.Env,provider:Provider|null){
 const store=env.DB?new D1Ledger(env.DB):new MemoryLedger();
 const allowance=provider&&env.DB
  ?{payer:await payerKey(request,provider),limit:PLAYER_DAY[provider]}
  :{payer:'',limit:0};
 return new BudgetLedger(store,aiCaps(env),Date.now,allowance);
}

/** Aggregate from one snapshot, with the same UTC periods and microdollar
 * charges as reserve(). Never return a payer key, room, request or prompt.
 * Visitors without a browser cookie must not see a shared network's usage. */
export async function playerUsage(request:Request,store:LedgerStore,caps:Caps,asOf=Date.now()){
 if(!browserId(request))return null;
 const [openai,fal,ledger]=await Promise.all([payerKey(request,'openai'),payerKey(request,'fal'),store.read()]);
 const day=new Date(asOf).toISOString().slice(0,10),month=day.slice(0,7);
 const bucket=(limit:number)=>({used:0,held:0,limit});
 const usage={asOf,openai:bucket(PLAYER_DAY.openai),fal:bucket(PLAYER_DAY.fal),
  shared:{day:bucket(caps.day),month:bucket(caps.month)}};
 for(const r of Object.values(ledger.entries)){
  const key=r.status==='pending'?'held':'used',amount=charge(r);
  if(r.month===month)usage.shared.month[key]+=amount;
  if(r.day!==day)continue;
  usage.shared.day[key]+=amount;
  if(r.payer===openai)usage.openai[key]+=amount;
  if(r.payer===fal)usage.fal[key]+=amount;
 }
 return usage;
}
