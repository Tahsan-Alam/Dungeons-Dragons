'use client';
import {WorldImage} from './WorldInk';
import {useOpenCue} from './sound/useCue';
import {useLayoutEffect,useRef,type ReactNode} from 'react';
import type {Biome,GameState} from '../../game/types';
import {GuideImage,gameMasterArt} from './GameMasterArt';
import {worldLight} from './world-light';
import {useWorldScene} from './world-art-view';
import './gm-scene.css';

/** The region behind the Game Master follows the saved chapter's light. */
const REGION:Record<Biome,string>={woodland:'lanternwood',ruins:'reach',coast:'saltreach'};
export const regionScene=(biome:Biome,night:boolean)=>`/art/scenes/region-${REGION[biome]??'lanternwood'}-${night?'dusk':'day'}.svg`;

/** A full-screen moment with the Game Master standing in the tale's place: the chapter opening and Ask.
    The panel along the bottom holds what they say and the way back to the encounter. */
export default function GameMasterScene({game,label,eyebrow,title,talking=false,onClose,children,action,onKeyDown,className=''}:{game:GameState;label:string;eyebrow:string;title:string;talking?:boolean;onClose:()=>void;children:ReactNode;action:string;onKeyDown?:React.KeyboardEventHandler<HTMLDialogElement>;className?:string}){
 const dialog=useRef<HTMLDialogElement>(null),close=useRef(onClose);
 useLayoutEffect(()=>{close.current=onClose});
 useOpenCue(className.includes('gm-opening')?'ui-confirm':'ui-book-open',className.includes('gm-opening')?null:'ui-close');
 useLayoutEffect(()=>{
  const el=dialog.current;el?.showModal();(el?.querySelector('[data-autofocus]') as HTMLElement|null)?.focus({preventScroll:true});
  const cancel=(e:Event)=>{e.preventDefault();close.current()};el?.addEventListener('cancel',cancel);
  return()=>{el?.removeEventListener('cancel',cancel);el?.close()};
 },[]);
 const figure=gameMasterArt(game.options.creation?.narrator);
 const light=worldLight(game),night=light==='Night'||light==='Dusk',backdrop=useWorldScene(game.options.creation?.story,game.options.biome,'backdrop',night);
 return <dialog data-light={light} ref={dialog} className={`gm-scene realm ${night?'dusk':'day'} ${className}`} aria-label={label} onKeyDown={onKeyDown}>
  <WorldImage story={game.options.creation?.story} painted={backdrop.painted} className={`gm-backdrop${backdrop.painted?' painted':''}`} src={backdrop.src} alt="" aria-hidden="true"/>
  <div className="gm-wash" aria-hidden="true"/>
  <div className="gm-stage">
   <div className={`gm-figure${figure.legacy?'':' gm-tower'}${talking&&figure.legacy?' speaking':''}`} aria-hidden="true"><GuideImage profile={game.options.creation?.narrator} alt=""/>{figure.legacy?<span className="gm-shadow"/>:null}</div>
   <header className="gm-title"><p className="gm-eyebrow">{eyebrow}</p><h1>{title}</h1></header>
  </div>
  <section className="gm-panel">
   <div className="gm-body">{children}</div>
   <footer className="gm-actions"><button type="button" className="gm-primary" data-autofocus onClick={onClose}>{action}<span aria-hidden="true">›</span></button></footer>
  </section>
 </dialog>;
}
