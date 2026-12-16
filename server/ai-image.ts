import {RoomError} from './rooms.ts';
import type {BudgetLedger} from './ai-ledger.ts';
import {PLAYER_PROMPT_LIMIT,promptLength} from '../game/player-prompt.ts';
import {creationText,isPortraitId} from '../game/creation.ts';
import {validPresentation,type Presentation} from '../game/hero-look.ts';
import {HERO_CLASSES,type HeroClass} from '../game/types.ts';
import {borrowedName} from '../game/paint-words.ts';
import {COLOUR_RULE,styleSafeSubject} from '../game/world-art.ts';
import {openAIPaint,PAINT_MODEL} from './openai-paint.ts';

/* Painting a hero or Game Master with OpenAI or the team's optional fal LoRA.
   The player describes them in their own words (and, for a hero, picks the class that sets their gear); the server
   wraps that in the style prompt, checks the words, paints one picture per try, reserves
   the cost in the shared AI ledger, holds each player to a daily allowance, and stores images by id.
   Nothing here runs unless the owner configured it (see imagesAvailable and AI-SETUP.md). */

export type ImageEnv=Pick<Cloudflare.Env,'FAL_KEY'|'FAL_LORA_URL'|'AI_ENABLE_IMAGES'|'AI_IMAGE_PROVIDER'|'AI_IMAGES_PER_PLAYER_DAY'|'AI_WORLD_IMAGES_PER_PLAYER_DAY'|'OPENAI_API_KEY'|'AI_MODE'|'AI_ENABLE_PAID'>;
/** One picture per try: each of the daily paintings is its own description. */
export const IMAGES_PER_PAINT=1;
/** One bounded, low-quality Flare render or one fal image, including headroom for style inputs. */
export const PAINT_RESERVE_MICRO_USD=IMAGES_PER_PAINT*40_000;
export const MAX_IMAGE_BYTES=1_200_000;
const FAL_ENDPOINT='https://fal.run/fal-ai/flux-lora';

export function imageProvider(env:ImageEnv){
 if(env.AI_ENABLE_IMAGES!=='I_ACCEPT_PAID_IMAGES')return null;
 const openai=env.AI_MODE==='openai'&&env.AI_ENABLE_PAID==='I_ACCEPT_SMALL_API_CHARGES'&&!!env.OPENAI_API_KEY?.trim();
 const provider=env.AI_IMAGE_PROVIDER??(openai?'openai':'fal');
 if(provider==='openai'&&openai)return 'openai';
 if(provider==='fal'&&env.FAL_KEY?.trim()&&/^https:\/\/[a-z0-9.-]*fal\.(media|ai|run)\//.test(env.FAL_LORA_URL??''))return 'fal';
 return null;
}
export const imagesConfigured=(env:ImageEnv)=>imageProvider(env)!==null;
/** Optional owner restrictions in addition to the provider budget. */
export function worldImagesPerPlayerDay(env:ImageEnv){
 const value=env.AI_WORLD_IMAGES_PER_PLAYER_DAY;
 return value===undefined?null:/^\d+$/.test(value)?Math.min(Number(value),30):0;
}
/** Images each player may make per UTC day; the owner can lower or raise it, never past 12. */
export function imagesPerPlayerDay(env:ImageEnv){
 const value=env.AI_IMAGES_PER_PLAYER_DAY;
 return value===undefined?null:/^\d+$/.test(value)?Math.min(Number(value),12):0;
}

/** The longest description a player may give the painter. */
export const PAINT_DESCRIPTION_MAX=PLAYER_PROMPT_LIMIT;
export interface HeroPaintRequest {kind:'hero';presentation?:Presentation;heroClass:HeroClass;description:string;requestId:string}
export interface MasterPaintRequest {kind:'master';description:string;requestId:string}
type PaintRequest=HeroPaintRequest|MasterPaintRequest;
export function parsePaintRequest(v:Record<string,unknown>):PaintRequest|null{
 const description=typeof v.description==='string'?v.description.replace(/\s+/g,' ').trim():'';
 if(typeof v.description!=='string'||promptLength(v.description)>PAINT_DESCRIPTION_MAX)return null;
 if(description.length<3||!creationText(description,description.length)||typeof v.requestId!=='string'||!/^[a-zA-Z0-9-]{8,64}$/.test(v.requestId))return null;
 if(v.kind==='master')return {kind:'master',description,requestId:v.requestId};
 if(v.presentation!==undefined&&!validPresentation(v.presentation))return null;
 return v.kind==='hero'&&HERO_CLASSES.includes(v.heroClass as HeroClass)?{kind:'hero',...(v.presentation?{presentation:v.presentation}:{}),heroClass:v.heroClass as HeroClass,description,requestId:v.requestId}:null;
}

// Matches the training captions (full body, centred, plain white) so the picture can be cut out and stood on the ground.
const FRAME='feet visible, whole figure inside the frame, standing, front view, centered, plain white background, no glow halo, no border, no text, no signature';
const CLASS_WORDS:Record<HeroClass,string>={
 knight:'a knight in plate armour with a sword and a round shield',guardian:'a guardian in heavy armour with a tall shield and a spear',
 rogue:'a rogue in a dark hood and leather with two daggers',ranger:'a ranger in a hood and cloak with a longbow and a quiver',
 mage:'a mage in a long robe with a staff and a little magic in one hand',cleric:'a cleric in robes with a holy symbol and a mace',
 bard:'a bard in a doublet and cape playing a lute',druid:'a druid with a gnarled wooden staff, leaves and a fur mantle',
};
/** A hero's prompt: the class sets the gear (it sets every rule too); the player's words describe the rest. */
export function heroPaintPrompt(r:HeroPaintRequest){
 // Class props are defaults. Don't force robes or even feet onto a floating spirit.
 const subject=styleSafeSubject(r.description,r.description.length);
 const unusual=/\b(?:spirit|wisp|ghost|elemental|slime|blob|serpent|orb|floating|limbless|legless|non[- ]?humanoid)\b/i.test(subject);
 const specific=unusual||/\b(?:no|without|instead|only|wears?|wearing|dressed|outfit|costume|armou?r|cloak|robe|tunic|gown|suit|jacket|coat|dress|uniform)\b/i.test(subject);
 const role=specific?`fantasy ${r.heroClass}, keep the specified form and outfit`:CLASS_WORDS[r.heroClass];
 const framing=unusual?'whole figure inside the frame, centered, plain white background, no border, no text, no signature':`full body from head to feet, ${FRAME}`;
 const preference=r.presentation&&r.presentation!=='any'?r.presentation+' appearance, ':'';
 return `PRSTYLE, ${preference}${subject}, a fantasy hero, ${role}, ${framing}, ${COLOUR_RULE}`;
}
/** LoRA strength for hero paintings: enough for the team's colour and light, not so much that it overrides the description. */
export const HERO_LORA_SCALE=.8;

export interface ImageStore {put(id:string,contentType:string,base64:string,now:number):Promise<void>;get(id:string):Promise<{contentType:string;base64:string}|null>}
export class D1ImageStore implements ImageStore {
 private db:D1Database;constructor(db:D1Database){this.db=db;}
 async put(id:string,contentType:string,base64:string,now:number){await this.db.prepare('INSERT OR IGNORE INTO painted_images (id, content_type, bytes, created_at) VALUES (?, ?, ?, ?)').bind(id,contentType,base64,now).run();}
 async get(id:string){if(!isPortraitId(id))return null;const row=await this.db.prepare('SELECT content_type, bytes FROM painted_images WHERE id = ?').bind(id).first<{content_type:string;bytes:string}>();return row?{contentType:row.content_type,base64:row.bytes}:null;}
}
export class MemoryImageStore implements ImageStore {
 rows=new Map<string,{contentType:string;base64:string}>();
 async put(id:string,contentType:string,base64:string){if(!this.rows.has(id))this.rows.set(id,{contentType,base64});}
 async get(id:string){return this.rows.get(id)??null;}
}

const toBase64=(bytes:Uint8Array)=>{let s='';for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(s);};
const hex=(bytes:ArrayBuffer)=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');

/** A free moderation check of the player's description, when the server has an OpenAI key. */
export async function descriptionFlagged(text:string,env:ImageEnv,fetcher:typeof fetch,signal?:AbortSignal){
 if(!text||!env.OPENAI_API_KEY)return false;
 const response=await fetcher('https://api.openai.com/v1/moderations',{method:'POST',signal,headers:{authorization:`Bearer ${env.OPENAI_API_KEY}`,'content-type':'application/json'},body:JSON.stringify({model:'omni-moderation-latest',input:text})});
 if(!response.ok)throw new RoomError('The description could not be checked just now. Try again in a moment.',503,'PAINT_UNAVAILABLE');
 const data=await response.json() as {results?:{flagged?:boolean}[]};
 if(typeof data.results?.[0]?.flagged!=='boolean')throw new RoomError('The description could not be checked.',503,'PAINT_UNAVAILABLE');
 return data.results.some(r=>r.flagged);
}

/** Both providers use one reservation and one content-addressed store. A failed
    request may have been billed, so never retry or switch providers automatically. */
export async function paintAsset(input:{kind:'hero'|'master'|'scene'|'creature'|'sheet';prompt:string;width:number;height:number;key:string;scope:string;loraScale?:number;cacheOnly?:boolean},deps:{env:ImageEnv;ledger:BudgetLedger;store:ImageStore;fetcher?:typeof fetch;now?:number;signal?:AbortSignal}):Promise<string>{
 const {env,ledger,store}=deps,fetcher=deps.fetcher??fetch,now=deps.now??Date.now();
 const provider=imageProvider(env);
 if(!provider)throw new RoomError('Painting is unavailable.',503,'PAINT_UNAVAILABLE');
 // A retry may see some paintings from the first attempt in the library.
 // Never assign the same paid slot to a different subject or image format.
 const stamp=async()=>input.kind==='hero'||input.kind==='master'?undefined:
  hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input.kind+'\n'+input.prompt))).slice(0,32);
 const receipt=async(images:string[])=>{
  const signature=await stamp();
  return signature?{images,stamp:signature}:{images};
 };
 const cached=await ledger.cached(input.key) as {images:string[];stamp?:string}|null;
 if(cached){if(!cached.images.length||cached.stamp!==await stamp())throw new RoomError('That painting did not finish. Try again.',503,'PAINT_UNAVAILABLE');return cached.images[0];}
 if(input.cacheOnly)throw new RoomError('This painting is already being made. Try again in a moment.',409,'PAINT_PENDING');
 const reservation=await ledger.reserve(input.key,input.scope,PAINT_RESERVE_MICRO_USD,4_000);
 if(reservation==='blocked')throw new RoomError('Today’s painting allowance is used up.',503,'PAINT_ALLOWANCE');
 if(reservation!=='reserved')throw new RoomError('This painting is already being made. Try again in a moment.',409,'PAINT_PENDING');
 let outcome='failed';
 try{
  if(provider==='openai'){
   const {bytes,type,usage}=await openAIPaint(input.kind,input.prompt,env.OPENAI_API_KEY!,fetcher,MAX_IMAGE_BYTES,deps.signal);
   const id=hex(await crypto.subtle.digest('SHA-256',bytes)).slice(0,32);
   await store.put(id,type,toBase64(bytes),now);
   await ledger.finish(input.key,await receipt([id]),usage,{outcome:'ok'},PAINT_MODEL);
   return id;
  }
  const response=await fetcher(FAL_ENDPOINT,{method:'POST',signal:deps.signal,headers:{authorization:`Key ${env.FAL_KEY}`,'content-type':'application/json'},
   body:JSON.stringify({prompt:input.prompt,loras:[{path:env.FAL_LORA_URL,scale:input.loraScale??1.1}],image_size:{width:input.width,height:input.height},num_images:IMAGES_PER_PAINT,num_inference_steps:28,guidance_scale:3.5,enable_safety_checker:true,output_format:'jpeg'})});
  if(!response.ok){outcome=`fal ${response.status}`;throw new RoomError('The painter could not finish. Try again in a moment.',503,'PAINT_UNAVAILABLE');}
  const data=await response.json() as {images?:{url?:string}[];has_nsfw_concepts?:boolean[]};
  const images:string[]=[];
  for(const [i,image] of (data.images??[]).slice(0,IMAGES_PER_PAINT).entries()){
   if(data.has_nsfw_concepts?.[i]||!image.url||!/^https:\/\/[a-z0-9.-]*fal\.(media|ai|run)\//.test(image.url))continue;
   const file=await fetcher(image.url,{signal:deps.signal});
   const type=file.headers.get('content-type')?.split(';')[0]??'';
   if(!file.ok||!['image/jpeg','image/png','image/webp'].includes(type))continue;
   const bytes=new Uint8Array(await file.arrayBuffer());if(!bytes.length||bytes.length>MAX_IMAGE_BYTES)continue;
   const id=hex(await crypto.subtle.digest('SHA-256',bytes)).slice(0,32);
   await store.put(id,type,toBase64(bytes),now);images.push(id);
  }
  if(!images.length){outcome='no safe image';throw new RoomError('Nothing came back that could be used. Try a different description.',503,'PAINT_EMPTY');}
  outcome='ok';
  await ledger.finish(input.key,await receipt(images),undefined,{outcome});
  return images[0];
 }catch(error){
  await ledger.finish(input.key,{images:[]},undefined,{outcome}).catch(()=>{});
  throw error instanceof RoomError?error:new RoomError('The painter could not be reached. Try again in a moment.',503,'PAINT_UNAVAILABLE');
 }
}

/** Paints one character (see the file comment for the checks around it). */
export async function paintPicture(request:PaintRequest,deps:{env:ImageEnv;ledger:BudgetLedger;store:ImageStore;fetcher?:typeof fetch;now?:number;signal?:AbortSignal}):Promise<{images:string[]}>{
 const {env}=deps,fetcher=deps.fetcher??fetch,now=deps.now??Date.now();
 if(!imagesConfigured(env))throw new RoomError('Painting is unavailable here. You can still use built-in art.',503,'PAINT_UNAVAILABLE');
 const key=request.kind==='master'?`paint:master:${request.requestId}`:`paint:${request.requestId}`;
 const cached=await deps.ledger.cached(key) as {images:string[]}|null;
 if(cached){if(!cached.images.length)throw new RoomError('That painting did not finish. Try again.',503,'PAINT_UNAVAILABLE');return cached;}
 const borrowed=borrowedName(request.description);
 if(borrowed)throw new RoomError(`“${borrowed}” belongs to another story. Describe how they look instead.`,400,'PAINT_BORROWED');
 if(await descriptionFlagged(request.description,env,fetcher,deps.signal))throw new RoomError('That description can’t be painted. Try different words.',400,'PAINT_REJECTED');
 try{
  const prompt=request.kind==='hero'?heroPaintPrompt(request):
   `PRSTYLE, ${styleSafeSubject(request.description,request.description.length)}, one fantasy storyteller in the requested form, centered square portrait, painted storybook illustration, dark navy night sky with golden flecks, no text, no frame, ${COLOUR_RULE}`;
  const id=await paintAsset({kind:request.kind,prompt,width:request.kind==='hero'?768:896,height:request.kind==='hero'?1024:896,key,scope:`paint:${new Date(now).toISOString().slice(0,10)}`,loraScale:HERO_LORA_SCALE},deps);
  return {images:[id]};
 }catch(error){
  if(error instanceof RoomError&&error.code==='PAINT_ALLOWANCE')throw new RoomError('There isn’t enough player or site allowance for a new portrait right now. You can still use built-in art.',503,'PAINT_ALLOWANCE');
  throw error;
 }
}
