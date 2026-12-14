'use client';
import {WorldImage} from './WorldInk';
import {useLayoutEffect,useRef,type ReactNode} from 'react';
import type {GameState} from '../../game/types';
import {storyGoal} from '../../game/campaign';
import {epilogue} from '../../game/deeds';
import {SETTING} from '../../game/presets';
import {useWorldScene} from './world-art-view';
import {builtInTale} from '../../game/lore';
import RouteMap from './RouteMap';
import {routeHeadline,routeView} from './route-map';
import {adventureRecap,fallenLine} from './recap';
import {GuideImage,GameMasterPortrait,gameMasterArt,gameMasterLabel} from './GameMasterArt';
import {useTheme} from './Theme';
import './chapter-map.css';
import './adventure-end.css';

/** The end of an adventure. Victory in a built-in tale relights the whole road to the Waylantern on the map;
    defeat and custom tales show the Game Master in the tale's place. The recap reads the final game state. */
export default function AdventureEnd({game,caption,reading,onReplay,onAdventures,onTitle}:{game:GameState;caption:string;reading:ReactNode;onReplay?:(eventId?:number)=>void;onAdventures:()=>void;onTitle:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),leave=useRef(onAdventures);
 useLayoutEffect(()=>{leave.current=onAdventures});
 useLayoutEffect(()=>{
  const el=dialog.current;el?.showModal();
  if(el){el.querySelector<HTMLElement>('#end-title')?.focus({preventScroll:true});el.scrollTop=0}
  const cancel=(e:Event)=>{e.preventDefault();leave.current()};el?.addEventListener('cancel',cancel);
  return()=>{el?.removeEventListener('cancel',cancel);el?.close()};
 },[]);
 const{reducedMotion}=useTheme();
 const recap=adventureRecap(game),won=game.status==='victory',story=game.options.creation?.story;
 const highlight=recap.highlight;
 const coda=epilogue(game);
 const scene=useWorldScene(story,game.options.biome,'preview');
 const narrator=game.options.creation?.narrator, narratorLabel=gameMasterLabel(narrator);
 const view=won?routeView(game):null,figure=gameMasterArt(narrator);
 const headline=view&&story?routeHeadline(view,story.locations):won?'The lantern is restored':'The lantern dims';
 const eyebrow=`${won?'Victory':'Defeat'}${story?` · ${story.title}`:''}${story&&builtInTale(story)?` · ${SETTING}`:''}`;
 return <dialog ref={dialog} className={`adventure-end realm ${won?'won':'lost'}`} aria-labelledby="end-title">
  <div className="ae-layout">
   <div className={`ae-visual${view&&story?' ae-road':''}`}>
    {view&&story?<RouteMap view={view} places={story.locations} animate={!reducedMotion} motion={!reducedMotion}/>
     :<><WorldImage story={story} painted={scene.painted} className="ae-scene" src={scene.src} alt="" aria-hidden="true"/><div className="ae-wash" aria-hidden="true"/>
      <div className={`ae-figure${figure.legacy?'':' ae-tower'}`} aria-hidden="true"><GuideImage profile={narrator} alt=""/></div></>}
   </div>
   <section className="ae-panel" aria-label="Adventure recap">
    <span className="realm-eyebrow">{eyebrow}</span>
    <h1 id="end-title" tabIndex={-1}>{headline}</h1>
    <div className="ae-line"><GameMasterPortrait profile={narrator} size={48}/><div>{narratorLabel?<span className="realm-eyebrow">{narratorLabel}</span>:null}<p>“{caption}”</p></div></div>
    {reading}
    {coda?<p className="ae-memory">{coda}</p>:null}
    <dl className="ae-stats">
     <div><dt>Shards</dt><dd>{game.relics} / {storyGoal(game)}</dd></div><div><dt>Chapters</dt><dd>{recap.chapters}</dd></div><div><dt>Final round</dt><dd>{recap.rounds}</dd></div>
     <div><dt>Damage dealt</dt><dd>{recap.damageDealt}</dd></div><div><dt>Damage taken</dt><dd>{recap.damageTaken}</dd></div><div><dt>Critical hits</dt><dd>{recap.criticals}</dd></div>
    </dl>
    <ul className="ae-party" aria-label="Party">{recap.heroes.map(hero=><li key={hero.id} className={hero.fallen?'fallen':''}><strong>{hero.name}</strong><span>{hero.fallen?'Fallen':`${hero.hp} / ${hero.maxHp}`}</span></li>)}</ul>
    {highlight?<div className="ae-highlight">
     <p><strong>{highlight.hero}</strong> rolled {highlight.critical?'a natural 20':highlight.roll} for <strong>{highlight.damage} damage</strong>.</p>
     {onReplay?<button type="button" onClick={()=>onReplay(highlight.id)}>See this roll</button>:null}
    </div>:null}
    <p className="ae-note">{fallenLine(recap.fallen)} {recap.partial?'Totals cover recent attack rolls only.':'Damage totals count attack rolls.'}</p>
    <div className="ae-actions">
     {onReplay?<button type="button" className="ae-secondary" onClick={()=>onReplay()}>Watch replay</button>:null}
     <button type="button" className="ae-secondary" onClick={onAdventures}>Adventures</button>
     <button type="button" className="ae-primary" onClick={onTitle}>Back to title<span aria-hidden="true">›</span></button>
    </div>
   </section>
  </div>
 </dialog>;
}
