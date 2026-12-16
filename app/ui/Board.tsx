'use client';
import {memo,type ReactNode,type Ref,useCallback,useEffect,useEffectEvent,useId,useImperativeHandle,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {CLASS_INFO,type Actor,type GameState} from '../../game/types';
import {TECHNIQUE} from '../../game/tactics';
import {distance} from '../../game/board-map';
import {boardObjects,boardOffer,rankedHits,type BoardDestination,type DiscoveryPage} from './board-actions';
import Modal from './Modal';
import {localActors} from '../../game/travel';
import {canUsePassage,getReachable,getValidTargets,techniqueTargets} from '../../game/engine';
import {guidancePosition} from '../../game/guidance';
import {movePreview} from './move-preview';
import {Icon} from './Art';
import {WorldScenery} from './WorldScenery';
import {themeForStory} from '../../game/world-theme';
import {useWorldInk} from './WorldInk';
import {SlidersHorizontal} from 'lucide-react';
import {StatusMark} from './HeroPose';
import {heroGestures,type Gesture} from './hero-poses';
import {actorHint,actorEffects} from './actor-hints';
import BoardThought from './BoardThought';
import PassageArt from './PassageArt';
import {boardKey,boardName,currentRoom,passagesFor,type Passage} from '../../game/structure-board';
import {useTheme} from './Theme';
import {ART_PALETTE as P} from './artPalette';
import {findBoardPath,isBoardDiscontinuity,planActorMotions,boardPathKeyframes,sampleBoardPath,initialBoardFrame,followBoardTarget,anchoredBoardPan,type BoardPoint} from './board-motion';
import {createBoardProjection,figureLayout,type BoardProjection} from './board-projection';
import {collectBoardFeedback,visibleFeedback,type BoardFeedback} from './board-feedback';
import {DepthTerrain,DepthProp,DepthChest,DepthGateway} from './DepthArt';
import {isGroundMark} from '../../game/set-pieces';
import {ActorPortrait,ActorSprite,spriteTop} from './ActorArt';
import {keeperYields} from './actor-art';
import {KeeperMarks} from './KeeperMarks';
import {IntentMarks,markedBy} from './IntentMarks';
import {GoalMarks} from './GoalMarks';
import {WaystoneMark} from './Waystone';
import {LandmarkMark} from './LandmarkMark';
import {FieldMarks} from './FieldMarks';
import {TacticalChest,TacticalGateway,TacticalTerrain,TacticalToken} from './TacticalArt';
import {nightLighting,nightRim} from './night-light';
import {healthLevel} from './readability';
import {sameBoardTerrain,rovingBoardTile,nextBoardTile,resizedBoardPan,revealedBoardPan,type BoardDirection} from './board-interaction';
import './board-motion.css';
import './board-view.css';
import './night.css';
export type Tool='move'|'attack'|'ability'|'technique';
export type BoardControls={
 inspect:(destination:BoardDestination)=>void;
 previewMove:(tile:BoardPoint,position:string)=>void;
 fit:()=>void;focusActor:()=>void;zoomIn:()=>void;zoomOut:()=>void;toggleGrid:()=>void;
 pan:(dx:number,dy:number)=>void;isMoving:()=>boolean;isInteracting:()=>boolean;
};
type BoardProps={
 game:GameState;actor?:Actor;tool:Tool;selectedId:string;myTurn:boolean;
 onTile:(x:number,y:number)=>void;onActor:(a:Actor)=>void;
 onPassage?:(id:number)=>void;onQuest?:(type:'interact'|'advance')=>void;
 onMoveTo?:(x:number,y:number)=>void;onDiscover?:(page:DiscoveryPage)=>void;
 controlsRef?:Ref<BoardControls>;focusId?:string;caption?:string;
 onMotionChange?:(moving:boolean)=>void;animateMovement?:boolean;motionResetKey?:string|number;
 autoFrame?:boolean;holdFeedback?:boolean;turnSpeed?:'watch'|'fast'|'skip';children?:ReactNode;
};
const BoardTerrain=memo(function BoardTerrain({game,grid,projection}:{game:GameState;grid:boolean;projection:BoardProjection}){
 return projection.mode==='2.5d'?<DepthTerrain game={game} grid={grid} projection={projection}/>:<TacticalTerrain game={game} grid={grid}/>;
},(before,after)=>before.grid===after.grid&&before.projection===after.projection&&sameBoardTerrain(before.game,after.game));
function useActorMotion(game:GameState,projection:BoardProjection,focusId:string|undefined,enabled:boolean,resetKey:string|number|undefined,reducedMotion:boolean,onChange?:((moving:boolean)=>void)){
 const nodes=useRef(new Map<string,SVGGElement>()),animations=useRef(new Map<string,{animation:Animation;x:number;y:number;path:BoardPoint[];duration:number}>()),previous=useRef<GameState|null>(null),lastReset=useRef(resetKey),lastProjection=useRef(projection);
 const[depthPositions,setDepthPositions]=useState<Record<string,BoardPoint>>({}),depthFrame=useRef(0),projectionMode=useRef(projection.mode);
 const[moving,setMoving]=useState(false),movingRef=useRef(false),focus=useRef(focusId),callback=useRef(onChange);
 // The animation callbacks read these; they are brought up to date before the layout effects below run.
 useLayoutEffect(()=>{projectionMode.current=projection.mode;focus.current=focusId;callback.current=onChange});
 function updateDepth(){
  depthFrame.current=0;if(projectionMode.current!=='2.5d'||!animations.current.size){setDepthPositions(previous=>Object.keys(previous).length?{}:previous);return}
  const next:Record<string,BoardPoint>={};
  for(const[id,entry]of animations.current){const elapsed=typeof entry.animation.currentTime==='number'?entry.animation.currentTime:0,steps=Math.max(1,entry.path.length-1),progress=Math.min(1,Math.max(0,elapsed/entry.duration));next[id]=sampleBoardPath(entry.path,Math.floor(progress*steps*2)/(steps*2))}
  setDepthPositions(previous=>Object.keys(previous).length===Object.keys(next).length&&Object.keys(next).every(id=>previous[id]?.x===next[id].x&&previous[id]?.y===next[id].y)?previous:next);
  depthFrame.current=requestAnimationFrame(updateDepth);
 }
 const report=useEffectEvent(()=>{
  const next=!!focus.current&&animations.current.has(focus.current);if(next!==movingRef.current){movingRef.current=next;setMoving(next);callback.current?.(next)}
  if(projectionMode.current==='2.5d'&&animations.current.size){if(!depthFrame.current)depthFrame.current=requestAnimationFrame(updateDepth)}
  else{if(depthFrame.current)cancelAnimationFrame(depthFrame.current);depthFrame.current=0;setDepthPositions(previous=>Object.keys(previous).length?{}:previous)}
 });
 function cancel(id:string){const entry=animations.current.get(id);if(!entry)return;entry.animation.onfinish=null;entry.animation.oncancel=null;entry.animation.cancel();animations.current.delete(id)}
 useLayoutEffect(()=>{
  const before=previous.current;previous.current=game;const resetChanged=lastReset.current!==resetKey||lastProjection.current!==projection;lastReset.current=resetKey;lastProjection.current=projection;
  if(!before||!enabled||reducedMotion||resetChanged||isBoardDiscontinuity(before,game)){for(const id of animations.current.keys())cancel(id);report();return;}
  const interrupted=new Set<string>();
  for(const[id,entry]of animations.current){const target=game.actors.find(a=>a.id===id);if(!target||target.x!==entry.x||target.y!==entry.y){cancel(id);interrupted.add(id)}}
  for(const plan of planActorMotions(before,game,{interruptedIds:interrupted})){
   const node=nodes.current.get(plan.id);if(!node||typeof node.animate!=='function')continue;
   const endpoint=plan.path.at(-1)!,animation=node.animate(boardPathKeyframes(plan.path,projection),{duration:plan.duration,easing:'linear'});
   animations.current.set(plan.id,{animation,x:endpoint.x,y:endpoint.y,path:plan.path,duration:plan.duration});
   const finished=()=>{if(animations.current.get(plan.id)?.animation!==animation)return;animations.current.delete(plan.id);report()};animation.onfinish=finished;animation.oncancel=finished;
  }
  report();
 },[game,projection,enabled,reducedMotion,resetKey]);
 useLayoutEffect(()=>{report()},[focusId]);
 useEffect(()=>()=>{if(depthFrame.current)cancelAnimationFrame(depthFrame.current);for(const id of animations.current.keys())cancel(id);if(movingRef.current){movingRef.current=false;callback.current?.(false)}},[]);
 return {nodes,moving,depthPositions,isMoving:()=>movingRef.current};
}
type ShownFeedback=BoardFeedback&{delay:number};
/** Floating combat results. They read snapshots only and never influence the rules or a replay. */
function useBoardFeedback(game:GameState,enabled:boolean,resetKey:string|number|undefined,hold:boolean,speed:'fast'|'watch'|'skip'){
 const previous=useRef<GameState|null>(null),lastReset=useRef(resetKey),waiting=useRef<BoardFeedback[]>([]),timers=useRef(new Set<ReturnType<typeof setTimeout>>());
 const pendingGestures=useRef<Gesture[]>([]);
 const[gestures,setGestures]=useState<Gesture[]>([]);
 const[shown,setShown]=useState<ShownFeedback[]>([]);
 useEffect(()=>{
  const before=previous.current;previous.current=game;const reset=lastReset.current!==resetKey;lastReset.current=resetKey;
  if(!enabled||reset||(before&&before!==game&&isBoardDiscontinuity(before,game))){waiting.current=[];pendingGestures.current=[];setGestures(current=>current.length?[]:current);for(const timer of timers.current)clearTimeout(timer);timers.current.clear();setShown(current=>current.length?[]:current);return}
  if(before&&before!==game)waiting.current.push(...collectBoardFeedback(before,game));
  if(speed==='skip')pendingGestures.current=[];
  else if(before&&before!==game)pendingGestures.current.push(...heroGestures(before,game));
  if(!hold&&pendingGestures.current.length){
   const batch=pendingGestures.current;pendingGestures.current=[];
   setGestures(batch);
   const timer=setTimeout(()=>{timers.current.delete(timer);setGestures(current=>current===batch?[]:current)},speed==='fast'?340:570);
   timers.current.add(timer);
  }
  // A roll dialog covers the board, so its results appear once the player can see them.
  if(hold||!waiting.current.length)return;
  const ready=visibleFeedback(waiting.current);waiting.current=[];
  const step=Math.min(160,Math.round(900/ready.length)),fresh=ready.map((item,index)=>({...item,delay:index*step}));
  setShown(current=>visibleFeedback([...current,...fresh]));
  const timer=setTimeout(()=>{timers.current.delete(timer);setShown(current=>current.filter(item=>!fresh.includes(item)))},1300+fresh.length*step);timers.current.add(timer);
 },[game,enabled,resetKey,hold,speed]);
 useEffect(()=>{const pending=timers.current;return()=>{for(const timer of pending)clearTimeout(timer)}},[]);
 return {feedback:shown,gestures};
}
export default function Board({
 game:board,actor,tool,onTile,onActor,onPassage,onQuest,onMoveTo,onDiscover,selectedId,myTurn,
 controlsRef,focusId,caption,onMotionChange,animateMovement=true,motionResetKey,autoFrame=false,
 holdFeedback=false,turnSpeed='watch',children
}:BoardProps){
 const game=useMemo(()=>({...board,actors:localActors(board)}),[board]);
 const {reducedMotion,viewMode,setViewMode}=useTheme();
 const projection=useMemo(()=>createBoardProjection(viewMode,game.width,game.height),[viewMode,game.width,game.height]);
 const motion=useActorMotion(game,projection,focusId??actor?.id,animateMovement,motionResetKey,reducedMotion,onMotionChange);
 const speed=reducedMotion||!animateMovement?'skip':turnSpeed;
 const {feedback,gestures}=useBoardFeedback(game,animateMovement,motionResetKey,holdFeedback,speed);
 const struck=useMemo(()=>{const map=new Map<string,{kind:'hit'|'healed';delay:number}>();for(const item of feedback)if(item.kind!=='miss'&&item.kind!=='effect'&&!map.has(item.actorId))map.set(item.actorId,{kind:item.kind==='heal'?'healed':'hit',delay:item.delay});return map},[feedback]);
 const[previewTile,setPreviewTile]=useState<BoardPoint|null>(null),[smoothCamera,setSmoothCamera]=useState(false),[cameraDuration,setCameraDuration]=useState(200);
 const[focusedTile,setFocusedTile]=useState<BoardPoint|null>(null),keyboardHelpId=useId();
 // Avoid a :has(:focus-visible) check across thousands of SVG descendants on each arrow key.
 const[showKeyHelp,setShowKeyHelp]=useState(false);
 const [cameraOpen,setCameraOpen]=useState(false);
 const [zoom,setZoom]=useState(1),[pan,setPan]=useState({x:0,y:0}),[grid,setGrid]=useState(true),[dragging,setDragging]=useState(false);
 const svg=useRef<SVGSVGElement>(null),cameraTouched=useRef(false),cameraGame=useRef(game),frameTarget=useRef<BoardPoint>({x:0,y:0}); const drag=useRef<{x:number;y:number;px:number;py:number;move:boolean}|null>(null);const pointers=useRef(new Map<number,{x:number;y:number}>()),pinch=useRef<{distance:number;zoom:number;midX:number;midY:number;px:number;py:number}|null>(null),suppressClick=useRef(0);
 const camera=useRef({zoom,pan});
 const reachable=useMemo(()=>actor&&myTurn&&!motion.moving&&tool==='move'?getReachable(game,actor):[],[game,actor,myTurn,tool,motion.moving]);
 const reachableKeys=useMemo(()=>new Set(reachable.map(t=>`${t.x},${t.y}`)),[reachable]);
 // Keep a focused tile mounted until the roving focus effect can transfer it after movement.
 const hitTiles=focusedTile&&!reachableKeys.has(`${focusedTile.x},${focusedTile.y}`)?[...reachable,focusedTile]:reachable;
 const keyboardTile=useMemo(()=>rovingBoardTile(reachable,focusedTile,actor),[reachable,focusedTile,actor]);
 const targets=useMemo(()=>new Set(actor&&myTurn&&tool!=='move'?(tool==='technique'?techniqueTargets(game,actor):getValidTargets(game,actor,tool==='ability')).map(a=>a.id):[]),[game,actor,myTurn,tool]);
 const marked=useMemo(()=>markedBy(game),[game]);
 // Move highlights enemies in reach. Selecting one opens the attack card.
 const quickTargets=useMemo(()=>new Set(actor&&myTurn&&!motion.moving&&tool==='move'?getValidTargets(game,actor).filter(a=>a.enemy).map(a=>a.id):[]),[game,actor,myTurn,tool,motion.moving]);
 const canInspect=!!onQuest,canDiscover=!!onDiscover;
 const objects=useMemo(()=>{
  const hero=canDiscover?game.actors.find(a=>a.id===focusId):undefined;
  return canInspect?boardObjects(game,hero):[];
 },[game,canInspect,canDiscover,focusId]);
 const [picks,setPicks]=useState<string[]>([]);
 const chosen=picks.length===1?objects.find(o=>o.key===picks[0]):undefined;
 const offer=useMemo(()=>chosen?boardOffer(game,myTurn?actor:undefined,chosen):undefined,[game,myTurn,actor,chosen]);
 // A locked prop can still occupy a legal movement square.
 const floor=chosen&&!offer?.action&&reachableKeys.has(`${chosen.at.x},${chosen.at.y}`)?chosen.at:null;
 const step=offer?.action?.type==='move'?offer.action.step:floor;
 const route=useMemo(()=>{
  if(!actor||dragging)return null;
  if(step)return findBoardPath(game,actor,step);
  return previewTile&&reachableKeys.has(`${previewTile.x},${previewTile.y}`)?findBoardPath(game,actor,previewTile):null;
 },[step,previewTile,actor,dragging,reachableKeys,game]);
 const preview=useMemo(()=>route&&actor?movePreview(game,actor,route,selectedId):null,[route,game,actor,selectedId]);
 // Drop any pending choice when the turn, board, selected tool or position changes.
 const previewKey=`${guidancePosition(game)}|${tool}|${motion.moving}|${myTurn}|${viewMode}`,[previewFor,setPreviewFor]=useState(previewKey);
 if(previewFor!==previewKey){setPreviewFor(previewKey);setPreviewTile(null);setPicks([]);}
 const boardMoving=useEffectEvent(()=>motion.isMoving());
 useEffect(()=>{
  const current=document.activeElement;
  if(boardMoving()||!current?.hasAttribute('data-board-tile')||!svg.current?.contains(current))return;
  if(keyboardTile){const next=svg.current.querySelector<SVGRectElement>(`[data-board-tile="${keyboardTile.x},${keyboardTile.y}"]`);if(next!==current)next?.focus({preventScroll:true})}
  else svg.current.focus({preventScroll:true});
 },[keyboardTile,motion.moving]);
 const w=projection.width,h=projection.height;
 // What the camera frames and where it is, for the observers and effects below (kept current before they run).
 const frameOn=game.actors.find(a=>a.id===focusId)||actor||{x:(game.width-1)/2,y:(game.height-1)/2};
 useLayoutEffect(()=>{frameTarget.current=frameOn;camera.current={zoom,pan}});
 // A new scene, seed, size or view resets the camera's smoothing, the preview and any drag (adjusted during render).
 const location=boardKey(game),inside=!!currentRoom(game);
 const cameraKey=`${autoFrame}|${location}|${game.options.seed}|${w}|${h}`,[cameraFor,setCameraFor]=useState({key:cameraKey,projection});
 if(cameraFor.key!==cameraKey||cameraFor.projection!==projection){setCameraFor({key:cameraKey,projection});setSmoothCamera(false);setPreviewTile(null);setFocusedTile(null);setShowKeyHelp(false);setDragging(false);}
 useLayoutEffect(()=>{
  cameraTouched.current=false;
  for(const id of pointers.current.keys())if(svg.current?.hasPointerCapture(id))svg.current.releasePointerCapture(id);pointers.current.clear();drag.current=null;pinch.current=null;
  const el=svg.current;
  function frame(){
   const bounds=el?.getBoundingClientRect();
   if(cameraTouched.current){
    if(!bounds||pointers.current.size)return;
    const next=resizedBoardPan(bounds,projection,camera.current.zoom,camera.current.pan);
    setSmoothCamera(false);setPan(previous=>previous.x===next.x&&previous.y===next.y?previous:next);return;
   }
   const next=autoFrame&&bounds?initialBoardFrame(bounds,projection,frameTarget.current,projection.tileCenter):{zoom:1,pan:{x:0,y:0}};
   setSmoothCamera(false);setZoom(next.zoom);setPan(previous=>previous.x===next.pan.x&&previous.y===next.pan.y?previous:next.pan);
  }
  frame();
  if(!el||typeof ResizeObserver==='undefined')return;
  const observer=new ResizeObserver(frame);observer.observe(el);return()=>observer.disconnect();
 },[autoFrame,location,game.options.seed,projection,w,h]);
 useLayoutEffect(()=>{
  const before=cameraGame.current;cameraGame.current=game;
  if(!autoFrame||cameraTouched.current||pointers.current.size||before===game)return;
  const target=game.actors.find(a=>a.id===(focusId??actor?.id)),bounds=svg.current?.getBoundingClientRect();
  if(!target||!bounds)return;
  const movement=planActorMotions(before,game).find(plan=>plan.id===target.id);
  if(!movement)return;
  const next=followBoardTarget(bounds,projection,camera.current,target,projection.tileCenter);
  if(next){setCameraDuration(movement.duration);setSmoothCamera(!reducedMotion);setPan(next)}
 },[game,autoFrame,focusId,actor?.id,reducedMotion,projection]);
 function reset(){cameraTouched.current=true;setCameraDuration(200);setSmoothCamera(!reducedMotion);setZoom(1);setPan({x:0,y:0})}
 function clampZoom(z:number){return Math.max(.7,Math.min(2.5,z))}
 function clampPan(next:BoardPoint,z=zoom){
  const bounds=svg.current?.getBoundingClientRect(),scale=bounds&&bounds.width>0&&bounds.height>0?Math.min(bounds.width/w,bounds.height/h):1;
  const limitX=Math.max(w/2,(w*z-(bounds?.width||w)/scale)/2),limitY=Math.max(h/2,(h*z-(bounds?.height||h)/scale)/2);
  return {x:Math.max(-limitX,Math.min(limitX,next.x)),y:Math.max(-limitY,Math.min(limitY,next.y))};
 }
 function movePan(dx:number,dy:number){cameraTouched.current=true;setCameraDuration(200);setSmoothCamera(!reducedMotion);setPan(p=>clampPan({x:p.x+dx,y:p.y+dy}))}
 function focusActor(){cameraTouched.current=true;setCameraDuration(200);setSmoothCamera(!reducedMotion);const target=game.actors.find(a=>a.id===focusId)||actor;if(!target)return;const next=Math.max(zoom,1.5),point=projection.tileCenter(target.x,target.y);setZoom(next);setPan(clampPan({x:(w/2-point.x)*next,y:(h/2-point.y)*next},next))}
 function zoomBy(delta:number){cameraTouched.current=true;setCameraDuration(200);setSmoothCamera(!reducedMotion);setZoom(z=>clampZoom(z+delta))}
 function reveal(tile:BoardPoint,keyboard:boolean){
  const bounds=svg.current?.getBoundingClientRect();if(!keyboard||!bounds)return;
  const next=revealedBoardPan(bounds,projection,camera.current,tile,projection.tileCenter);
  if(next){cameraTouched.current=true;setCameraDuration(200);setSmoothCamera(!reducedMotion);setPan(next)}
 }
 function previewFocus(tile:BoardPoint,keyboard:boolean){
  setFocusedTile(tile);setPreviewTile(tile);
  reveal(tile,keyboard);
 }
 function choose(id:string){
  if(motion.isMoving())return;
  setPreviewTile(null);
  const object=objects.find(o=>o.key===id);
  if(!object){
   const target=game.actors.find(a=>a.id===id&&!a.defeated);
   setPicks([]);
   if(target)onActor(target);
  }else if(object.discover){
   setPicks([]);onDiscover?.(object.discover);
  }else{
   const action=boardOffer(game,myTurn?actor:undefined,object).action;
   setPicks([id]);reveal(action?.type==='move'?action.step:object.at,true);
  }
 }
 function previewMove(tile:BoardPoint,position:string){
  const key=`${tile.x},${tile.y}`;
  if(guidancePosition(game)!==position||!reachableKeys.has(key)||motion.isMoving())return;
  const el=svg.current?.querySelector<SVGRectElement>(`[data-board-tile="${key}"]`);
  if(!el)return;
  el.focus({preventScroll:true});
  previewFocus(tile,true);
 }
 function inspect(destination:BoardDestination){
  if(motion.isMoving()||pointers.current.size)return;
  const matches=objects.filter(item=>item.destination===destination);
  if(actor)matches.sort((a,b)=>Math.max(1,distance(actor,a.at))-Math.max(1,distance(actor,b.at)));
  if(matches.length)choose(matches[0].key);
 }
 useImperativeHandle(controlsRef,()=>({inspect,previewMove,fit:reset,focusActor,zoomIn:()=>zoomBy(.15),zoomOut:()=>zoomBy(-.15),toggleGrid:()=>setGrid(g=>!g),pan:movePan,isMoving:motion.isMoving,isInteracting:()=>pointers.current.size>0||!!drag.current||!!pinch.current}));
 useEffect(()=>{const el=svg.current;if(!el)return;const wheel=(e:WheelEvent)=>{e.preventDefault();cameraTouched.current=true;setCameraDuration(200);setSmoothCamera(!reducedMotion);setZoom(z=>clampZoom(z-e.deltaY*.001))};el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel)},[reducedMotion]);
 const releasePointer=useCallback((id:number)=>{pointers.current.delete(id);if(drag.current?.move||pinch.current)suppressClick.current=Date.now()+250;pinch.current=null;const remaining=[...pointers.current.values()][0];drag.current=remaining?{x:remaining.x,y:remaining.y,px:camera.current.pan.x,py:camera.current.pan.y,move:true}:null;setDragging(!!remaining);if(svg.current?.hasPointerCapture(id))svg.current.releasePointerCapture(id)},[]);
 useEffect(()=>{
  // A click can leave the SVG before it becomes a captured drag. Always release its input lock.
  const release=(event:PointerEvent)=>{if(pointers.current.has(event.pointerId))releasePointer(event.pointerId)};
  const cancel=()=>{for(const id of pointers.current.keys())if(svg.current?.hasPointerCapture(id))svg.current.releasePointerCapture(id);pointers.current.clear();drag.current=null;pinch.current=null;setDragging(false)};
  window.addEventListener('pointerup',release);window.addEventListener('pointercancel',release);window.addEventListener('blur',cancel);
  return()=>{window.removeEventListener('pointerup',release);window.removeEventListener('pointercancel',release);window.removeEventListener('blur',cancel)};
 },[releasePointer]);
 const story=game.options.creation?.story,color=story?.worldColor,ink=useWorldInk(color);
 const theme=useMemo(()=>themeForStory(story),[story]);
 function selectHit(event:React.MouseEvent<SVGGElement>,id:string){
  event.stopPropagation();
  if(motion.isMoving())return;
  if(!event.detail||!canInspect){choose(id);return}
  // SVG hit testing accounts for zoom, pan, sprite offsets and the tactical projection.
  // Never consume a power when a different figure or object also occupies the tap.
  const hits=[id];
  for(const node of document.elementsFromPoint(event.clientX,event.clientY)){
   if(node===svg.current)break;
   const key=node.closest('[data-board-hit]')?.getAttribute('data-board-hit');
   if(key&&svg.current?.contains(node))hits.push(key);
  }
  const choices=rankedHits(hits,targets,quickTargets);
  if(choices.length===1)choose(id);
  else{setPreviewTile(null);setPicks(choices)}
 }
 function confirmObject(){
  if(!chosen||!myTurn||!actor||motion.isMoving()||pointers.current.size)return;
  const action=boardOffer(game,actor,chosen).action;
  setPicks([]);
  if(!action&&floor&&route){onTile(floor.x,floor.y);return}
  if(!action||action.type!==offer?.action?.type)return;
  if(action.type==='move'){
   if(step&&route&&distance(action.step,step)===0)(onMoveTo??onTile)(step.x,step.y);
  }else if(action.type==='passage'){
   if(typeof chosen.destination==='number')onPassage?.(chosen.destination);
  }else onQuest?.(action.type);
 }
 function renderChoice(id:string){
  const item=objects.find(o=>o.key===id);
  const target=game.actors.find(a=>a.id===id&&!a.defeated);
  if(!target&&!item)return null;
  const valid=targets.has(id);
  const label=valid&&actor?(tool==='ability'?CLASS_INFO[actor.heroClass].ability:tool==='technique'?TECHNIQUE[actor.heroClass].name:'Attack'):
   item?'Inspect':target?.enemy?'Select foe':'Inspect hero';
  return <button key={id} type="button" className="board-pick" data-target={valid||quickTargets.has(id)} onClick={()=>choose(id)}>
   {target?<ActorPortrait actor={target} biome={game.options.biome}/>:<Icon name="eye"/>}
   <span>{item?.label??target?.name}{target?<small>{target.hp} / {target.maxHp} HP</small>:null}</span><b>{label}</b>
  </button>;
 }
 function renderActor(a:Actor){
  const effects=actorEffects(game,a);
  const height=viewMode==='2.5d'?-spriteTop(a,game.options.biome):20;
  const layout=viewMode==='2.5d'?figureLayout(a,game.actors,height):{scale:1,shift:0};
  const rim=nightRim(lights,a.x,a.y),point=projection.tileCenter(a.x,a.y),targeted=targets.has(a.id),attackable=quickTargets.has(a.id),dimmed=targets.size>0&&!targeted&&!a.defeated&&a.id!==actor?.id,hit=struck.get(a.id),depth=viewMode==='2.5d',top=-height*layout.scale;return <g key={a.id} data-board-hit={a.defeated?undefined:a.id} data-x={a.x} data-y={a.y} ref={node=>{if(node)motion.nodes.current.set(a.id,node);else motion.nodes.current.delete(a.id)}} className={`board-actor ${a.hp<=0?'downed':''} ${a.defeated?keeperYields(a.keeper)?'defeated yielded':'defeated':''} ${targeted?'targeted':''} ${attackable?'attackable':''} ${dimmed?'out-of-range':''} ${rim?`night-${rim.tone}`:''}`} style={{transform:`translate(${point.x}px, ${point.y}px)`,...(rim?{'--night-side':rim.side}:{})}} pointerEvents={a.defeated?'none':undefined} data-actor-hint="" data-tooltip={a.defeated?undefined:actorHint(game,a,effects,targeted?'Valid target':attackable?'Select to attack':undefined)} role={a.defeated?undefined:'button'} aria-label={`${a.name}, ${a.hp} of ${a.maxHp} health${a.enemy?', enemy':''}${marked.get(a.id)?`, marked by ${marked.get(a.id)} ${marked.get(a.id)===1?'foe':'foes'}`:''}${attackable?', select to attack':targeted?', valid target':''}`} tabIndex={a.defeated?undefined:0} onFocus={e=>reveal(a,e.currentTarget.matches(':focus-visible'))} onClick={e=>{if(Date.now()>suppressClick.current)selectHit(e,a.id)}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();choose(a.id)}}}>
 {!a.defeated?<ellipse className="actor-floor-marker" cx={layout.shift/3} cy={depth?5:0} rx={depth?22:24} ry={depth?11:24} fill={targets.has(a.id)?P.target:a.id===game.activeActorId?P.active:a.color} stroke={a.id===selectedId?P.marker:a.enemy?P.enemyHealth:P.health} strokeWidth={a.id===selectedId?2.6:1.2} fillOpacity=".65"/>:null}
 {preview?.targets.some(t=>t.id===a.id)?<ellipse className="actor-target-ring" cy={depth?5:0} rx={depth?27:28} ry={depth?15:28} stroke={P.route} strokeWidth={3} strokeDasharray="7 3"/>:
 !preview&&!a.defeated&&(targeted||attackable)?<ellipse className={`actor-target-ring ${targeted?'pulse':''}`} cy={depth?5:0} rx={depth?27:28} ry={depth?15:28} stroke={P.target} strokeWidth={targeted?3:2} strokeDasharray={targeted?undefined:'4 4'}/>:null}
 {!a.defeated&&a.id===game.activeActorId?<path d={`M${layout.shift-4} ${top-8}h8l-4 5Z`} fill={P.marker}/>:null}
 <g className={hit?`actor-body ${hit.kind}`:'actor-body'} style={hit?{animationDelay:`${hit.delay}ms`}:undefined}>{depth?<g filter={a.enemy?ink.filter:undefined} transform={`translate(${layout.shift} 0) scale(${layout.scale})`} opacity={a.defeated&&!keeperYields(a.keeper)?.3:undefined}><ActorSprite actor={a} biome={game.options.biome} pose={{walking:speed!=='skip'&&!!motion.depthPositions[a.id],gesture:speed==='skip'?undefined:gestures.findLast(g=>g.actorId===a.id),speed,active:a.id===game.activeActorId}}/></g>:<g transform={a.defeated?'scale(.8)':undefined}><TacticalToken ink={ink.filter} actor={a} biome={game.options.biome} ring={a.enemy?P.enemyHealth:a.color}/></g>}</g>
 <g className="actor-status" pointerEvents="none" transform={`translate(${layout.shift} 0)`}>
 {!a.defeated?<><rect x="-16" y={depth?11:25} width="32" height="4" rx="2" fill={P.healthTrack} opacity=".2"/><rect x="-16" y={depth?11:25} width={32*Math.max(0,a.hp/a.maxHp)} height="4" rx="2" fill={a.enemy?P.enemyHealth:{ok:P.health,low:'var(--warning)',critical:'var(--danger)',down:'var(--danger)'}[healthLevel(a.hp,a.maxHp)]}/></>:null}
 <StatusMark actor={a} top={top} protectedBy={effects.some(effect=>effect.label==='Protected')}/>
 {!a.defeated&&a.hp>0&&marked.get(a.id)?<g className="actor-marked" transform={`translate(-20 ${top+14})`}><circle r="7" fill="#3a1f1a" stroke="#f3946a" strokeWidth="2"/><path d="M-4 0h8M0 -4v8" stroke="#f3946a" strokeWidth="1.8" strokeLinecap="round"/>{marked.get(a.id)!>1?<text x="9" y="-5" fontSize="10" fontWeight="700" fill="#f3946a" stroke="#1d1411" strokeWidth="2.5" paintOrder="stroke">×{marked.get(a.id)}</text>:null}</g>:null}
 </g></g>;
 }
 const observer=onPassage&&!inside&&!dragging?game.actors.find(a=>a.id===focusId&&!a.enemy):undefined;
 const passages=useMemo(()=>passagesFor(game),[game]);
 function renderPassage(passage:Passage){
  const {x,y}=projection.tileCenter(passage.at.x,passage.at.y);
  const available=!!onPassage&&myTurn&&canUsePassage(game,actor,passage);
  return <g key={passage.id} transform={`translate(${x} ${y})`} role="img" aria-label={passage.label} pointerEvents="none">
   <PassageArt kind={passage.kind} depth={viewMode==='2.5d'} available={available}/>
  </g>;
 }
 function renderObject(object:typeof objects[number]){
  const {key,at,label,destination}=object;
  const {x,y}=projection.tileCenter(at.x,at.y);
  const depth=viewMode==='2.5d',top=depth?object.top:22;
  return <g key={key} className={typeof destination==='number'?'board-object board-passage':'board-object'}
   data-board-hit={key} data-passage={typeof destination==='number'?destination:undefined}
   transform={`translate(${x} ${y})`} role="button" tabIndex={0} aria-haspopup="dialog" aria-label={`Inspect ${label}`}
   onFocus={e=>reveal(at,e.currentTarget.matches(':focus-visible'))} onClick={e=>{if(Date.now()>suppressClick.current)selectHit(e,key)}}
   onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();choose(key)}}}>
   <title>{label}</title>
   <rect x="-21" y={-top} width="42" height={top+(depth?12:22)} rx="8" fill="transparent"/>
  </g>;
 }
 // The scene camera faces the board from the front, so nearer rows (larger y) draw over farther ones.
 const scenery=useMemo(()=>game.tiles.filter(tile=>(tile.kind==='wall'||tile.decoration)&&!isGroundMark(tile.decoration)&&(!!theme||tile.decoration!=='span')).map(tile=>({key:`prop-${tile.x}-${tile.y}`,depth:tile.y,x:tile.x,order:0,kind:'prop' as const,tile})),[game.tiles,theme]);
 const{lights,lit:nightLit}=nightLighting(game.tiles);
 // Tall themed props can stand in front of an entrance or the objective.
 const landmarks=useMemo(()=>theme?[...passages.map(p=>p.at),...(inside?[]:[game.exit,game.chest])]:[],[theme,passages,inside,game.exit,game.chest]);
 const depthItems=useMemo(()=>viewMode==='2.5d'?[
  ...scenery.map(item=>({...item,faded:landmarks.some(p=>p.x===item.tile.x&&item.tile.y>p.y&&item.tile.y<=p.y+2)
    ||game.actors.some(a=>{const position=motion.depthPositions[a.id]||a;return !a.defeated&&Math.abs(position.x-item.tile.x)<=1&&item.tile.y-position.y>=0&&item.tile.y-position.y<=2})})),
  ...(!inside?[
   {key:'gateway',depth:game.exit.y,x:game.exit.x,order:1,kind:'gateway' as const},
   {key:'chest',depth:game.chest.y,x:game.chest.x,order:1,kind:'chest' as const},
  ]:[]),
  ...passages.map(passage=>({key:`passage-${passage.id}`,depth:passage.at.y,x:passage.at.x,order:1,kind:'passage' as const,passage})),
  ...game.actors.map(a=>{const position=motion.depthPositions[a.id]||a;return {key:a.id,depth:position.y,x:position.x,order:a.defeated?1.5:2,kind:'actor' as const,actor:a}}),
 ].sort((a,b)=>a.depth-b.depth||a.x-b.x||a.order-b.order):[],[viewMode,scenery,game.actors,game.exit,game.chest,motion.depthPositions,inside,passages,landmarks]);
 return <div className="board-container" data-board-view={viewMode}>
 {caption?<div className="board-caption"><span>{caption}</span></div>:null}
 <div data-world-theme={theme?.motif} data-world-color={color} style={{background:ink.background??(theme?`radial-gradient(ellipse at 50% 48%, ${theme.ground}, #151426 68%, #090f19)`:undefined)}} className={`board-viewport ${dragging?'dragging':''}`}>
 <svg ref={svg} className={`game-board board-view-${viewMode==='2.5d'?'depth':'flat'}`} viewBox={`0 0 ${w} ${h}`} aria-label={`${boardName(game)} board. ${myTurn?'Select a highlighted tile to move, or select a character.':'Select a character to inspect it.'}`} role="group" tabIndex={keyboardTile?-1:0}
 onPointerDown={e=>{if(e.button!==0&&e.button!==1)return;setCameraOpen(false);setSmoothCamera(false);if(e.pointerType==='touch')setPreviewTile(null);pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.current.size===2){cameraTouched.current=true;const [a,b]=[...pointers.current.values()];pinch.current={distance:Math.hypot(a.x-b.x,a.y-b.y),zoom,midX:(a.x+b.x)/2,midY:(a.y+b.y)/2,px:pan.x,py:pan.y};suppressClick.current=Date.now()+250;setDragging(true);svg.current?.setPointerCapture(e.pointerId)}else if(pointers.current.size===1){drag.current={x:e.clientX,y:e.clientY,px:pan.x,py:pan.y,move:false}}}}
 onPointerMove={e=>{if(!pointers.current.has(e.pointerId))return;pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});const bounds=svg.current?.getBoundingClientRect();const scale=Math.max(w/(bounds?.width||w),h/(bounds?.height||h));if(pinch.current&&pointers.current.size>=2){const[a,b]=[...pointers.current.values()],p=pinch.current,nextZoom=clampZoom(p.zoom*Math.hypot(a.x-b.x,a.y-b.y)/Math.max(1,p.distance)),centerX=(bounds?.left||0)+(bounds?.width||w)/2,centerY=(bounds?.top||0)+(bounds?.height||h)/2;setZoom(nextZoom);setPan(clampPan(anchoredBoardPan({x:p.px,y:p.py},p.zoom,nextZoom,{x:(p.midX-centerX)*scale,y:(p.midY-centerY)*scale},{x:((a.x+b.x)/2-centerX)*scale,y:((a.y+b.y)/2-centerY)*scale}),nextZoom));suppressClick.current=Date.now()+250;return}if(!drag.current)return;const dx=e.clientX-drag.current.x,dy=e.clientY-drag.current.y;if(Math.abs(dx)+Math.abs(dy)>6){cameraTouched.current=true;drag.current.move=true;setDragging(true);svg.current?.setPointerCapture(e.pointerId);setPan(clampPan({x:drag.current.px+dx*scale,y:drag.current.py+dy*scale}))}}}
 onPointerUp={e=>releasePointer(e.pointerId)} onPointerCancel={e=>releasePointer(e.pointerId)}>
 <g className={`board-camera ${smoothCamera&&!dragging&&!reducedMotion?'camera-smooth':''}`} style={{transitionDuration:`${cameraDuration}ms`,transform:`translate(${w/2+pan.x}px, ${h/2+pan.y}px) scale(${zoom}) translate(${-w/2}px, ${-h/2}px)`}}>
 {ink.definition}
 <WorldScenery story={story}>
 <g data-world-color={color} filter={ink.filter}><BoardTerrain game={game} grid={grid} projection={projection}/></g>
 <g className="board-ground-overlay" transform={projection.groundTransform||undefined}>
 <FieldMarks game={game} scene={viewMode==='2.5d'}/>
 <GoalMarks game={game}/>
 <KeeperMarks game={game}/>
 <IntentMarks game={game} selectedId={selectedId}/>
 {reachable.map(t=><rect key={`reach${t.x},${t.y}`} x={t.x*50+3} y={t.y*50+3} width="44" height="44" rx="9" fill={theme?'#89e4ff':P.reachable} fillOpacity={theme ? .19 : viewMode==='2d' ? .12 : .15} stroke={theme?'#adf5ff':P.reachable} strokeOpacity={theme ? .68 : viewMode==='2d' ? .32 : .4} strokeDasharray={viewMode==='2d'?'2 5':'3 4'} strokeLinecap="round"/>)}
 {route&&route.length>1?<g className="board-route" aria-hidden="true"><polyline className="board-route-line" points={route.map(p=>`${p.x*50+25},${p.y*50+25}`).join(' ')} fill="none" stroke={P.route} strokeWidth="3.5"/><circle className="board-route-destination" cx={route.at(-1)!.x*50+25} cy={route.at(-1)!.y*50+25} r="9" fill={P.grass} stroke={P.route}/></g>:null}
 <WaystoneMark game={game} focusId={focusId} scene={viewMode==='2.5d'}/>
 <LandmarkMark game={game} scene={viewMode==='2.5d'}/>
 {viewMode==='2d'&&!inside?<><g filter={ink.filter} role="img" aria-label="Gateway" transform={`translate(${game.exit.x*50+25} ${game.exit.y*50+25})`}><TacticalGateway active={game.chest.opened}/></g><g filter={ink.filter} role="img" aria-label="Chest" transform={`translate(${game.chest.x*50+25} ${game.chest.y*50+25})`}><TacticalChest opened={game.chest.opened}/></g></>:null}
 <rect className="tile-hit" width={game.width*50} height={game.height*50} fill="transparent" aria-hidden="true"/>
 {hitTiles.map(t=>{const tileKey=`${t.x},${t.y}`,canMove=reachableKeys.has(tileKey);return <rect key={`hit${tileKey}`} data-board-tile={tileKey} x={t.x*50} y={t.y*50} width="50" height="50" fill="transparent" className={`tile-hit ${canMove?'reachable':''}`} role={canMove?'button':undefined} aria-label={canMove?`Move to ${t.x}, ${t.y}`:undefined} aria-describedby={canMove?keyboardHelpId:undefined} tabIndex={canMove?(keyboardTile?.x===t.x&&keyboardTile.y===t.y?0:-1):undefined} onPointerEnter={e=>{if(e.pointerType!=='touch'&&canMove)setPreviewTile({x:t.x,y:t.y})}} onPointerLeave={e=>{if(document.activeElement!==e.currentTarget)setPreviewTile(null)}} onFocus={e=>{
  if(!canMove)return;
  const keyboard=e.currentTarget.matches(':focus-visible');
  setShowKeyHelp(keyboard);previewFocus(t,keyboard);
 }} onBlur={()=>{setShowKeyHelp(false);setPreviewTile(null)}} onClick={()=>{if(!motion.isMoving()&&Date.now()>suppressClick.current&&canMove)onTile(t.x,t.y)}} onKeyDown={e=>{
  if(!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();e.stopPropagation();if(!canMove)return;
   const next=nextBoardTile(reachable,t,e.key as BoardDirection,projection.tileCenter);svg.current?.querySelector<SVGRectElement>(`[data-board-tile="${next.x},${next.y}"]`)?.focus({preventScroll:true});
  }else if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();if(!motion.isMoving()&&canMove)onTile(t.x,t.y)}
 }}/>})}
 </g>
 {viewMode==='2.5d'?depthItems.map(item=><g key={item.key} data-depth={item.depth} filter={item.kind==='actor'?undefined:ink.filter}>{item.kind==='prop'?<DepthProp tile={item.tile} projection={projection} faded={item.faded} lit={nightLit.has(`${item.tile.x},${item.tile.y}`)}/>:item.kind==='gateway'?<DepthGateway {...game.exit} active={game.chest.opened} projection={projection}/>:item.kind==='chest'?<DepthChest {...game.chest} projection={projection}/>:item.kind==='passage'?renderPassage(item.passage):renderActor(item.actor)}</g>):<><g filter={ink.filter}>{passages.map(renderPassage)}</g>{[...game.actors].sort((a,b)=>a.y-b.y||Number(b.defeated)-Number(a.defeated)).map(renderActor)}</>}
 {objects.map(renderObject)}
 {feedback.length?<g className="board-feedback" aria-hidden="true">{feedback.map(item=>{const point=projection.tileCenter(item.x,item.y);return <g key={item.key} transform={`translate(${point.x} ${point.y-36})`}><text className={`board-float ${item.kind}`} textAnchor="middle" style={{animationDelay:`${item.delay}ms`}}>{item.text}</text></g>})}</g>:null}
 </WorldScenery></g></svg>
 {observer?<BoardThought svg={svg} game={game} hero={observer} reducedMotion={reducedMotion}/>:null}
 <span id={keyboardHelpId} className="sr-only">Arrow keys preview a destination. Enter or Space moves. Tab leaves the tiles.</span>
 <div className={`board-keyboard-help${showKeyHelp?" visible":""}`} aria-hidden="true">Arrows preview · Enter moves · Tab leaves tiles</div>
 {preview&&!picks.length?<div className={`board-route-cost${preview.danger?' danger':''}`} role="status">{preview.text}</div>:null}
 {picks.length>1?<Modal title="Choose a target" className="board-choice" onClose={()=>setPicks([])}>
   <div className="board-options">{picks.map(renderChoice)}</div>
 </Modal>:chosen&&offer?<Modal title={chosen.label} className={`board-choice${step?' approaching':''}`} onClose={()=>setPicks([])}>
   <div className="board-options">
    <p>{offer.hint}</p>
    {step&&preview?<div className="board-step" data-danger={preview.danger}>{preview.text}</div>:null}
    <div className="board-confirm"><button type="button" className="button paper" onClick={()=>setPicks([])}>{offer.action||floor?'Cancel':'Back'}</button>
     {offer.action||floor?<button type="button" className="button primary" disabled={!!step&&!route} onClick={confirmObject}>{offer.action?.label??'Move onto tile'}</button>:null}
    </div>
   </div>
 </Modal>:null}
 <div className="map-compass" title={viewMode==='2.5d'?'North: away from you':'North'}><span>N</span><svg viewBox="0 0 30 40"><path d="m15 5 8 25-8-6-8 6Z" fill={P.stoneDark}/><path d="m15 5 0 19-8 6Z" fill={P.stoneLight}/></svg></div>
 <div className="board-tools" data-expanded={cameraOpen} onKeyDown={e=>{
  if(cameraOpen&&e.key==='Escape'){
   e.preventDefault();setCameraOpen(false);
   e.currentTarget.querySelector<HTMLButtonElement>('.camera-toggle')?.focus();
  }
 }}>
  <button className="camera-toggle" type="button" aria-expanded={cameraOpen} aria-label="Camera controls" title="Zoom, grid and framing" onClick={()=>setCameraOpen(!cameraOpen)}>
   {cameraOpen?<Icon name="close" size={17}/>:<SlidersHorizontal size={17} aria-hidden="true"/>}
  </button>
  <button title={grid?'Hide grid':'Show grid'} aria-label="Toggle grid" aria-pressed={grid} onClick={()=>setGrid(!grid)}><Icon name="eye" size={16}/></button>
  <i/>
  <button title="Zoom out" aria-label="Zoom out" onClick={()=>zoomBy(-.15)}><Icon name="minus" size={16}/></button>
  <span>{Math.round(zoom*100)}%</span><button title="Zoom in" aria-label="Zoom in" onClick={()=>zoomBy(.15)}><Icon name="plus" size={16}/></button>
  <i/>
  <button title="Center on your hero" aria-label="Center on your hero" onClick={focusActor}><Icon name="people" size={16}/></button>
  <button title="Fit board" aria-label="Fit board" onClick={reset}><Icon name="fit" size={16}/></button>
  <i/>
  <button className="view-toggle" title={viewMode==='2.5d'?'Show the tactical map (from above)':'Show the scene'} aria-label={viewMode==='2.5d'?'Show the tactical map':'Show the scene'} onClick={()=>setViewMode(viewMode==='2.5d'?'2d':'2.5d')}>{viewMode==='2.5d'?'Map':'Scene'}</button>
 </div>
 {children}
 </div></div>
}
