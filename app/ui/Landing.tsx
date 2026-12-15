'use client';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {useMenuKeys} from './useMenuKeys';
import {SlidersHorizontal,ChevronRight,CirclePlay,Play,Dices,Workflow} from 'lucide-react';
import Trailer from './Trailer';
import type {SavedAdventure} from '../../game/library';
import type {GameState} from '../../game/types';
import {AIDiagramGallery} from './AIDiagrams';
import {QuestScene,QuestDetails,questName,RecentQuests,Spotlight} from './RecentQuests';
import {Icon} from './Art';
import release from '../site-version.json';
import './landing.css';

type Props={onNew:(mode:'solo'|'online')=>void;onQuick:()=>void;onJoin:()=>void;onGames:()=>void;onHelp:()=>void;onSettings:()=>void;onResume:(id:string)=>void;games:SavedAdventure[];boards:ReadonlyMap<string,GameState>;muted:boolean;onMute:()=>void;onSound:()=>void;disabled:boolean};
type View='main'|'quest'|'friends';
/** `detail` stays visible under the label; `tip` appears in the shared tooltip layer. */
type Item={id:string;label:string;short?:string;icon:string;run:()=>void;detail?:string;tip?:string;locked?:boolean;opens?:Exclude<View,'main'>;back?:boolean};
const HEADINGS:Record<View,string>={main:'Main menu',quest:'New quest',friends:'Play with friends'};

/** Camp is the game's title menu. Every entry calls an existing action; nothing here writes a save. */
export default function Landing({onNew,onQuick,onJoin,onGames,onHelp,onSettings,onResume,games,boards,muted,onMute,onSound,disabled}:Props){
 const [menu,setMenu]=useState<{view:View;focus?:string}>({view:'main'});
 const [trailer,setTrailer]=useState(false);
 const [diagrams,setDiagrams]=useState(false);
 const [chosen,setChosen]=useState<string|null>(null);
 const [details,setDetails]=useState<string|null>(null);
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
   {id:'friends',label:'Play with friends',short:'Friends',tip:'Host a party or join one with a code. Up to ten heroes.',icon:'people',run:()=>open('friends'),opens:'friends'},
   {id:'adventures',label:'Saved adventures',short:'Saves',tip:'Saved quests and replays.',icon:'flag',run:onGames},
  ],
  quest:[
   {id:'quick',label:'Quick start',detail:'A ready-made hero and story. Reroll or play without live AI.',icon:'bolt',run:onQuick,locked:disabled},
   {id:'create',label:'Create your own',detail:'Shape your Game Master, world and hero in any order.',icon:'spark',run:()=>onNew('solo'),locked:disabled},
   back,
  ],
  friends:[
   {id:'host',label:'Gather party',detail:'Invite friends now. Create your quest while they choose heroes.',icon:'people',run:()=>onNew('online'),locked:disabled},
   {id:'join',label:'Join party',detail:'Enter a six-letter party code.',icon:'link',run:onJoin,locked:disabled},
   back,
  ],
 };
 const recent=games.filter(g=>!g.archived&&(g.status==='playing'||g.status==='lobby')).sort((a,b)=>b.updatedAt-a.updatedAt).slice(0,3);
 const selected=recent.find(g=>g.id===chosen)??recent[0];
 const detail=recent.find(g=>g.id===details);
 function select(id:string){
  setChosen(id);
  setMenu({view:'main'});
 }
 const root=useMenuKeys((event,screen,target)=>{
  const key=event.key,branch=target.closest('.title-branch'),shelf=target.closest('.recent-quests');
  const trigger=target.closest<HTMLButtonElement>('[data-opens]')?.dataset.opens as Item['opens'];
  if(view!=='main'&&(key==='Escape'||key==='ArrowLeft')){
   event.preventDefault();open('main');return;
  }
  if(key==='ArrowRight'&&trigger){
   event.preventDefault();open(trigger);return;
  }
  const atStart=target===document.body;
  if(atStart&&(key==='Enter'||key===' '||key==='ArrowRight')){
   event.preventDefault();
   if(!event.repeat){
    if(selected&&key!=='ArrowRight'&&view==='main')screen.querySelector<HTMLButtonElement>('.camp-continue')?.click();
    else open(view==='main'?'quest':view);
   }
   return;
  }
  if(shelf&&key==='Escape'){
   event.preventDefault();screen.querySelector<HTMLButtonElement>('.camp-continue')?.focus();return;
  }
  if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(key))return;
  event.preventDefault();
  const buttons=(selector:string)=>Array.from(screen.querySelectorAll<HTMLButtonElement>(selector)).filter(b=>!b.disabled&&b.getClientRects().length);
  const main=[...buttons('.camp-continue,.title-menu>li>button,.camp-extras button'),...buttons('.camp-tools button,.quest-spotlight button')];
  const cards=buttons('.recent-card');
  const horizontal=key==='ArrowLeft'||key==='ArrowRight';
  const group=branch||!main.length?buttons('.title-branch button'):shelf?buttons('.recent-quests button'):main;
  if(!branch&&shelf&&horizontal&&cards.length){
   const at=cards.findIndex(b=>b===target.closest('.quest-tile')?.querySelector('.recent-card'));
   const next=at===-1?0:(at+(key==='ArrowLeft'?-1:1)+cards.length)%cards.length;
   cards[next].focus();select(recent[next].id);return;
  }
  if(shelf&&key==='ArrowUp'&&target.matches('.recent-card')){main[0]?.focus();return;}
  if(!branch&&!shelf&&key==='ArrowRight'&&cards.length&&!target.closest('.camp-tools,.camp-extras')){
   cards.find(b=>b.getAttribute('aria-pressed')==='true')?.focus();return;
  }
  const at=group.indexOf(target as HTMLButtonElement);
  const back=key==='ArrowUp'||key==='ArrowLeft';
  const next=key==='Home'?0:key==='End'?group.length-1:back?(at<=0?group.length-1:at-1):(at+1)%group.length;
  group[next]?.focus();
 });
 return <main className="title-screen" ref={root} aria-busy={disabled}>
  <div className="camp-hero">
   <div className="title-art" aria-hidden="true">
    <QuestScene key={selected?.id} game={selected} board={selected&&boards.get(selected.id)}/>
   </div>
   <div className="camp-tools">
    <div className="title-audio" role="group" aria-label="Quick sound controls" data-ui-sound="off">
     <button type="button" data-quiet-start={muted?undefined:''} aria-label={muted?'Unmute game sounds':'Mute game sounds'} data-tooltip={muted?'Restore your sound mix':'Mute music, effects and menu sounds'} onClick={onMute}><Icon name={muted?'mute':'sound'} size={20}/></button>
     <button type="button" data-quiet-start="" aria-label="Sound settings" data-tooltip="Adjust music, effects and voices" aria-haspopup="dialog" onClick={onSound}><SlidersHorizontal size={18} aria-hidden="true"/></button>
    </div>
    <button type="button" aria-label="Adventurer’s guide" data-tooltip="Adventurer’s guide" aria-haspopup="dialog" onClick={onHelp}><Icon name="book" size={20}/></button>
    <button type="button" aria-label="Game settings" data-tooltip="Game settings" aria-haspopup="dialog" onClick={onSettings}><Icon name="gear" size={20}/></button>
   </div>
   <section className="title-panel" aria-labelledby="title-heading">
    <div className="camp-mark"><h1 id="title-heading">Painted<br/> Realms</h1>
     <div aria-hidden="true"><Dices size={22}/></div>
    </div>
    {selected?<div className="camp-focus">
     <Spotlight game={selected} onDetails={()=>setDetails(selected.id)}/>
     <button type="button" className="camp-continue camp-gold" disabled={disabled} onClick={()=>onResume(selected.id)}>
      <Play size={17} fill="currentColor"/><span>Continue quest<small>{questName(selected)}</small></span><ChevronRight size={19}/>
     </button>
    </div>:null}
    <nav ref={nav} className="title-nav" onKeyDown={()=>window.clearTimeout(hoverTimer.current)} onPointerDown={()=>window.clearTimeout(hoverTimer.current)} aria-label={HEADINGS.main} onPointerLeave={e=>{
     if(e.pointerType==='mouse'&&!e.currentTarget.querySelector('.title-branch :focus-visible'))hover(e.currentTarget,'main');
    }} onBlur={e=>{
     if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))setMenu({view:'main'});
    }} onFocus={e=>{if(!e.target.closest('.title-branch')&&e.target.dataset.opens!==view)setMenu({view:'main'})}}>
     <ul className="title-menu">{menus.main.map(item=>{
      const expanded=item.opens===view;
      return <li key={item.id} onPointerEnter={e=>{if(e.pointerType==='mouse')hover(e.currentTarget,item.opens??'main')}}>
       <button type="button" className={'title-item'+(!selected&&item.id==='quest'?' camp-gold':'')} disabled={item.locked}
        aria-label={item.short?item.label:undefined} data-opens={item.opens} aria-expanded={item.opens?expanded:undefined} aria-controls={expanded?'camp-options':undefined}
        data-tooltip={item.opens?undefined:item.tip} onClick={item.run}>
        <Icon name={item.icon} size={20}/>
        <span className="title-item-label">{item.short?<><span className="full-label">{item.label}</span><span className="short-label" aria-hidden="true">{item.short}</span></>:item.label}</span>
        {item.opens?<ChevronRight aria-hidden="true" size={16}/>:null}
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
   <div className="camp-extras">
    <button type="button" data-quiet-start="" aria-haspopup="dialog" onClick={()=>setTrailer(true)}><CirclePlay size={19}/>Watch trailer <small aria-hidden="true">0:44</small></button>
    <button type="button" aria-haspopup="dialog" onClick={()=>setDiagrams(true)}><Workflow size={18}/>Game &amp; AI diagrams</button>
   </div>
  </div>
  {selected?<RecentQuests games={recent} boards={boards} selected={selected} disabled={disabled}
   onSelect={id=>{
    select(id);
    const action=root.current?.querySelector('.camp-continue');
    if(action&&action.getBoundingClientRect().top<0)action.scrollIntoView({block:'center'});
   }}
   onDetails={id=>{select(id);setDetails(id)}} onGames={onGames}/>:null}
  <span className="camp-version">Version {release.version}</span>
  {detail?<QuestDetails game={detail} board={boards.get(detail.id)} disabled={disabled} onClose={()=>setDetails(null)} onResume={onResume}/>:null}
  {trailer?<Trailer muted={muted} onClose={()=>setTrailer(false)}/>:null}
  {diagrams?<AIDiagramGallery onClose={()=>setDiagrams(false)}/>:null}
 </main>;
}
