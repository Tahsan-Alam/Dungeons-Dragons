import {aiCaps} from './ai-config.ts';
import {BudgetLedger,D1Ledger,MemoryLedger} from './ai-ledger.ts';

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
