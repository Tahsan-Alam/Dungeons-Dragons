import {useId,useLayoutEffect,useRef,useState,type PointerEvent} from 'react';
import {ArrowUp,ArrowDown,SlidersHorizontal,ChevronLeft,ChevronRight,CloudOff,Feather,Flag,Hourglass,Pin,Plus,Search,Sparkle,Trophy,UserRound,Users,X} from 'lucide-react';
import {STARTER_PAGES} from '../../game/starter-tales';
import type {StoryBlueprint} from '../../game/creation';
import {questName,questParty,chapter,matchingQuests,questStatus,shelfFor,shelves,type Shelf,type Refinement,type questLibrary} from './quest-library';
import Modal from './Modal';
import type {SavedAdventure} from '../../game/library';
import type {GameState} from '../../game/types';
import {SavedFace} from './SavedParty';
import {QuestScene} from './QuestScene';

// offsetX/Y belong to the stationary button. Its moving face never receives
// pointer events, so the coordinates and hit area don't follow the tilt.
function tilt(e:PointerEvent<HTMLButtonElement>){
 if(e.pointerType!=='mouse'||document.documentElement.dataset.motion!=='full')return;
 const button=e.currentTarget;
 const x=e.nativeEvent.offsetX/button.clientWidth-.5,y=e.nativeEvent.offsetY/button.clientHeight-.5;
 button.style.setProperty('--lean',x*8+'deg');
 button.style.setProperty('--pitch',-y*6+'deg');
 button.style.setProperty('--drift',-x*12+'px');
}

function QuestCard({game:g,board,selected,disabled,onPick,onDetails}:{
 game:SavedAdventure;board?:GameState;selected:boolean;disabled:boolean;onPick:(id:string)=>void;onDetails:(id:string)=>void;
}){
 const [me,...others]=questParty(g),status=questStatus(g),turn=status==='Your turn';
 const Badge=g.archived?Flag:g.status==='unavailable'?CloudOff:g.status==='victory'?Trophy:g.status==='defeat'?Flag:g.status==='lobby'?Users:turn?Sparkle:g.kind==='solo'?UserRound:Hourglass;
 const label=g.archived?'Archived':status;
 const stamp=new Date(g.updatedAt);
 return <button type="button" className="recent-card" data-tooltip="none" aria-haspopup="dialog" data-selected={selected} data-save={g.id}
   disabled={disabled} onPointerMove={tilt} onClick={()=>{if(shelfFor(g)==='In progress')onPick(g.id);onDetails(g.id)}}>
  <span className="quest-face">
   <span className="recent-land"><QuestScene game={g} board={board}/></span>
   <span className="recent-status" data-turn={!g.archived&&turn}><Badge size={14}/><span>{label}</span></span>
   {g.pinned?<span className="quest-pin" role="img" aria-label="Pinned"><Pin size={15}/></span>:null}
   <span className="recent-info">
    <strong>{questName(g)}</strong>
    <span className="quest-meta"><SavedFace member={me}/><span><span className="sr-only">Your hero, </span>{me.name}</span>
     {others.length?<span className="sr-only">Party of {others.length+1}</span>:null}
     {g.status==='playing'?<span>{chapter(g,true)}</span>:<time dateTime={stamp.toISOString()}>{stamp.toLocaleDateString(undefined,{month:'short',day:'numeric'})}</time>}
    </span>
   </span>
  </span>
 </button>;
}

function StarterTales({games,disabled,onQuick,onCustom}:{games:SavedAdventure[];disabled:boolean;onQuick:(tale:StoryBlueprint)=>void;onCustom:()=>void}){
 const [starter,setStarter]=useState<StoryBlueprint>();
 // Return to the next set after playing a starter. Never rotate under a reader.
 const [{page,direction},setPage]=useState(()=>{
  const recent=games.filter(g=>g.taleTitle).sort((a,b)=>b.updatedAt-a.updatedAt);
  for(const g of recent){
   const last=STARTER_PAGES.findIndex(set=>set.some(t=>t.title===g.taleTitle));
   if(last!==-1)return {page:(last+1)%STARTER_PAGES.length,direction:0};
  }
  return {page:0,direction:0};
 });
 const shelf=useRef<HTMLDivElement>(null);
 const touch=useRef<{x:number;y:number}|null>(null);
 const count=STARTER_PAGES.length;
 function turn(step:number){
  setPage(current=>({page:(current.page+step+count)%count,direction:step}));
 }
 const focusEdge=useRef(false);
 useLayoutEffect(()=>{
  if(!focusEdge.current)return;
  focusEdge.current=false;
  const cards=shelf.current?.querySelectorAll<HTMLButtonElement>('.starter-card');
  cards?.[direction>0?0:cards.length-1]?.focus();
 },[page,direction]);
 return <section className="starter-tales" data-direction={direction||undefined} aria-label="Starter tales" aria-roledescription="carousel"
  onKeyDown={e=>{
   if(e.altKey||e.ctrlKey||e.shiftKey||e.metaKey)return;
   const step=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;
   if(!step||!(e.target instanceof HTMLElement))return;
   const cards=shelf.current?.querySelectorAll('.starter-card');
   const edge=cards?.[step>0?cards.length-1:0];
   if(e.target!==edge&&!e.target.closest('.tale-pager'))return;
   e.preventDefault();focusEdge.current=e.target===edge;turn(step);
  }}>
  <div className="quest-heading"><h2>Start a new tale</h2>
   <button type="button" className="create-world" onClick={onCustom} disabled={disabled}><Feather size={17}/>Create a world</button>
   <div className="tale-pager">
    <button type="button" aria-label="Previous starter tales" onClick={()=>turn(-1)}><ChevronLeft size={20}/></button>
    <span className="tale-dots" aria-hidden="true">{STARTER_PAGES.map((_,i)=><span key={i} data-active={i===page}/>)}</span>
    <span className="sr-only" role="status">Page {page+1} of {count}. {STARTER_PAGES[page].map(t=>t.title).join(', ')}</span>
    <button type="button" aria-label="Next starter tales" onClick={()=>turn(1)}><ChevronRight size={20}/></button>
   </div>
  </div>
  <div ref={shelf} className="quest-shelf"
   onTouchStart={e=>{
    const first=e.touches[0];
    touch.current=e.touches.length===1?{x:first.clientX,y:first.clientY}:null;
   }}
   onTouchCancel={()=>{touch.current=null}}
   onTouchEnd={e=>{
    const start=touch.current;touch.current=null;
    if(!start)return;
    const end=e.changedTouches[0],dx=end.clientX-start.x,dy=end.clientY-start.y;
    if(Math.abs(dx)>Math.max(42,Math.abs(dy)*1.5))turn(dx<0?1:-1);
   }}>
   {STARTER_PAGES[page].map(t=><button key={t.title} className="recent-card starter-card" type="button" data-tooltip="none" disabled={disabled} onPointerMove={tilt} aria-haspopup="dialog" onClick={()=>setStarter(t)}>
    <span className="quest-face">
     <span className="recent-land"><QuestScene starter={t}/></span>
     <span className="recent-info"><strong>{t.title}</strong><span className="quest-meta">{t.world}<Plus size={17}/></span></span>
    </span>
   </button>)}
   <button type="button" className="custom-starter" onClick={onCustom} disabled={disabled}><Feather size={23}/>Create a world</button>
  </div>
  {starter?<Modal title={starter.title} className="game-menu tale-preview" onClose={()=>setStarter(undefined)}>
   <div className="tale-copy"><QuestScene starter={starter}/><strong>{starter.world} · {starter.locations.length} chapters</strong>
    <p>{starter.synopsis}</p><button type="button" className="camp-gold" disabled={disabled} onClick={()=>onQuick(starter)}>Choose hero <ChevronRight size={16}/></button>
   </div>
  </Modal>:null}
 </section>;
}

interface ShelfProps{
 library:ReturnType<typeof questLibrary>;boards:ReadonlyMap<string,GameState>;selected?:SavedAdventure;disabled:boolean;
 browsing:boolean;initialId?:string|null;onBrowse:()=>void;onTop:()=>void;onPick:(id:string)=>void;onDetails:(id:string)=>void;
 onQuick:(tale:StoryBlueprint)=>void;onCustom:()=>void;
}

export function RecentQuests({library,boards,selected,disabled,browsing,initialId,onBrowse,onTop,onPick,onDetails,onQuick,onCustom}:ShelfProps){
 const {groups,sorted}=library;
 const initial=sorted.find(g=>g.id===initialId);
 const initialGroup=initial?shelfFor(initial):null;
 const firstShelf=initialGroup&&initialGroup!=='Unavailable'?initialGroup:!groups['In progress'].length&&groups.Finished.length?'Finished':'In progress';
 const [filter,setFilter]=useState<Shelf>(firstShelf);
 const [refine,setRefine]=useState<Refinement>('all'),[search,setSearch]=useState<string|null>(null);
 const bar=useRef<HTMLDivElement>(null),panel=useId();
 const active=browsing&&sorted.length>0;
 const shelf=active?filter:'In progress';
 const list=matchingQuests(library,shelf,active?refine:'all',active?search:null);
 const searching=active&&search!==null;
 const showStarters=!searching&&shelf==='In progress';
 const showHeader=!!sorted.length;
 // Scrolling back to the painting always restores the same playable first row.
 const [wasBrowsing,setWasBrowsing]=useState(browsing);
 if(wasBrowsing!==browsing){
  setWasBrowsing(browsing);
  if(!browsing){setSearch(null);setRefine('all');setFilter('In progress')}
 }
 const focusTab=useRef(false);
 useLayoutEffect(()=>{
  if(active&&focusTab.current){
   bar.current?.querySelector<HTMLButtonElement>('[aria-selected=true]')?.focus({preventScroll:true});
   focusTab.current=false;
  }
 },[active]);
 const focusSearch=useRef(false);
 useLayoutEffect(()=>{
  if(!focusSearch.current)return;
  focusSearch.current=false;
  bar.current?.querySelector<HTMLElement>(searching?'input':'.quest-search')?.focus({preventScroll:true});
 },[searching]);
 function toggleSearch(){
  focusSearch.current=true;setSearch(searching?null:'');onBrowse();
 }
 function changeShelf(f:Shelf){
  setFilter(f);setRefine('all');onBrowse();
 }
 const canRefine=groups[shelf].some(g=>g.pinned||shelf==='In progress'&&g.kind==='online'&&g.yourTurn)||refine!=='all';
 const filters=shelf==='In progress'?['all','pinned','turn'] as const:['all','pinned'] as const;
 const labels={all:'All',pinned:'Pinned',turn:'Your turn'};
 function choose(f:Refinement){setRefine(f);onBrowse()}
 const empty=refine==='turn'?'No parties are waiting for your turn.':refine==='pinned'?'No pinned quests here. Pin a quest from its details.':shelf==='Archived'?'Archived adventures will appear here.':shelf==='Finished'?'Finished quests and replays will appear here.':'No adventures in progress.';
 return <section className="recent-quests" aria-label="Saved adventures">
  {showHeader?<div className="quest-bar" ref={bar} data-browsing={browsing}>
   <div className="quest-heading" inert={active}><h2>{groups['In progress'].length?'Recent quests':'Saved adventures'}</h2>
    <button type="button" onClick={()=>{focusTab.current=true;onBrowse()}}>Browse all <ArrowDown size={17}/></button>
   </div>
   {searching?<div className="quest-tools">
    <Search size={19}/><input type="search" aria-label="Search saved adventures" placeholder="Quest, hero or party code" value={search}
     onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();if(search)setSearch('');else toggleSearch()}}}/>
    <span role="status">{list.length}</span><button type="button" aria-label="Close search" onClick={toggleSearch}><X size={18}/></button>
   </div>:<div className="quest-tools" inert={!active}>
    <div className="quest-tabs" role="tablist" aria-label="Quest status">
     {shelves.map((f,i)=><button type="button" role="tab" aria-selected={f===shelf} key={f} id={panel+i} aria-controls={panel} tabIndex={f===shelf?0:-1} onClick={()=>changeShelf(f)}
      onKeyDown={e=>{
       const keys=['ArrowLeft','ArrowRight','Home','End'];if(!keys.includes(e.key))return;
       e.preventDefault();
       const next=e.key==='Home'?0:e.key==='End'?shelves.length-1:(i+(e.key==='ArrowRight'?1:-1)+shelves.length)%shelves.length;
       changeShelf(shelves[next]);bar.current?.querySelectorAll<HTMLButtonElement>('[role=tab]')[next]?.focus({preventScroll:true});
      }}>{f} <span>{groups[f].length}</span></button>)}
    </div>
    {canRefine?<div className="quest-refine">
     {filters.map(f=><button key={f} type="button" aria-pressed={refine===f} onClick={()=>choose(f)}>{f==='turn'?<Sparkle size={14}/>:f==='pinned'?<Pin size={14}/>:null}{labels[f]}</button>)}
     <label className="quest-filter" data-filtered={refine!=='all'}><SlidersHorizontal size={16}/>
      <select aria-label="Filter quests" value={refine} onChange={e=>choose(e.target.value as Refinement)}>
       {filters.map(f=><option key={f} value={f}>{labels[f]}</option>)}
      </select>
     </label>
    </div>:null}
    <button type="button" className="quest-search" aria-label="Search saved adventures" onClick={toggleSearch}><Search size={18}/></button>
    <button type="button" aria-label="Back to camp" className="quest-top" onClick={onTop}><span>Camp</span><ArrowUp size={17}/></button>
   </div>}
  </div>:null}
  {sorted.length?<div id={panel} role={active&&!searching?'tabpanel':undefined} aria-labelledby={active&&!searching?panel+shelves.indexOf(shelf):undefined}>
   {list.length?<div className="quest-shelf">{list.map(g=><QuestCard key={g.id} game={g} board={boards.get(g.id)} selected={selected?.id===g.id} disabled={disabled} onPick={onPick} onDetails={onDetails}/>)}</div>
    :<p className="quest-empty" role="status">{searching?'No matching saved adventures.':empty}</p>}
   {showStarters&&groups.Unavailable.length&&refine==='all'?<details className="quest-unavailable">
    <summary>Unavailable parties ({groups.Unavailable.length})</summary>
    {groups.Unavailable.map(g=><button type="button" key={g.id} disabled={disabled} onClick={()=>onDetails(g.id)} aria-haspopup="dialog">{questName(g)} <span>Last saved state</span><ChevronRight size={16}/></button>)}
   </details>:null}
  </div>:null}
  {showStarters?<StarterTales games={sorted} disabled={disabled} onQuick={onQuick} onCustom={onCustom}/>:null}
  <footer className="quest-footer"><span>Saved on this device</span><button type="button" onClick={onTop}>Return to top <ArrowUp size={16}/></button></footer>
 </section>;
}
