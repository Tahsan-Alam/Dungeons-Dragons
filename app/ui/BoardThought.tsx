import {useEffect,useRef,useState,type RefObject} from 'react';
import type {Actor,GameState} from '../../game/types';
import {questThought} from './quest-thought';
import './board-thought.css';

type Thought={text:string;x:number;y:number;below:boolean};

/** Read the painted bounds after the pointer settles so zoom and either projection
 * work without putting any new hit targets over movement tiles or actors. */
export default function BoardThought({svg,game,hero,reducedMotion}:{
 svg:RefObject<SVGSVGElement|null>;game:GameState;hero:Actor;reducedMotion:boolean;
}){
 const [thought,setThought]=useState<Thought|null>(null);
 const layer=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const board=svg.current,container=layer.current;
  if(!board||!container)return;
  let timer:number|undefined,hide:number|undefined;
  let anchor:DOMRect|undefined;
  function clear(){
   window.clearTimeout(timer);window.clearTimeout(hide);anchor=undefined;setThought(null);
  }
  function inspect(hit:(bounds:DOMRect,spot:{x:number;y:number})=>boolean){
   if(!board||!container)return;
   for(const object of ['Chest','Gateway'] as const){
    const bounds=board.querySelector(`[aria-label="${object}"]`)?.getBoundingClientRect();
    if(!bounds?.width||!hit(bounds,object==='Chest'?game.chest:game.exit))continue;
    const text=questThought(game,hero,object);
    if(!text)return;
    const frame=container.getBoundingClientRect(),below=bounds.top-frame.top<105;
    const margin=Math.min(130,frame.width/2);
    anchor=bounds;
    setThought({text,below,x:Math.max(margin,Math.min(frame.width-margin,bounds.left+bounds.width/2-frame.left)),
     y:below?bounds.bottom-frame.top+10:bounds.top-frame.top-10});
    hide=window.setTimeout(clear,5500);
    return;
   }
  }
  function hover(event:PointerEvent){
   const {clientX:x,clientY:y}=event;
   const hit=(r:DOMRect)=>x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;
   if(event.buttons||event.pointerType==='touch'||(event.target as Element).closest('.board-actor')){clear();return}
   if(anchor&&hit(anchor))return;
   clear();
   timer=window.setTimeout(()=>inspect(hit),300);
  }
  function focus(event:FocusEvent){
   clear();
   const tile=(event.target as Element).getAttribute('data-board-tile');
   if(tile)inspect((_,spot)=>tile===`${spot.x},${spot.y}`);
  }
  board.addEventListener('pointermove',hover);
  board.addEventListener('focusin',focus);
  const dismiss=['pointerleave','pointerdown','wheel','focusout','keydown'];
  for(const name of dismiss)board.addEventListener(name,clear);
  window.addEventListener('resize',clear);
  return()=>{
   clear();board.removeEventListener('pointermove',hover);board.removeEventListener('focusin',focus);
   for(const name of dismiss)board.removeEventListener(name,clear);
   window.removeEventListener('resize',clear);
  };
 },[svg,game,hero]);
 return <div className="board-thought" ref={layer} role="status">
  {thought?<div className={thought.below?'below':''} style={{left:thought.x,top:thought.y,animation:reducedMotion?'none':undefined}}>
   <strong>{hero.name}</strong>{thought.text}
  </div>:null}
 </div>;
}
