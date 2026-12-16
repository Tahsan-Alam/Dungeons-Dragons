// Server-only MMAudio adapter for the existing Cloudflare Worker runtime.
// Schema and price checked against fal's endpoint documentation, 2026-11-26.
import {PLAYER_PROMPT_LIMIT} from '../game/player-prompt.ts';
import {BudgetLedger} from './ai-ledger.ts';
import {RoomError} from './rooms.ts';

export const FAL_AUDIO_MODEL='fal-ai/mmaudio-v2/text-to-audio';
export const FAL_AUDIO_ENDPOINT=`https://fal.run/${FAL_AUDIO_MODEL}`;
const CACHE_MS=6*24*60*60*1000; // Provider URLs expire; expired receipts never regenerate automatically.
const FAILURE={failed:true} as const;
export interface FalAudioConfig {FAL_KEY?:string;FAL_MODE?:string;FAL_ENABLE_PAID?:string;}
export interface FalAudioInput {
 scope:string;enabled:boolean;prompt:string;duration:number;negative_prompt:string;seed:number;num_steps:number;cfg_strength:number;
}
export interface FalAudioClip {
 source:'fal'|'fixture';model:string|null;audio:{url:string;contentType:string};expiresAt:number|null;requestId?:string;
}
export function falAudioAvailable(config:FalAudioConfig){
 return config.FAL_MODE==='mmaudio'&&config.FAL_ENABLE_PAID==='I_ACCEPT_FAL_CHARGES'&&!!config.FAL_KEY?.trim();
}
const finite=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const text=(v:unknown,max:number)=>typeof v==='string'&&v.length<=max&&!/[\u0000-\u001f<>]/.test(v);
/** Only documented model parameters reach fal. Duration is explicit for cost accounting. */
export function parseFalAudioInput(value:Record<string,unknown>):FalAudioInput|null {
 const {scope,enabled,prompt,duration}=value;
 const negative=value.negative_prompt??'speech, music',seed=value.seed??0,steps=value.num_steps??25,cfg=value.cfg_strength??4.5;
 if(Object.keys(value).some(key=>!['scope','enabled','prompt','duration','negative_prompt','seed','num_steps','cfg_strength'].includes(key))||
  typeof scope!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(scope)||typeof enabled!=='boolean'||!text(prompt,PLAYER_PROMPT_LIMIT)||!(prompt as string).trim()||
  !finite(duration,1,30)||!text(negative,400)||!finite(seed,0,65535)||!Number.isInteger(seed)||
  !finite(steps,4,50)||!Number.isInteger(steps)||!finite(cfg,0,20))return null;
 return {scope,enabled,prompt:(prompt as string).trim(),duration:duration as number,negative_prompt:(negative as string).trim(),seed:seed as number,num_steps:steps as number,cfg_strength:cfg as number};
}
export function falAudioFixture():FalAudioClip {
 return {source:'fixture',model:null,audio:{url:'/audio/sfx/hit-1.mp3',contentType:'audio/mpeg'},expiresAt:null};
}
/** $0.001/output second in microdollars, with the project's 2x reservation margin. */
export const falAudioReservation=(duration:number)=>Math.ceil(duration*1000*2);
const digest=async(value:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(v=>v.toString(16).padStart(2,'0')).join('');
const unavailable=()=>new RoomError('Sound generation is unavailable. The existing game sounds are still available.',503,'FAL_UNAVAILABLE');

function audioFile(value:unknown):FalAudioClip['audio']|null {
 if(!value||typeof value!=='object')return null;
 const file=value as {url?:unknown;content_type?:unknown};
 if(typeof file.url!=='string'||file.url.length>2048)return null;
 try {
  const url=new URL(file.url);
  const allowed=url.hostname==='fal.media'||url.hostname.endsWith('.fal.media')||
   (url.hostname==='storage.googleapis.com'&&url.pathname.startsWith('/falserverless/'));
  if(url.username || url.password) return null;
  if(url.protocol!=='https:'||url.port||!allowed)return null;
  const type=file.content_type;
  if(type!==undefined&&type!=='application/octet-stream'&&type!=='audio/mpeg'&&type!=='audio/mp3'&&type!=='audio/wav'&&type!=='audio/x-wav'&&type!=='audio/flac'&&type!=='audio/x-flac'&&type!=='audio/ogg')return null;
  return {url:url.href,contentType:typeof type==='string'?type:'application/octet-stream'};
 }catch{return null;}
}
async function boundedJson(response:Response):Promise<unknown> {
 const reader=response.body?.getReader();if(!reader)throw unavailable();
 const chunks:Uint8Array[]=[];let size=0;
 for(;;){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>16_384){await reader.cancel();throw unavailable();}chunks.push(part.value);}
 const data=new Uint8Array(size);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}
 return JSON.parse(new TextDecoder().decode(data));
}

export class FalAudio {
 private config:FalAudioConfig;private ledger:BudgetLedger;private transport:typeof fetch;private now:()=>number;
 constructor(config:FalAudioConfig,ledger:BudgetLedger,transport:typeof fetch=(...args)=>fetch(...args),now=Date.now){this.config=config;this.ledger=ledger;this.transport=transport;this.now=now;}
 async generate(input:FalAudioInput,signal?:AbortSignal):Promise<FalAudioClip> {
  const parsed=parseFalAudioInput(input as unknown as Record<string,unknown>);if(!parsed)throw new RoomError('Check the sound prompt, scope and duration.',400,'INVALID_SOUND');
  if(!parsed.enabled)return falAudioFixture();
  if(signal?.aborted)throw unavailable();
  const {scope}=parsed;
  const parameters={prompt:parsed.prompt,duration:parsed.duration,negative_prompt:parsed.negative_prompt,seed:parsed.seed,num_steps:parsed.num_steps,cfg_strength:parsed.cfg_strength};
  const key=await digest(JSON.stringify(['fal-audio-v1',FAL_AUDIO_MODEL,scope,parameters]));
  const reuse=(value:unknown):FalAudioClip=>{
   const clip=value as FalAudioClip|null;
   if(clip?.source!=='fal'||clip.model!==FAL_AUDIO_MODEL||!audioFile({url:clip.audio?.url,content_type:clip.audio?.contentType})||typeof clip.expiresAt!=='number')throw unavailable();
   if(clip.expiresAt<=this.now())throw new RoomError('This temporary sound clip has expired. It will not be regenerated automatically.',410,'FAL_CLIP_EXPIRED');
   return clip;
  };
  const cached=await this.ledger.cached(key);if(cached!==null)return reuse(cached);
  if(!falAudioAvailable(this.config))throw unavailable();
  // One reservation per scope, model, normalized input and seed, even after a
  // failure or uncertain timeout. Concurrent callers never submit a second job.
  const receipt=await this.ledger.reserve(key,`fal-audio:${scope}`,falAudioReservation(parsed.duration),4096);
  if(receipt==='blocked')throw new RoomError('There isn’t enough player or site allowance. Recorded sounds are still available.',429,'AI_BUDGET_REACHED');
  if(receipt!=='reserved'){
   if(receipt.status==='pending')throw new RoomError('This sound request is already reserved. It will not be submitted again.',409,'FAL_PENDING');
   return reuse(receipt.result);
  }
  let clip:FalAudioClip|undefined,httpStatus:number|undefined,outcome='transport_error';
  try {
   const response=await this.transport(FAL_AUDIO_ENDPOINT,{method:'POST',headers:{Authorization:`Key ${this.config.FAL_KEY}`,'Content-Type':'application/json'},
    body:JSON.stringify(parameters),redirect:'manual',signal:AbortSignal.any([AbortSignal.timeout(60_000),...(signal?[signal]:[])])});
   httpStatus=response.status;
   if(!response.ok){outcome=response.status===401?'authentication':response.status===403?'account_locked':response.status===429?'rate_limited':'provider_error';await response.body?.cancel();throw unavailable();}
   outcome='invalid_response';
   const data=await boundedJson(response) as {audio?:unknown};const audio=audioFile(data?.audio);if(!audio)throw unavailable();
   const requestId=response.headers.get('x-fal-request-id');
   clip={source:'fal',model:FAL_AUDIO_MODEL,audio,expiresAt:this.now()+CACHE_MS,
    ...(requestId&&/^[a-zA-Z0-9_-]{1,128}$/.test(requestId)?{requestId}:{})};
   outcome='accepted';
  }catch{/* No paid retries, provider bodies, prompts or credentials in logs. */}
  // A failed write leaves the reservation pending, still preventing another bill.
  await this.ledger.finish(key,clip??FAILURE,undefined,{outcome,...(httpStatus!==undefined?{httpStatus}:{})});
  if(!clip)throw unavailable();
  return clip;
 }
}
