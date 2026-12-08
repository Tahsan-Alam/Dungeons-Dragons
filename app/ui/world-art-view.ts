'use client';
import {useSyncExternalStore} from 'react';
import type {Biome} from '../../game/types.ts';
import type {StoryBlueprint} from '../../game/creation.ts';
import {CURATED_SCENES,SCENE_FOR_REGION,parseWorldArt,selectWorldArt,type CuratedScene,type WorldArt} from '../../game/world-art.ts';
import type {GameMasterPersonality} from '../../game/game-master.ts';
import {cutOut,portraitUrl} from './painted-portrait.ts';

/* Showing world art (game/world-art.ts). Curated pieces are project files. A painted piece is shown only after this
   browser has checked it: the style gate below must find flat colour, and a creature must cut cleanly from a plain
   background. Anything that fails shows its curated fallback, and the painting is reported so the library stops
   offering it to later worlds. */

/** Flat colour: most of a picture is smooth (neighbouring pixels nearly equal) and covered by a few main colours. */
export interface StyleScore {smooth:number;palette:number}
/** Thresholds calibrated December 2026 at the sample size below (200 px wide):
    should pass — curated scenes (palette .944–.994), curated creatures (.860–.985), the 38 LoRA training figures (.815–.984);
    should fail — the painterly tower and title art (.280–.734) and photo-like noise (.332–.579).
    Palette is the deciding measure; smoothness only backs it up (small outlined figures score as low as .42). */
export const FLAT_STYLE={smooth:.4,palette:.78};
export const flatEnough=(score:StyleScore)=>score.smooth>=FLAT_STYLE.smooth&&score.palette>=FLAT_STYLE.palette;

/** Scores pixels (RGBA); `opaque` limits it to the figure after a cut-out. */
export function styleScore(data:Uint8ClampedArray,width:number,height:number,opaque=false):StyleScore{
 let counted=0,smooth=0;const bins=new Map<number,number>();
 const at=(x:number,y:number)=>(y*width+x)*4;
 for(let y=0;y<height-1;y++)for(let x=0;x<width-1;x++){
  const i=at(x,y);if(opaque&&data[i+3]<200)continue;
  counted++;
  const r=data[i],g=data[i+1],b=data[i+2],right=at(x+1,y),down=at(x,y+1);
  const diff=Math.max(Math.abs(r-data[right])+Math.abs(g-data[right+1])+Math.abs(b-data[right+2]),Math.abs(r-data[down])+Math.abs(g-data[down+1])+Math.abs(b-data[down+2]));
  if(diff<=18)smooth++;
  const bin=(r>>4)<<8|(g>>4)<<4|(b>>4);bins.set(bin,(bins.get(bin)??0)+1);
 }
 if(!counted)return {smooth:0,palette:0};
 const top=[...bins.values()].sort((a,b)=>b-a).slice(0,12).reduce((s,n)=>s+n,0);
 return {smooth:smooth/counted,palette:top/counted};
}

/** A painted creature cut into a square frame, ground line near the bottom, like the curated creatures' footing. */
export const CREATURE_FRAME={W:320,H:320,GROUND:308,TOP:16};
export interface PaintedCreature {art:string}
export interface PaintedScene {art:string}
type Ready=PaintedCreature|PaintedScene|'failed';
const done=new Map<string,Ready>(),running=new Set<string>(),reported=new Set<string>(),listeners=new Set<()=>void>();
let version=0;const notify=()=>{version++;for(const l of listeners)l();};

async function load(id:string){
 const image=new Image();image.crossOrigin='anonymous';image.src=portraitUrl(id);await image.decode();
 const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
 const ctx=canvas.getContext('2d',{willReadFrequently:true})!;ctx.drawImage(image,0,0);
 return {canvas,ctx};
}
/** A small copy for the style score: enough to judge, quick to count. */
function sample(source:HTMLCanvasElement){
 const scale=Math.min(1,200/source.width),w=Math.max(1,Math.round(source.width*scale)),h=Math.max(1,Math.round(source.height*scale));
 const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d',{willReadFrequently:true})!;
 ctx.imageSmoothingEnabled=false;ctx.drawImage(source,0,0,w,h);return ctx.getImageData(0,0,w,h);
}
async function prepareScene(id:string):Promise<PaintedScene>{
 const {canvas}=await load(id),pixels=sample(canvas);
 if(!flatEnough(styleScore(pixels.data,pixels.width,pixels.height)))throw new Error('style');
 return {art:portraitUrl(id)};
}
async function prepareCreature(id:string):Promise<PaintedCreature>{
 const {W,H,GROUND,TOP}=CREATURE_FRAME;
 const {canvas,ctx}=await load(id),pixels=ctx.getImageData(0,0,canvas.width,canvas.height),box=cutOut(pixels.data,canvas.width,canvas.height);
 if(!box||((box.maxX-box.minX)>canvas.width*.9&&(box.maxY-box.minY)>canvas.height*.9))throw new Error('background');
 const edge=3;if(box.minX<edge||box.minY<edge||box.maxX>=canvas.width-edge||box.maxY>=canvas.height-edge)throw new Error('cropped');
 ctx.putImageData(pixels,0,0);
 const check=sample(canvas);if(!flatEnough(styleScore(check.data,check.width,check.height,true)))throw new Error('style');
 const bw=box.maxX-box.minX+1,bh=box.maxY-box.minY+1,scale=Math.min((GROUND-TOP)/bh,(W-12)/bw);
 const out=document.createElement('canvas');out.width=W;out.height=H;
 out.getContext('2d')!.drawImage(canvas,box.minX,box.minY,bw,bh,(W-bw*scale)/2,GROUND-bh*scale,bw*scale,bh*scale);
 return {art:out.toDataURL('image/png')};
}
/** Tells the server a painting failed this browser's checks, once; it leaves the library for later worlds. */
function report(id:string){
 if(reported.has(id))return;reported.add(id);
 void fetch('/api/ai/world-art',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'reject',id})}).catch(()=>{});
}
function prepared<T extends PaintedCreature|PaintedScene>(kind:'scene'|'creature',id:string|undefined):T|undefined{
 if(!id||typeof document==='undefined')return undefined;
 const key=`${kind}:${id}`,ready=done.get(key);
 if(ready)return ready==='failed'?undefined:ready as T;
 if(!running.has(key)){
  running.add(key);
  (kind==='scene'?prepareScene(id):prepareCreature(id))
   .then(piece=>done.set(key,piece),error=>{done.set(key,'failed');if(error instanceof Error&&['style','background','cropped'].includes(error.message))report(id);})
   .finally(()=>{running.delete(key);notify();});
 }
 return undefined;
}
/** The checked figure for a painted creature, or undefined while it loads or if it failed (the curated art stands in). */
export const paintedCreature=(id:string|undefined)=>prepared<PaintedCreature>('creature',id);
export const worldArtFailed=(kind:'scene'|'creature',id:string)=>done.get(`${kind}:${id}`)==='failed';
const subscribe=(l:()=>void)=>{listeners.add(l);return()=>{listeners.delete(l)}};
/** Re-renders when any world painting finishes its checks. */
export function useWorldArtTick(){return useSyncExternalStore(subscribe,()=>version,()=>0);}

/** The curated scene for a world: its art's fallback or key, else its region. */
export function curatedSceneOf(story:Pick<StoryBlueprint,'art'>|undefined,biome:Biome):CuratedScene{
 const scene=story?.art?.scene;return scene?(scene.kind==='curated'?scene.key:scene.fallback):SCENE_FOR_REGION[biome];
}
export interface WorldSceneView {src:string;painted:boolean}
/** The scene to show for a world: a checked painting, or the curated preview (wide) or backdrop (day or dusk). */
export function worldScene(story:Pick<StoryBlueprint,'art'>|undefined,biome:Biome,use:'preview'|'backdrop',night=false):WorldSceneView{
 const scene=story?.art?.scene,painted=scene?.kind==='painted'?prepared<PaintedScene>('scene',scene.id):undefined;
 if(painted)return {src:painted.art,painted:true};
 const curated=CURATED_SCENES[curatedSceneOf(story,biome)];
 return {src:use==='preview'?curated.preview:night?curated.dusk:curated.day,painted:false};
}
/** worldScene as a hook: re-renders when a painting has been checked. */
export function useWorldScene(story:Pick<StoryBlueprint,'art'>|undefined,biome:Biome,use:'preview'|'backdrop',night=false){
 useWorldArtTick();return worldScene(story,biome,use,night);
}

/** Asks the server for a world's art (server/world-art.ts). Painting happens only if `paint` and the server agrees;
    if the request fails, the curated art is chosen here, so approving a world never waits on painting. */
export async function requestWorldArt(input:{brief:string;story:StoryBlueprint;personality:GameMasterPersonality;paint:boolean;signal?:AbortSignal}):Promise<{art:WorldArt;note?:string;painted:number;reused:number}>{
 const {art:_old,...plan}=input.story;void _old;
 try{
  const response=await fetch('/api/ai/world-art',{method:'POST',signal:input.signal,headers:{'Content-Type':'application/json'},
   body:JSON.stringify({action:'prepare',brief:input.brief,story:plan,personality:input.personality,generate:input.paint,requestId:crypto.randomUUID()})});
  const data=await response.json() as {art?:unknown;note?:string;painted?:number;reused?:number};
  const art=response.ok?parseWorldArt(data.art):null;
  if(art)return {art,painted:data.painted??0,reused:data.reused??0,...(data.note?{note:data.note}:{})};
 }catch(error){if(input.signal?.aborted)throw error;}
 return {art:selectWorldArt({brief:input.brief,story:plan,personality:input.personality,library:[]}).art,painted:0,reused:0,
  ...(input.paint?{note:'The painter couldn’t be reached, so the game’s own art is used.'}:{})};
}
/** A short line about where a world's art came from, for the review screen. */
export function worldArtSummary(art:WorldArt){
 const pieces=[art.scene,...Object.values(art.creatures)],painted=pieces.filter(p=>p.kind==='painted').length;
 return painted===0?'Art: the game’s own scenes and creatures.':painted===pieces.length?'Art: painted for worlds like this one.':`Art: ${painted} of ${pieces.length} pictures painted for worlds like this one; the rest are the game’s own.`;
}
