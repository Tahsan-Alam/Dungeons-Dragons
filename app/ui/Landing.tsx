'use client';
import {PresenceMark} from './Presence';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {useMenuKeys} from './useMenuKeys';
import {SlidersHorizontal,ChevronRight,CirclePlay,Play} from 'lucide-react';
import Trailer from './Trailer';
import type {SavedAdventure,SavedHero} from '../../game/library';
import {rosterHero} from '../../game/party';
import {HEROES,HERO_ART_RATIO} from '../../game/presets';
import {Portrait} from './RealmKit';
import {CUSTOM_FACE,customHeroArt} from './hero-figure';
import {usePaintedFigure} from './painted-portrait';
import {Icon} from './Art';
import './landing.css';

type Props={onNew:(mode:'solo'|'online')=>void;onQuick:()=>void;onJoin:()=>void;onGames:()=>void;onHelp:()=>void;onSettings:()=>void;onResume:(id:string)=>void;games:SavedAdventure[];muted:boolean;onMute:()=>void;onSound:()=>void;disabled:boolean};
type View='main'|'quest'|'friends';
/** `detail` stays visible under the label; `tip` appears in the shared tooltip layer. */
type Item={id:string;label:string;icon:string;run:()=>void;detail?:string;tip?:string;locked?:boolean;opens?:Exclude<View,'main'>;back?:boolean};
const HEADINGS:Record<View,string>={main:'Main menu',quest:'New quest',friends:'Play with friends'};

/** Camp is the game's title menu. Every entry calls an existing action; nothing here writes a save. */
export default function Landing({onNew,onQuick,onJoin,onGames,onHelp,onSettings,onResume,games,muted,onMute,onSound,disabled}:Props){
 const [menu,setMenu]=useState<{view:View;focus?:string}>({view:'main'});
 const [trailer,setTrailer]=useState(false);
 const {view}=menu;
 const nav=useRef<HTMLElement>(null);
 const hoverTimer=useRef<number|undefined>(undefined);
 function open(next:View){
  setMenu({view:next,focus:next==='main'?view:next});
 }
 function hover(target:HTMLElement,next:View){
  window.clearTimeout(hoverTimer.current);
  if(getComputedStyle(target).getPropertyValue('--flyout').trim()!=='1'||next===view)return;
  // A diagonal crossing over another parent should not replace the open choices.
  if(view==='main')setMenu({view:next});
  else hoverTimer.current=window.setTimeout(()=>setMenu({view:next}),160);
 }
 useEffect(()=>{
  const outside=(e:PointerEvent)=>{
   if(!nav.current?.contains(e.target as Node))setMenu({view:'main'});
  };
  document.addEventListener('pointerdown',outside);
  return()=>{window.clearTimeout(hoverTimer.current);document.removeEventListener('pointerdown',outside)};
 },[]);
 useLayoutEffect(()=>{
  if(!menu.focus)return;
  const selector=menu.view==='main'?`[data-opens="${menu.focus}"]`:'.title-branch button:not(:disabled)';
  nav.current?.querySelector<HTMLButtonElement>(selector)?.focus();
 },[menu]);
 const back:Item={id:'back',label:'Back',icon:'back',run:()=>open('main'),tip:'Return to the main menu.',back:true};
 const menus:Record<View,Item[]>={
  main:[
   {id:'quest',label:'New quest',tip:'Start a solo adventure with scripted companions.',icon:'dice',run:()=>open('quest'),opens:'quest'},
   {id:'friends',label:'Play with friends',tip:'Host a party or join one with a code. Up to ten heroes.',icon:'people',run:()=>open('friends'),opens:'friends'},
   {id:'adventures',label:'Saved adventures',tip:'Saved quests and replays.',icon:'flag',run:onGames},
   {id:'trailer',label:'Watch trailer',icon:'play',run:()=>setTrailer(true)},
   {id:'guide',label:'Adventurer’s guide',tip:'Rules, controls and quest objectives.',icon:'book',run:onHelp},
   {id:'settings',label:'Game settings',tip:'Appearance, sound, key bindings and play preferences.',icon:'gear',run:onSettings},
  ],
  quest:[
   {id:'quick',label:'Quick start',detail:'A ready-made hero and story. Reroll or play without live AI.',icon:'bolt',run:onQuick,locked:disabled},
   {id:'create',label:'Create your own',detail:'Shape your Game Master, world and hero in any order.',icon:'spark',run:()=>onNew('solo'),locked:disabled},
   back,
  ],
  friends:[
   {id:'host',label:'Gather party',detail:'Create an adventure, then invite friends to your camp.',icon:'people',run:()=>onNew('online'),locked:disabled},
   {id:'join',label:'Join party',detail:'Enter a six-letter party code.',icon:'link',run:onJoin,locked:disabled},
   back,
  ],
 };
 const recent=games.filter(g=>!g.archived&&(g.status==='playing'||g.status==='lobby')).sort((a,b)=>b.updatedAt-a.updatedAt).slice(0,3);
 const root=useMenuKeys((event,screen,target)=>{
  const key=event.key,branch=target.closest('.title-branch'),recent=target.closest('.recent-quests'),audio=target.closest('.title-audio');
  const trigger=target.closest<HTMLButtonElement>('[data-opens]')?.dataset.opens as Item['opens'];
  if(view!=='main'&&(key==='Escape'||key==='ArrowLeft')){
   event.preventDefault();open('main');return;
  }
  if(key==='ArrowRight'&&trigger){
   event.preventDefault();open(trigger);return;
  }
  // Enter and Space on a focused button keep their native behavior.
  const atStart=target===document.body;
  if(atStart&&(key==='Enter'||key===' '||key==='ArrowRight')){
   event.preventDefault();if(!event.repeat)open(view==='main'?'quest':view);return;
  }
  if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(key))return;
  const main=Array.from(screen.querySelectorAll<HTMLButtonElement>('.title-menu > li > button:enabled')).filter(b=>b.getClientRects().length);
  const buttons=(area:Element|null)=>Array.from(area?.querySelectorAll<HTMLButtonElement>('button:enabled')??[]).filter(b=>b.getClientRects().length);
  let group=branch||!main.length?buttons(screen.querySelector('.title-branch')):recent||audio?buttons(recent||audio):main;
  let index=group.indexOf(target as HTMLButtonElement);
  if(key==='ArrowRight'&&!audio){
   if(branch||recent)return;
   group=buttons(screen.querySelector('.recent-quests'));
   if(!group.length)group=buttons(screen.querySelector('.title-audio'));
   index=0;
  }else if(key==='ArrowLeft'&&!audio){group=main;index=recent?2:0}
  else if(key==='Home')index=0;
  else if(key==='End')index=group.length-1;
  else if(audio&&key==='ArrowDown'){group=main;index=0}
  else if(recent&&key==='ArrowUp'&&index===0){group=buttons(screen.querySelector('.title-audio'));index=0}
  else if(key==='ArrowUp'||key==='ArrowLeft')index=index<=0?group.length-1:index-1;
  else index=(index+1)%group.length;
  event.preventDefault();
  group[index]?.focus();
 });
 return <main className="title-screen" ref={root} aria-busy={disabled}>
  <div className="title-art" aria-hidden="true"><img src="/art/title/painted-realms-title.webp" alt="" width={1678} height={937} decoding="async" draggable={false}/></div>
  <div className="title-audio" role="group" aria-label="Quick sound controls" data-ui-sound="off">
   <button type="button" data-quiet-start={muted?undefined:''} aria-label={muted?'Unmute game sounds':'Mute game sounds'} data-tooltip={muted?'Restore your sound mix':'Mute music, effects and menu sounds'} onClick={onMute}><Icon name={muted?'mute':'sound'} size={20}/>{muted?'Unmute':'Mute'}</button>
   <button type="button" data-quiet-start="" aria-label="Sound settings" data-tooltip="Adjust music, effects and voices" aria-haspopup="dialog" onClick={onSound}><SlidersHorizontal size={18} aria-hidden="true"/></button>
  </div>
  <section className="title-panel" aria-labelledby="title-heading">
   <h1 id="title-heading" className="sr-only">Painted Realms</h1>
   <nav ref={nav} className="title-nav" onKeyDown={()=>window.clearTimeout(hoverTimer.current)} onPointerDown={()=>window.clearTimeout(hoverTimer.current)} aria-label={HEADINGS.main} onPointerLeave={e=>{
    if(e.pointerType==='mouse'&&!e.currentTarget.querySelector('.title-branch :focus-visible'))hover(e.currentTarget,'main');
   }} onBlur={e=>{
    if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))setMenu({view:'main'});
   }} onFocus={e=>{if(!e.target.closest('.title-branch')&&e.target.dataset.opens!==view)setMenu({view:'main'})}}>
    <ul className="title-menu">{menus.main.map(item=>{
  const expanded=item.opens===view;
  const isTrailer=item.id==='trailer';
  return <li key={item.id} className={isTrailer?'title-secondary':undefined}
   onPointerEnter={e=>{if(e.pointerType==='mouse')hover(e.currentTarget,item.opens??'main')}}>
   <button type="button" className={`title-item ${item.back?'title-back':''}`} disabled={item.locked}
    data-opens={item.opens} aria-expanded={item.opens?expanded:undefined} aria-controls={expanded?'camp-options':undefined}
    data-tooltip={item.opens?undefined:item.tip} onClick={item.run}
    data-quiet-start={isTrailer?'':undefined} aria-haspopup={isTrailer?'dialog':undefined}>
    {isTrailer?<CirclePlay aria-hidden="true" size={19}/>:<Icon name={item.icon} size={19}/>}
    <span className="title-item-label">{item.label}</span>{item.opens?<ChevronRight aria-hidden="true" size={16}/>:null}
    {isTrailer?<span className="trailer-duration" aria-hidden="true">0:44</span>:null}
    {isTrailer&&!recent.length&&view==='main'?<span className="trailer-preview" aria-hidden="true">
     <Play size={40} fill="currentColor"/>Roll for Persuasion
    </span>:null}
   </button>
   {expanded?<div id="camp-options" className="title-branch">
    <p className="title-crumb" aria-hidden="true">{HEADINGS[view]}</p>
    <ul className="title-options" aria-label={HEADINGS[view]}>{menus[view].map(child=><li key={child.id}>
     <button type="button" className={`title-item ${child.back?'title-back':''}`} disabled={child.locked} onClick={child.run}
      aria-describedby={child.detail?`title-detail-${child.id}`:undefined}>
      <Icon name={child.icon} size={19}/><span className="title-item-label">{child.label}{child.detail?<small id={`title-detail-${child.id}`} aria-hidden="true">{child.detail}</small>:null}</span>
     </button>
    </li>)}</ul>
   </div>:null}
  </li>;
 })}</ul>
   </nav>
  </section>
  {recent.length?<aside className="recent-quests" aria-labelledby="recent-heading">
   <header><h2 id="recent-heading">Recent quests</h2><button type="button" onClick={onGames}>View all <ChevronRight size={14} aria-hidden="true"/></button></header>
   {recent.map(g=><RecentQuest key={g.id} game={g} disabled={disabled} onResume={onResume}/>)}
  </aside>:null}
  {trailer?<Trailer muted={muted} onClose={()=>setTrailer(false)}/>:null}
 </main>;
}

function SavedFace({member}:{member:SavedHero}){
 const painting=usePaintedFigure(member.portrait);
 const preset=member.custom?undefined:member.heroId?HEROES.find(h=>h.id===member.heroId):rosterHero(member);
 const figure=painting??preset;
 return <span className="recent-face" title={member.name+' · '+(member.bot?'Bot':member.presence??'Player')}>
  <Portrait art={figure?.art??customHeroArt(member)} face={figure?.face??CUSTOM_FACE} ratio={HERO_ART_RATIO} width={34} height={34} scale={1.6}/><PresenceMark status={member.bot?'Bot':member.presence}/>
 </span>;
}

function RecentQuest({game:g,disabled,onResume}:{game:SavedAdventure;disabled:boolean;onResume:Props['onResume']}){
 const party=g.party??[],bots=party.filter(p=>p.bot).length,people=party.length-bots;
 const faces=[...party].sort((a,b)=>Number(!!b.you)-Number(!!a.you)||Number(a.bot)-Number(b.bot));
 const online=party.filter(p=>p.presence==='Online').length;
 const live=party.some(p=>!p.bot&&p.presence&&p.presence!=='Unknown');
 const title=g.taleTitle&&g.title.startsWith(g.heroName+' · ')?g.taleTitle:g.title;
 const status=g.status==='lobby'?'Party camp':g.kind==='solo'?'Chapter '+(g.scene+1):g.yourTurn?'Your turn':g.turnOf?g.turnOf+'’s turn':'In progress';
 return <button type="button" className="recent-card" disabled={disabled} onClick={()=>onResume(g.id)}>
  <span className="sr-only">Continue quest </span>
  <span className="recent-info"><span>{g.kind==='solo'?'Solo':'Multiplayer'} · {status}</span>
   <strong>{title}</strong><small>{g.heroName}{party.length?' · '+people+(people===1?' player':' players')+(bots?' · '+bots+(bots===1?' bot':' bots'):''):''}</small>
   {g.kind==='online'?<small>{live?online+' online at last check':'Saved party'}</small>:null}
  </span>
  <span className="recent-party" aria-hidden="true">{faces.slice(0,3).map((member,i)=><SavedFace key={i} member={member}/>)}{party.length>3?<span>+{party.length-3}</span>:null}</span>
  <ChevronRight aria-hidden="true" size={18}/>
 </button>;
}
