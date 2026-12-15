import {useId,useLayoutEffect,useRef,useState,type PointerEvent} from 'react';
import {ArrowUp,ArrowDown,ChevronRight,CloudOff,Feather,Flag,Hourglass,Pin,Plus,Search,Sparkle,Trophy,UserRound,Users,X} from 'lucide-react';
import {TALES,type TaleId,type TalePreset} from '../../game/presets';
import {questName,chapter,matchingQuests,questStatus,shelfFor,shelves,type Shelf,type Refinement,type questLibrary} from './quest-library';
import Modal from './Modal';
import type {SavedAdventure,SavedHero} from '../../game/library';
import type {GameState} from '../../game/types';
import {rosterHero} from '../../game/party';
import {HEROES,HERO_ART_RATIO} from '../../game/presets';
import {PresenceMark} from './Presence';
import {Portrait} from './RealmKit';
import {CUSTOM_FACE,customHeroArt} from './hero-figure';
import {usePaintedFigure} from './painted-portrait';
import {useWorldScene} from './world-art-view';
import {WorldImage} from './WorldInk';
// The saved painting and palette take precedence over the three local landscapes.
// Reading a save never starts a new painting or connects to a room.
export function QuestScene({game,board,biome:region}:{game?:SavedAdventure;board?:GameState;biome?:SavedAdventure["biome"]}){
 const biome=region??game?.biome??board?.options.biome??'ruins';
 const story=board?.options.creation?.story;
 const art=useWorldScene(story,biome,'backdrop');
 const src=art.painted?art.src:'/art/title/'+(biome==='ruins'?'castle':biome)+'.webp';
 return <WorldImage className="quest-scene" src={src} story={story} painted={art.painted} alt="" draggable={false}/>;
}

export function SavedFace({member}:{member:SavedHero}){
 const painting=usePaintedFigure(member.portrait);
 const preset=member.custom?undefined:member.heroId?HEROES.find(h=>h.id===member.heroId):rosterHero(member);
 const figure=painting??preset;
 return <span className="recent-face" title={member.name+' · '+(member.you?'You':member.bot?'Bot':member.presence??'Player')}>
  <Portrait art={figure?.art??customHeroArt(member)} face={figure?.face??CUSTOM_FACE} ratio={HERO_ART_RATIO} width={32} height={32} scale={1.6}/>
  <PresenceMark status={member.bot?'Bot':member.presence}/>
 </span>;
}

function player(g:SavedAdventure){return g.party?.find(p=>p.you)??g.party?.find(p=>p.name===g.heroName)}
export function PartyFaces({game:g}:{game:SavedAdventure}){
 const members=[...g.party??[]].sort((a,b)=>Number(!!b.you)-Number(!!a.you)||Number(a.bot)-Number(b.bot));
 return <span className="recent-party" aria-hidden="true">{members.slice(0,3).map((member,i)=><SavedFace key={i} member={member}/>)}</span>;
}

function tilt(e:PointerEvent<HTMLButtonElement>){
 if(e.pointerType!=='mouse'||document.documentElement.dataset.motion!=='full')return;
 const button=e.currentTarget,b=button.getBoundingClientRect();
 const x=(e.clientX-b.left)/b.width-.5,y=(e.clientY-b.top)/b.height-.5;
 button.style.setProperty('--lean',x*9+'deg');
 button.style.setProperty('--pitch',-y*7+'deg');
 button.style.setProperty('--drift',-x*10+'px');
}

function QuestCard({game:g,board,selected,disabled,onPick,onDetails}:{
 game:SavedAdventure;board?:GameState;selected:boolean;disabled:boolean;onPick:(id:string)=>void;onDetails:(id:string)=>void;
}){
 const me=player(g),status=questStatus(g),turn=status==='Your turn';
 const Badge=g.archived?Flag:g.status==='unavailable'?CloudOff:g.status==='victory'?Trophy:g.status==='defeat'?Flag:g.status==='lobby'?Users:turn?Sparkle:g.kind==='solo'?UserRound:Hourglass;
 const label=g.archived?'Archived':status;
 const stamp=new Date(g.updatedAt);
 return <button type="button" className="recent-card" aria-haspopup="dialog" data-selected={selected} data-save={g.id}
   disabled={disabled} onPointerMove={tilt} onClick={()=>{if(shelfFor(g)==='In progress')onPick(g.id);onDetails(g.id)}}>
  <span className="recent-land"><QuestScene game={g} board={board}/></span>
  <span className="recent-status" data-turn={!g.archived&&turn}><Badge size={14}/><span>{label}</span></span>
  {g.pinned?<span className="quest-pin" role="img" aria-label="Pinned"><Pin size={15}/></span>:null}
  <span className="recent-info">
   <strong>{questName(g)}</strong>
   <span className="quest-meta">{me?<SavedFace member={me}/>:null}<span>{g.heroName}</span>
    {g.status==='playing'?<span>{chapter(g,true)}</span>:<time dateTime={stamp.toISOString()}>{stamp.toLocaleDateString(undefined,{month:'short',day:'numeric'})}</time>}
   </span>
  </span>
 </button>;
}

function StarterTales({disabled,onQuick,onCustom}:{disabled:boolean;onQuick:(tale:TaleId)=>void;onCustom:()=>void}){
 const [starter,setStarter]=useState<TalePreset>();
 return <section className="starter-tales" aria-label="Starter tales">
  <div className="quest-heading"><h2>Start a new tale</h2><button type="button" onClick={onCustom} disabled={disabled}><Feather size={17}/>Create a world</button></div>
  <div className="quest-shelf">{TALES.map(t=><button key={t.id} className="recent-card starter-card" type="button" disabled={disabled} onPointerMove={tilt} aria-haspopup="dialog" onClick={()=>setStarter(t)}>
   <span className="recent-land"><QuestScene biome={t.biome}/></span>
   <span className="recent-info"><strong>{t.title}</strong><span className="quest-meta">{t.region}<Plus size={17}/></span></span>
  </button>)}
   <button type="button" className="custom-starter" onClick={onCustom} disabled={disabled}><Feather size={23}/>Create a world</button>
  </div>
  {starter?<Modal title={starter.title} className="game-menu tale-preview" onClose={()=>setStarter(undefined)}>
   <div className="tale-copy"><QuestScene biome={starter.biome}/><strong>{starter.region} · {starter.chapters} chapters</strong>
    <p>{starter.premise}</p><button type="button" className="camp-gold" disabled={disabled} onClick={()=>onQuick(starter.id)}>Choose hero <ChevronRight size={16}/></button>
   </div>
  </Modal>:null}
 </section>;
}

interface ShelfProps{
 library:ReturnType<typeof questLibrary>;boards:ReadonlyMap<string,GameState>;selected?:SavedAdventure;disabled:boolean;
 browsing:boolean;initialId?:string|null;onBrowse:()=>void;onTop:()=>void;onPick:(id:string)=>void;onDetails:(id:string)=>void;
 onQuick:(tale:TaleId)=>void;onCustom:()=>void;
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
 const empty=refine==='turn'?'No parties are waiting for your turn.':refine==='pinned'?'No pinned quests here. Pin a quest from its details.':shelf==='Archived'?'Archived adventures will appear here.':shelf==='Finished'?'Finished quests and replays will appear here.':'No adventures in progress.';
 return <section className="recent-quests" aria-label="Saved adventures">
  {showHeader?<div className="quest-bar" ref={bar} data-browsing={browsing}>
   {searching?<div className="quest-tools">
    <Search size={19}/><input type="search" aria-label="Search saved adventures" placeholder="Quest, hero or party code" value={search}
     onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();if(search)setSearch('');else toggleSearch()}}}/>
    <span role="status">{list.length}</span><button type="button" aria-label="Close search" onClick={toggleSearch}><X size={18}/></button>
   </div>:active?<div className="quest-tools">
    <div className="quest-tabs" role="tablist" aria-label="Quest status">
     {shelves.map((f,i)=><button type="button" role="tab" aria-selected={f===shelf} key={f} id={panel+i} aria-controls={panel} tabIndex={f===shelf?0:-1} onClick={()=>changeShelf(f)}
      onKeyDown={e=>{
       const keys=['ArrowLeft','ArrowRight','Home','End'];if(!keys.includes(e.key))return;
       e.preventDefault();
       const next=e.key==='Home'?0:e.key==='End'?shelves.length-1:(i+(e.key==='ArrowRight'?1:-1)+shelves.length)%shelves.length;
       changeShelf(shelves[next]);bar.current?.querySelectorAll<HTMLButtonElement>('[role=tab]')[next]?.focus({preventScroll:true});
      }}>{f} <span>{groups[f].length}</span></button>)}
    </div>
    <button type="button" className="quest-search" aria-label="Search saved adventures" onClick={toggleSearch}><Search size={18}/></button>
    <button type="button" aria-label="Back to camp" className="quest-top" onClick={onTop}><span>Camp</span><ArrowUp size={17}/></button>
   </div>:<div className="quest-heading"><h2>{groups['In progress'].length?'Recent quests':'Saved adventures'}</h2>
    <button type="button" onClick={()=>{focusTab.current=true;onBrowse()}}>Browse all <ArrowDown size={17}/></button>
   </div>}
  </div>:null}
  {sorted.length?<div id={panel} role={active&&!searching?'tabpanel':undefined} aria-labelledby={active&&!searching?panel+shelves.indexOf(shelf):undefined}>
   {active&&!searching&&(groups[shelf].some(g=>g.pinned)||shelf==='In progress'&&groups[shelf].some(g=>g.kind==='online'&&g.yourTurn)||refine!=='all')?
    <div className="quest-refine">{(['all','pinned','turn'] as const).map(f=>f==='turn'&&shelf!=='In progress'?null:
     <button key={f} type="button" aria-pressed={refine===f} onClick={()=>{setRefine(f);onBrowse()}}>{f==='turn'?<><Sparkle size={14}/>Your turn</>:f==='pinned'?<><Pin size={14}/>Pinned</>:'All'}</button>)}</div>:null}
   {list.length?<div className="quest-shelf">{list.map(g=><QuestCard key={g.id} game={g} board={boards.get(g.id)} selected={selected?.id===g.id} disabled={disabled} onPick={onPick} onDetails={onDetails}/>)}</div>
    :<p className="quest-empty" role="status">{searching?'No matching saved adventures.':empty}</p>}
   {showStarters&&groups.Unavailable.length&&refine==='all'?<details className="quest-unavailable">
    <summary>Unavailable parties ({groups.Unavailable.length})</summary>
    {groups.Unavailable.map(g=><button type="button" key={g.id} disabled={disabled} onClick={()=>onDetails(g.id)} aria-haspopup="dialog">{questName(g)} <span>Last saved state</span><ChevronRight size={16}/></button>)}
   </details>:null}
  </div>:null}
  {showStarters?<StarterTales disabled={disabled} onQuick={onQuick} onCustom={onCustom}/>:null}
  <footer className="quest-footer"><span>Saved on this device</span><button type="button" onClick={onTop}>Return to top <ArrowUp size={16}/></button></footer>
 </section>;
}
