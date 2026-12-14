'use client';
import {useSyncExternalStore} from 'react';
import type {Biome} from '../../game/types.ts';
import type {StoryBlueprint} from '../../game/creation.ts';
import {CURATED_SCENES,SCENE_FOR_REGION,creatureRequest,creatureShape,parseWorldArt,selectWorldArt,type CreatureShape,type CuratedScene,type WorldArt} from '../../game/world-art.ts';
import type {GameMasterPersonality} from '../../game/game-master.ts';
import {cutOut,portraitUrl} from './painted-portrait.ts';
import {gradeColours} from './art-grade.ts';
import {fitsShape,silhouette} from './shape-check.ts';
import {splitSheet,type WorldSheet} from './world-sheet.ts';

/* Showing world art (game/world-art.ts). Curated pieces are project files. Every painted piece gets the game's colour
   and light rule applied here before it is shown (app/ui/art-grade.ts): what is in the picture is the player's, how it
   is coloured and lit is the game's. A creature must also cut cleanly from a plain background, and when the player asked
   for a body shape, its silhouette must fit it (app/ui/shape-check.ts) — checked when the world is approved, so a world
   is never saved with a blob drawn as a figure on two legs. Anything that fails uses its curated fallback and is
   reported, so the library stops offering it to later worlds. */

/** A painted creature cut into a square frame, ground line near the bottom, like the curated creatures' footing. */
export const CREATURE_FRAME={W:320,H:320,GROUND:308,TOP:16};
/** How long approval waits for the server: choosing from the library is quick; painting (in parallel) takes longer.
    A painting that finishes after the client gives up is still filed in the library for later worlds. */
export const WORLD_ART_CHOOSE_LIMIT=30_000,WORLD_ART_PAINT_LIMIT=150_000;
export interface PaintedCreature {art:string}
export interface PaintedScene {art:string}
type Ready=PaintedCreature|PaintedScene|WorldSheet|'failed';
const done=new Map<string,Ready>(),running=new Set<string>(),reported=new Set<string>(),listeners=new Set<()=>void>();
let version=0;const notify=()=>{version++;for(const l of listeners)l();};

async function load(id:string){
 const image=new Image();image.crossOrigin='anonymous';image.src=portraitUrl(id);await image.decode();
 const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
 const ctx=canvas.getContext('2d',{willReadFrequently:true})!;ctx.drawImage(image,0,0);
 return {canvas,ctx};
}
async function prepareScene(id:string):Promise<PaintedScene>{
 const {canvas,ctx}=await load(id),pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
 gradeColours(pixels.data);ctx.putImageData(pixels,0,0);
 return {art:canvas.toDataURL('image/png')};
}
/** Cuts a creature from its plain background. Throws when it can't stand on the board (no clear background, or cropped). */
async function cutCreature(id:string){
 const {canvas,ctx}=await load(id),pixels=ctx.getImageData(0,0,canvas.width,canvas.height),box=cutOut(pixels.data,canvas.width,canvas.height);
 if(!box||((box.maxX-box.minX)>canvas.width*.9&&(box.maxY-box.minY)>canvas.height*.9))throw new Error('background');
 const edge=3;if(box.minX<edge||box.minY<edge||box.maxX>=canvas.width-edge||box.maxY>=canvas.height-edge)throw new Error('cropped');
 return {canvas,ctx,pixels,box};
}
async function prepareCreature(id:string):Promise<PaintedCreature>{
 const {W,H,GROUND,TOP}=CREATURE_FRAME,{canvas,ctx,pixels,box}=await cutCreature(id);
 gradeColours(pixels.data,{opaqueOnly:true});ctx.putImageData(pixels,0,0);
 const bw=box.maxX-box.minX+1,bh=box.maxY-box.minY+1,scale=Math.min((GROUND-TOP)/bh,(W-12)/bw);
 const out=document.createElement('canvas');out.width=W;out.height=H;
 out.getContext('2d')!.drawImage(canvas,box.minX,box.minY,bw,bh,(W-bw*scale)/2,GROUND-bh*scale,bw*scale,bh*scale);
 return {art:out.toDataURL('image/png')};
}
/** Whether a painted creature can be used for this world: it cuts out cleanly, and fits the body shape the player asked for. */
export async function creatureUsable(id:string,shape:CreatureShape|undefined){
 try{
  const {pixels}=await cutCreature(id),s=silhouette(pixels.data,pixels.width,pixels.height);
  return !!s&&fitsShape(shape,s);
 }catch{return false;}
}
/** Tells the server a painting failed this browser's checks, once; it leaves the library for later worlds. */
function report(id:string){
 if(reported.has(id))return;reported.add(id);
 void fetch('/api/ai/world-art',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'reject',id})}).catch(()=>{});
}
function prepared<T extends Exclude<Ready,'failed'>>(kind:'scene'|'creature'|'sheet',id:string|undefined):T|undefined{
 if(!id||typeof document==='undefined')return undefined;
 const key=`${kind}:${id}`,ready=done.get(key);
 if(ready)return ready==='failed'?undefined:ready as T;
 if(!running.has(key)){
  running.add(key);
  (kind==='sheet'?load(id).then(({canvas,ctx})=>splitSheet(canvas,ctx)):kind==='scene'?prepareScene(id):prepareCreature(id))
   .then(piece=>done.set(key,piece),error=>{done.set(key,'failed');if(error instanceof Error&&['background','cropped','sheet'].includes(error.message))report(id);})
   .finally(()=>{running.delete(key);notify();});
 }
 return undefined;
}
/** The checked figure for a painted creature, or undefined while it loads or if it failed (the curated art stands in). */
export const paintedCreature=(id:string|undefined)=>prepared<PaintedCreature>('creature',id);
export const worldArtFailed=(kind:'scene'|'creature'|'sheet',id:string)=>done.get(`${kind}:${id}`)==='failed';
export function useWorldSheet(id:string|undefined){
 useWorldArtTick();
 return prepared<WorldSheet>('sheet',id);
}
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
 // A stalled server never strands the player on "Choosing art…": past the limit, the game's own art is chosen here.
 const limit=AbortSignal.timeout(input.paint?WORLD_ART_PAINT_LIMIT:WORLD_ART_CHOOSE_LIMIT);
 const signal=input.signal?AbortSignal.any([input.signal,limit]):limit;
 try{
  const response=await fetch('/api/ai/world-art',{method:'POST',signal,headers:{'Content-Type':'application/json'},
   body:JSON.stringify({action:'prepare',brief:input.brief,story:plan,personality:input.personality,generate:input.paint,requestId:crypto.randomUUID()})});
  const data=await response.json() as {art?:unknown;note?:string;painted?:number;reused?:number};
  const art=response.ok?parseWorldArt(data.art):null;
  if(art){
   // Every painted creature must fit the body the player described; one that doesn't is never kept.
   let refused=0;
   for(const [name,creature] of Object.entries(art.creatures)){
    if(creature.kind!=='painted')continue;
    const shape=creatureShape(`${name}. ${creatureRequest(input.brief,plan,name)}`);
    if(!await creatureUsable(creature.id,shape)){art.creatures[name]={kind:'curated',key:creature.fallback};report(creature.id);refused++;}
   }
   const note=refused?`${refused===1?'A creature':`${refused} creatures`} didn’t come out in the shape you described, so the game’s own art stands in.`:data.note;
   return {art,painted:Math.max(0,(data.painted??0)-refused),reused:data.reused??0,...(note?{note}:{})};
  }
 }catch(error){if(input.signal?.aborted)throw error;}
 return {art:selectWorldArt({brief:input.brief,story:plan,personality:input.personality,library:[]}).art,painted:0,reused:0,
  ...(input.paint?{note:'The painter couldn’t be reached, so the game’s own art is used.'}:{})};
}
/** A short line about where a world's art came from, for the review screen. */
export function worldArtSummary(art:WorldArt){
 const pieces=[art.scene,...Object.values(art.creatures)],painted=pieces.filter(p=>p.kind==='painted').length;
 if(art.sheet)return worldArtFailed('sheet',art.sheet)?'The board painting could not be used. Illustrated pieces are standing in.':'Art: custom board pieces, with illustrated backups.';
 return painted===0?'Art: the game’s own scenes and creatures.':painted===pieces.length?'Art: painted for worlds like this one.':`Art: ${painted} of ${pieces.length} pictures painted for worlds like this one; the rest are the game’s own.`;
}
