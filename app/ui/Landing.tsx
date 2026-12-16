'use client';
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {useMenuKeys} from './useMenuKeys';
import {SlidersHorizontal,ChevronRight,CirclePlay,Play,Dices,Workflow} from 'lucide-react';
import Trailer from './Trailer';
import type {SavedAdventure} from '../../game/library';
import type {GameState} from '../../game/types';
import {AIDiagramGallery} from './AIDiagrams';
import {RecentQuests,PartyFaces} from './RecentQuests';
import {QuestScene} from './QuestScene';
import {chapter,questLibrary,questName,questStatus} from './quest-library';
import QuestDialog from './QuestDialog';
import type {StoryBlueprint} from '../../game/creation';
import {useTheme} from './Theme';
import {Icon} from './Art';
import release from '../site-version.json';
import './landing.css';

type Props={onNew:(mode:'solo'|'online')=>void;onQuick:(tale?:StoryBlueprint)=>void;onJoin:()=>void;
 ready:boolean;libraryOpen:boolean;initialId:string|null;onHome:()=>void;onReplay:(id:string)=>void;
 onUpdate:(id:string,patch:{title?:string;archived?:boolean;pinned?:boolean})=>Promise<boolean>;onDelete:(id:string)=>Promise<boolean>;
 onHelp:()=>void;onSettings:()=>void;onResume:(id:string)=>void;games:SavedAdventure[];boards:ReadonlyMap<string,GameState>;muted:boolean;onMute:()=>void;onSound:()=>void;disabled:boolean};
type View='main'|'quest'|'friends';
/** `detail` stays visible under the label; `tip` appears in the shared tooltip layer. */
type Item={id:string;label:string;short?:string;icon:string;run:()=>void;detail?:string;tip?:string;locked?:boolean;opens?:Exclude<View,'main'>;back?:boolean};
const HEADINGS:Record<View,string>={main:'Main menu',quest:'New quest',friends:'Play with friends'};

/** Camp is the game's title menu. Every entry calls an existing action; nothing here writes a save. */
export default function Landing({onNew,onQuick,onJoin,ready,libraryOpen,initialId,onHome,onReplay,onUpdate,onDelete,onHelp,onSettings,onResume,games,boards,muted,onMute,onSound,disabled}:Props){
 const {reducedMotion}=useTheme();
 const library=useMemo(()=>questLibrary(games),[games]);
 const playable=library.groups['In progress'];
 const [browsing,setBrowsing]=useState(libraryOpen);
 const [menu,setMenu]=useState<{view:View;focus?:string}>({view:'main'});
 const [trailer,setTrailer]=useState(false);
 const [diagrams,setDiagrams]=useState(false);
 const [chosen,setChosen]=useState<string|null>(initialId);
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
  ],
  quest:[
   {id:'quick',label:'Quick start',detail:'A ready-made hero and story. Reroll or play without live AI.',icon:'bolt',run:()=>onQuick(),locked:disabled},
   {id:'create',label:'Create your own',detail:'Shape your Game Master, world and hero in any order.',icon:'spark',run:()=>onNew('solo'),locked:disabled},
   back,
  ],
  friends:[
   {id:'host',label:'Gather party',detail:'Invite friends now. Create your quest while they choose heroes.',icon:'people',run:()=>onNew('online'),locked:disabled},
   {id:'join',label:'Join party',detail:'Enter a six-letter party code.',icon:'link',run:onJoin,locked:disabled},
   back,
  ],
 };
 const selected=playable.find(g=>g.id===chosen)??playable[0];
 const detail=games.find(g=>g.id===details);
 function jump(down:boolean){
  const el=nav.current?.closest('main');
  if(!el)return;
  const hero=el.querySelector<HTMLElement>('.camp-hero');
  el.scrollTo({top:down?hero?.offsetHeight:0,behavior:reducedMotion?'instant':'smooth'});
 }
 function backToCamp(){
  jump(false);
  if(libraryOpen)onHome();
  nav.current?.closest('main')?.querySelector<HTMLButtonElement>('.camp-continue,.title-menu>li>button')?.focus({preventScroll:true});
 }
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
  if(atStart&&browsing&&['Enter',' ','ArrowDown','ArrowRight','ArrowLeft'].includes(key)){
   event.preventDefault();
   screen.querySelector<HTMLButtonElement>('.quest-tabs [aria-selected=true],.recent-card')?.focus();
   return;
  }
  if(atStart&&(key==='Enter'||key===' '||key==='ArrowRight')){
   event.preventDefault();
   if(!event.repeat){
    if(selected&&key!=='ArrowRight'&&view==='main')screen.querySelector<HTMLButtonElement>('.camp-continue')?.click();
    else open(view==='main'?'quest':view);
   }
   return;
  }
  if(target instanceof HTMLSelectElement)return;
  if(key==='Escape'&&(shelf||browsing)){
   event.preventDefault();backToCamp();return;
  }
  if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(key))return;
  const buttons=(selector:string)=>Array.from(screen.querySelectorAll<HTMLButtonElement>(selector)).filter(b=>!b.disabled&&b.getClientRects().length);
  const main=[...buttons('.camp-continue,.title-menu>li>button,.title-nav>button,.camp-extras button'),...buttons('.camp-tools button,.camp-roster-link')];
  const cards=buttons('.quest-shelf .recent-card');
  if(shelf){
   const card=target.closest<HTMLButtonElement>('.recent-card');
   if(card){
    event.preventDefault();
    const at=cards.indexOf(card),columns=getComputedStyle(card.parentElement!).gridTemplateColumns.split(' ').length;
    const step=key==='ArrowLeft'?-1:key==='ArrowRight'?1:key==='ArrowUp'?-columns:columns;
    const next=key==='Home'?0:key==='End'?cards.length-1:at+step;
    if(next<0&&key==='ArrowUp'){
     if(browsing)buttons('.quest-tabs [aria-selected=true],.quest-search')[0]?.focus();
     else backToCamp();
     return;
    }
    const dest=cards[next];
    dest?.focus();
    if(dest?.dataset.save&&playable.some(g=>g.id===dest.dataset.save))select(dest.dataset.save);
   }else if(key==='ArrowDown'){event.preventDefault();cards[0]?.focus()}
   return;
  }
  event.preventDefault();
  const group=branch?buttons('.title-branch button'):main;
  if(!branch&&key==='ArrowRight'&&cards.length&&!target.closest('.camp-tools,.camp-extras')){
   (cards.find(b=>b.dataset.selected==='true')??cards[0]).focus();return;
  }
  const at=group.indexOf(target as HTMLButtonElement);
  const back=key==='ArrowUp'||key==='ArrowLeft';
  const next=key==='Home'?0:key==='End'?group.length-1:back?(at<=0?group.length-1:at-1):(at+1)%group.length;
  group[next]?.focus();
 });
 // #games, returning from a replay and the table menu land on the same shelf.
 useLayoutEffect(()=>{
  if(!ready||!libraryOpen)return;
  const el=nav.current?.closest('main');
  if(!el)return;
  el.scrollTo({top:el.querySelector<HTMLElement>('.camp-hero')?.offsetHeight??0});
  const focus=Array.from(el.querySelectorAll<HTMLElement>('[data-save]')).find(card=>card.dataset.save===initialId);
  if(focus){focus.focus({preventScroll:true});focus.scrollIntoView({block:'nearest'})}
 },[ready,libraryOpen,initialId]);
 return <main className="title-screen" data-returning={!!selected} ref={root} aria-busy={disabled}
  onScroll={e=>{
   const el=e.currentTarget,high=el.querySelector<HTMLElement>('.camp-hero')?.offsetHeight??0;
   // Leave a gap between thresholds so a small scroll reversal keeps the same controls.
   const down=el.scrollTop>high*(browsing ? .24 : .45);
   if(!down&&libraryOpen&&el.scrollTop===0)onHome();
   if(down!==browsing){
    setBrowsing(down);
    if(down)setMenu({view:'main'});
   }
  }}>
  <div className="camp-hero">
   <div className="title-art" aria-hidden="true">
    <QuestScene banner key={selected?.id} game={selected} board={selected&&boards.get(selected.id)}/>
   </div>
   <div className="camp-tools">
    <div className="title-audio" role="group" aria-label="Quick sound controls" data-ui-sound="off">
     <button type="button" data-quiet-start={muted?undefined:''} aria-label={muted?'Unmute game sounds':'Mute game sounds'} data-tooltip={muted?'Restore your sound mix':'Mute music, effects and menu sounds'} onClick={onMute}><Icon name={muted?'mute':'sound'} size={20}/></button>
     <button type="button" data-quiet-start="" aria-label="Sound settings" data-tooltip="Adjust music, effects and voices" aria-haspopup="dialog" onClick={onSound}><SlidersHorizontal size={18} aria-hidden="true"/></button>
    </div>
    <button type="button" aria-label="Adventurer’s guide" data-tooltip="Adventurer’s guide" aria-haspopup="dialog" onClick={onHelp}><Icon name="book" size={20}/></button>
    <button type="button" aria-label="Game settings" data-tooltip="Game settings" aria-haspopup="dialog" onClick={onSettings}><Icon name="gear" size={20}/></button>
   </div>
   <section className="title-panel" aria-label="Camp">
    <div className="camp-mark">
     <Dices size={27}/>{selected?<span>Painted Realms</span>:<h1>Painted<br/> Realms</h1>}
    </div>
    {selected?<div className="camp-focus" aria-live="polite" aria-atomic="true">
     <div className="camp-progress-line"><span>{questStatus(selected)}</span><span>{chapter(selected)}</span></div>
     <h1>{questName(selected)}</h1>
     <p>{selected.lastLine||[selected.heroName,selected.sceneName].filter(Boolean).join(' · ')}</p>
     <div className="camp-actions">
      <button type="button" className="camp-continue camp-gold" disabled={disabled} onClick={()=>onResume(selected.id)}>
       <Play size={16} fill="currentColor"/>{selected.status==='lobby'?'Open party camp':selected.kind==='online'&&!selected.yourTurn?'Open quest':'Continue quest'}
      </button>
      <button type="button" className="camp-roster-link" aria-haspopup="dialog" onClick={()=>setDetails(selected.id)}>
       <PartyFaces game={selected}/>{selected.kind==='online'?'Party':'Details'}<ChevronRight size={16}/>
      </button>
     </div>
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
     {!selected&&games.length?<button className="title-item" type="button" onClick={()=>jump(true)}><Icon name="flag" size={19}/>Saved adventures</button>:null}
    </nav>
   </section>
   <div className="camp-extras">
    <button type="button" data-quiet-start="" aria-haspopup="dialog" onClick={()=>setTrailer(true)}><CirclePlay size={19}/>Watch trailer <small aria-hidden="true">0:44</small></button>
    <button type="button" aria-haspopup="dialog" onClick={()=>setDiagrams(true)}><Workflow size={18}/>Game &amp; AI diagrams</button>
   </div>
  </div>
  {ready?<RecentQuests library={library} boards={boards} selected={selected} disabled={disabled}
   browsing={browsing} initialId={initialId} onBrowse={()=>jump(true)} onTop={backToCamp}
   onPick={select} onDetails={setDetails} onQuick={onQuick} onCustom={()=>onNew('solo')}/>:null}
  <span className="camp-version">Version {release.version}</span>
  {detail?<QuestDialog key={detail.id} game={detail} board={boards.get(detail.id)} disabled={disabled} onClose={()=>setDetails(null)}
   onResume={onResume} onReplay={onReplay} onDelete={onDelete} onUpdate={onUpdate}/>:null}
  {trailer?<Trailer muted={muted} onClose={()=>setTrailer(false)}/>:null}
  {diagrams?<AIDiagramGallery onClose={()=>setDiagrams(false)}/>:null}
 </main>;
}
