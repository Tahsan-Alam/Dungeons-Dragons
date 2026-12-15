'use client';
import {useLayoutEffect,useRef,useState,type KeyboardEvent,type MouseEvent} from 'react';
import {createPortal} from 'react-dom';
import {ChevronLeft,ChevronRight,Download,FileArchive,Images,Presentation,X,ZoomIn,ZoomOut} from 'lucide-react';
import './ai-diagrams.css';

const aiSlides=[
 {file:'00-AI-Pipeline',name:'Overview',summary:'Follow a player’s idea through quest creation, artwork, game rules, narration and sound.'},
 {file:'01-Creation',name:'Creation',summary:'GPT-Live passes spoken edits to the same quest editor as typed ideas. The player reviews Luna’s draft.'},
 {file:'02-Illustrations',name:'Art',summary:'The game looks for matching artwork first. GPT Image or FLUX can paint missing pieces.'},
 {file:'03-Gameplay',name:'Gameplay',summary:'The engine resolves each turn. Luna describes the result and suggests legal moves for the player to confirm.'},
 {file:'04-Audio',name:'Audio',summary:'Realtime mini reads saved captions. MMAudio creates a separate set of effects for each chapter.'},
];

const systemSlides=[
 {file:'00-System-Pipeline',name:'Overview',summary:'Follow a quest from setup through the game engine to the board, sound, saves and replay.'},
 {file:'01-Setup',name:'Setup',summary:'The browser runs built-in solo games. A Cloudflare Worker runs the same rules for parties and AI solo games.'},
 {file:'02-Turns',name:'Turns',summary:'The engine checks the move, rolls dice and runs bot turns. Both board views show the same result.'},
 {file:'03-Rooms',name:'Rooms',summary:'The server checks your seat and move. D1 saves the turn if the room version matches. Other browsers check for updates.'},
 {file:'04-Saves',name:'Saves',summary:'Resume returns to the latest turn. Replay rebuilds the adventure from the first board and recorded actions without changing your save.'},
];
const collections=[
 {name:'AI pipeline',folder:'/ai-pipeline/',archive:'Painted-Realms-AI.zip',slides:aiSlides},
 {name:'Game system',folder:'/system-pipeline/',archive:'Painted-Realms-System.zip',slides:systemSlides},
];

export default function AIDiagrams(){
 const [open,setOpen]=useState(false);
 return <>
  <button type="button" className="diagram-link" data-menu-control="" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
   <img src="/art/heroes/pip.svg" alt=""/>
   <span>How AI works<small>Explore the AI pipeline and the full game system</small></span>
   <b><Images size={19} aria-hidden="true"/>View diagrams</b>
  </button>
  {open&&<AIDiagramGallery onClose={()=>setOpen(false)}/>}
 </>;
}

export function AIDiagramGallery({onClose}:{onClose:()=>void}){
 return createPortal(<Gallery onClose={onClose}/>,document.body);
}

function Gallery({onClose}:{onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),stage=useRef<HTMLDivElement>(null),viewport=useRef<HTMLDivElement>(null);
 const presentButton=useRef<HTMLButtonElement>(null);
 const [index,setIndex]=useState(0),[zoom,setZoom]=useState(1),[presenting,setPresenting]=useState(false);
 const [idle,setIdle]=useState(false),timer=useRef<number|undefined>(undefined);
 const [collection,setCollection]=useState(collections[0]);
 const {slides,folder,archive}=collection;
 const slide=slides[index],path=folder+slide.file;

 useLayoutEffect(()=>{
  const el=dialog.current!;
  el.showModal();
  return ()=>{window.clearTimeout(timer.current);el.close()};
 },[]);

 function select(next:number){
  setZoom(1);
  setIndex((next+slides.length)%slides.length);
 }
 function showControls(){
  setIdle(false);
  window.clearTimeout(timer.current);
  timer.current=window.setTimeout(()=>setIdle(true),2400);
 }
 function present(){
  setZoom(1);
  setPresenting(true);
  showControls();
  stage.current?.focus();
  // Keep the same edge-to-edge viewer on phones without element fullscreen.
  void stage.current?.requestFullscreen?.().catch(()=>{});
 }
 function exit(){
  if(document.fullscreenElement===stage.current)void document.exitFullscreen();
  setPresenting(false);
  window.clearTimeout(timer.current);
  requestAnimationFrame(()=>presentButton.current?.focus());
 }
 useLayoutEffect(()=>{
  if(!presenting)return;
  const changed=()=>{if(!document.fullscreenElement)exit()};
  document.addEventListener('fullscreenchange',changed);
  return ()=>document.removeEventListener('fullscreenchange',changed);
 },[presenting]);

 function keys(event:KeyboardEvent){
  if(event.metaKey||event.ctrlKey||event.altKey)return;
  const key=event.key;
  if(key==='ArrowRight'||key==='PageDown'||(presenting&&key===' '&&event.target===stage.current))select(index+1);
  else if(key==='ArrowLeft'||key==='PageUp')select(index-1);
  else if(key==='Home')select(0);
  else if(key==='End')select(slides.length-1);
  else if(/^[0-4]$/.test(key))select(Number(key));
  else return;
  event.preventDefault();
 }
 function magnify(event:MouseEvent<HTMLButtonElement>){
  const box=event.currentTarget.getBoundingClientRect();
  const x=event.detail?(event.clientX-box.left)/box.width:.5;
  const y=event.detail?(event.clientY-box.top)/box.height:.5;
  setZoom(zoom===1?Math.max(2,Math.ceil(1380/box.width)):1);
  requestAnimationFrame(()=>{
   const area=viewport.current;
   if(area)area.scrollTo(x*area.scrollWidth-area.clientWidth/2,y*area.scrollHeight-area.clientHeight/2);
  });
 }

 return <dialog className="game-menu diagram-gallery" ref={dialog} aria-label="Painted Realms diagrams" data-presenting={presenting}
  onKeyDown={keys} onCancel={event=>{event.preventDefault();if(presenting)exit();else if(zoom>1)setZoom(1);else onClose()}}>
  <div className="diagram-stage" ref={stage} tabIndex={-1} data-idle={idle} onPointerMove={presenting?showControls:undefined} onPointerDown={presenting?showControls:undefined}>
   <header>
    <div className="diagram-collections" role="group" aria-label="Diagram collection">
     {collections.map(item=><button type="button" key={item.name} aria-pressed={item===collection}
      onClick={()=>{setCollection(item);select(0)}}>{item.name}</button>)}
    </div>
    <nav aria-label="Choose diagram">{slides.map((item,i)=>
     <button type="button" key={item.file} aria-pressed={index===i} onClick={()=>select(i)}>{item.name}</button>
    )}</nav>
    <button type="button" aria-label="Close diagrams" onClick={onClose}><X/></button>
   </header>
   <div className="diagram-viewport" ref={viewport}>
    <button type="button" className="diagram-image" aria-description={slide.summary} aria-label={presenting?'Next diagram':zoom>1?'Fit diagram':'Zoom in'}
     style={{width:zoom*100+'%'}} onClick={presenting?()=>select(index+1):magnify}>
     <img src={path+'.svg'} alt={slide.summary} draggable={false}/>
     {!presenting&&(zoom===1?<ZoomIn/>:<ZoomOut/>)}
    </button>
   </div>
   <footer>
    <div aria-live="polite" aria-atomic="true"><strong>{slide.name} · {index+1} of {slides.length}</strong> {slide.summary}</div>
    <div className="diagram-actions">
     <a href={path+'-4K.png'} download={'Painted-Realms-'+slide.file+'-4K.png'}><Download size={17}/>4K PNG</a>
     <a href={path+'.svg'} download={'Painted-Realms-'+slide.file+'.svg'}><Download size={17}/>SVG</a>
     <a href={folder+archive} download title={`Download all five diagrams · ${collection.name}`}><FileArchive size={17}/>Download all</a>
     <button type="button" ref={presentButton} onClick={present}><Presentation size={18}/>Present</button>
    </div>
   </footer>
   {presenting&&<div className="diagram-present-tools" onFocus={showControls}>
    <button type="button" aria-label="Previous diagram" onClick={()=>select(index-1)}><ChevronLeft/></button>
    <span aria-live="polite">{slide.name} · {index+1}/{slides.length}</span>
    <button type="button" aria-label="Advance diagram" onClick={()=>select(index+1)}><ChevronRight/></button>
    <button type="button" onClick={exit}><X size={18}/>Exit</button>
   </div>}
  </div>
 </dialog>;
}
