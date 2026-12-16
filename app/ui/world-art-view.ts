'use client';
import {useCallback,useSyncExternalStore} from 'react';
import type {Biome} from '../../game/types.ts';
import type {StoryBlueprint} from '../../game/creation.ts';
import {CURATED_SCENES,SCENE_FOR_REGION,creatureRequest,creatureShape,parseWorldArt,selectWorldArt,type CreatureShape,type CuratedScene,type WorldArt} from '../../game/world-art.ts';
import type {GameMasterPersonality} from '../../game/game-master.ts';
import {cutOut,portraitUrl} from './painted-portrait.ts';
import {gradeColours} from './art-grade.ts';
import {fitsShape,silhouette,type Silhouette} from './shape-check.ts';
import {splitSheet,type WorldSheet} from './world-sheet.ts';
import {WorldArtCache} from './world-art-cache.ts';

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
export interface PaintedCreature {art:string;body:Silhouette}
export interface PaintedScene {art:string}
type Ready=PaintedCreature|PaintedScene|WorldSheet;
type Kind='sheet'|'creature'|'scene';
const reported=new Set<string>();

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
 const body=silhouette(pixels.data,pixels.width,pixels.height);
 if(!body)throw new Error('background');
 gradeColours(pixels.data,{opaqueOnly:true});ctx.putImageData(pixels,0,0);
 const bw=box.maxX-box.minX+1,bh=box.maxY-box.minY+1,scale=Math.min((GROUND-TOP)/bh,(W-12)/bw);
 const out=document.createElement('canvas');out.width=W;out.height=H;
 out.getContext('2d')!.drawImage(canvas,box.minX,box.minY,bw,bh,(W-bw*scale)/2,GROUND-bh*scale,bw*scale,bh*scale);
 return {art:out.toDataURL('image/png'),body};
}
/** Only report a failed visual check. A network or canvas failure is local to this viewer. */
function report(id:string){
 if(reported.has(id))return;reported.add(id);
 if(reported.size>64)reported.delete(reported.values().next().value!);
 void fetch('/api/ai/world-art',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'reject',id})}).catch(()=>{});
}
const cache=new WorldArtCache<Ready>(async key=>{
 const [kind,id]=key.split(':');
 try{
  if(kind==='sheet'){
   const {canvas,ctx}=await load(id);
   return splitSheet(canvas,ctx);
  }
  return await (kind==='scene'?prepareScene(id):prepareCreature(id));
 }catch(error){
  if(!(error instanceof Error&&['background','cropped','sheet'].includes(error.message)))throw error;
  report(id);
  return 'invalid';
 }
},(key,value)=>{
 // Approximate the encoded PNG strings and the pixels the browser may retain.
 const pixels=key.startsWith('sheet:')?4*192*192:key.startsWith('scene:')?1280*720:CREATURE_FRAME.W*CREATURE_FRAME.H;
 const chars='art' in value?value.art.length:Object.values(value).reduce((n,s)=>n+s.length,0);
 return chars*2+pixels*4;
});

/** Approval and play share the cutout. Check each requested shape independently. */
async function checkCreature(id:string,shape:CreatureShape|undefined){
 const piece=await cache.get('creature:'+id);
 if(typeof piece==='string')return piece;
 if('body' in piece&&fitsShape(shape,piece.body))return 'ready';
 report(id);
 return 'invalid';
}

function usePainting<T extends Ready>(kind:Kind,id:string|undefined){
 const key=id?kind+':'+id:'';
 const subscribe=useCallback((notify:()=>void)=>key?cache.watch(key,notify):()=>{},[key]);
 const result=useSyncExternalStore(subscribe,()=>cache.peek(key),()=>undefined);
 return typeof result==='object'?result as T:undefined;
}
/** Layout reads the same frame as the mounted portrait and sprite. */
export function paintedCreature(id:string|undefined):PaintedCreature|undefined{
 const piece=cache.peek('creature:'+id);
 return typeof piece==='object'&&'body' in piece?piece:undefined;
}
export const usePaintedCreature=(id:string|undefined)=>usePainting<PaintedCreature>('creature',id);
export const useWorldSheet=(id:string|undefined)=>usePainting<WorldSheet>('sheet',id);

/** The curated scene for a world: its art's fallback or key, else its region. */
export function curatedSceneOf(story:Pick<StoryBlueprint,'art'>|undefined,biome:Biome):CuratedScene{
 const scene=story?.art?.scene;return scene?(scene.kind==='curated'?scene.key:scene.fallback):SCENE_FOR_REGION[biome];
}
export interface WorldSceneView {src:string;painted:boolean}
/** The scene to show for a world: a checked painting, or the curated preview (wide) or backdrop (day or dusk). */
export function useWorldScene(story:Pick<StoryBlueprint,'art'>|undefined,biome:Biome,use:'preview'|'backdrop',night=false):WorldSceneView{
 const scene=story?.art?.scene,painted=usePainting<PaintedScene>('scene',scene?.kind==='painted'?scene.id:undefined);
 // Check the board pieces during review so the summary reflects any fallback.
 useWorldSheet(use==='preview'?story?.art?.sheet:undefined);
 if(painted)return {src:painted.art,painted:true};
 const curated=CURATED_SCENES[curatedSceneOf(story,biome)];
 return {src:use==='preview'?curated.preview:night?curated.dusk:curated.day,painted:false};
}

/** Asks the server for a world's art (server/world-art.ts). Painting happens only if `paint` and the server agrees;
    if the request fails, the curated art is chosen here, so approving a world never waits on painting. */
export async function requestWorldArt(input:{brief:string;story:StoryBlueprint;personality:GameMasterPersonality;paint:boolean;freshScene?:boolean;signal?:AbortSignal}):Promise<{art:WorldArt;note?:string;painted:number;reused:number}>{
 const {art:_old,...plan}=input.story;void _old;
 // A stalled server never strands the player on "Choosing art…": past the limit, the game's own art is chosen here.
 const limit=AbortSignal.timeout(input.paint?WORLD_ART_PAINT_LIMIT:WORLD_ART_CHOOSE_LIMIT);
 const signal=input.signal?AbortSignal.any([input.signal,limit]):limit;
 try{
  const response=await fetch('/api/ai/world-art',{method:'POST',signal,headers:{'Content-Type':'application/json'},
   body:JSON.stringify({action:'prepare',brief:input.brief,story:plan,personality:input.personality,generate:input.paint,freshScene:input.paint&&!!input.freshScene,requestId:crypto.randomUUID()})});
  const data=await response.json() as {art?:unknown;note?:string;painted?:number;reused?:number};
  const art=response.ok?parseWorldArt(data.art):null;
  if(art){
   // Every painted creature must fit the body the player described; one that doesn't is never kept.
   let refused=0,unavailable=0;
   for(const [name,creature] of Object.entries(art.creatures)){
    if(creature.kind!=='painted')continue;
    const shape=creatureShape(`${name}. ${creatureRequest(input.brief,plan,name)}`);
    const check=await checkCreature(creature.id,shape);
    if(check==='ready')continue;
    art.creatures[name]={kind:'curated',key:creature.fallback};
    if(check==='unavailable')unavailable++;else refused++;
   }
   const note=unavailable?'Some painted creatures could not be loaded. Illustrated figures are standing in.':
    refused?`${refused===1?'A creature':`${refused} creatures`} didn’t come out in the shape you described, so the game’s own art stands in.`:data.note;
   return {art,painted:Math.max(0,(data.painted??0)-refused-unavailable),reused:data.reused??0,...(note?{note}:{})};
  }
 }catch(error){if(input.signal?.aborted)throw error;}
 return {art:selectWorldArt({brief:input.brief,story:plan,personality:input.personality,library:[]}).art,painted:0,reused:0,
  ...(input.paint?{note:'The painter couldn’t be reached, so the game’s own art is used.'}:{})};
}
/** A short line about where a world's art came from, for the review screen. */
export function worldArtSummary(art:WorldArt){
 const pieces=[art.scene,...Object.values(art.creatures)],painted=pieces.filter(p=>p.kind==='painted').length;
 if(art.sheet)return typeof cache.peek('sheet:'+art.sheet)==='string'?'The board painting could not be used. Illustrated pieces are standing in.':'Art: custom board pieces, with illustrated backups.';
 return painted===0?'Art: the game’s own scenes and creatures.':painted===pieces.length?'Art: painted for worlds like this one.':`Art: ${painted} of ${pieces.length} pictures painted for worlds like this one; the rest are the game’s own.`;
}
