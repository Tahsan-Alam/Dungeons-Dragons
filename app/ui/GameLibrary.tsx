'use client';
import {useEffect,useId,useMemo,useState,useRef} from 'react';
import {ChevronLeft,Pin,PenLine,Archive,Trash2} from 'lucide-react';
import SaveMap from './SaveMap';
import {worldLight} from './world-light';
import './world-light.css';
import AdventurePreview from './AdventurePreview';
import {useMenuKeys} from './useMenuKeys';
import type {GameState} from '../../game/types';
import type {SavedAdventure} from '../../game/library';
import {CLASS_INFO,HERO_COLORS} from '../../game/types';
import {HEROES,HERO_ART_RATIO,SCENE_FOR_BIOME,TALES} from '../../game/presets';
import {PresenceMark} from './Presence';
import {usePaintedFigure} from './painted-portrait';
import {rosterHero} from '../../game/party';
import {Icon} from './Art';
import Modal from './Modal';
import {RealmButton,Portrait} from './RealmKit';
import {KeyHints} from './MenuKit';
import {CUSTOM_FACE,customHeroArt} from './hero-figure';
import './library.css';
import './journal.css';

type Filter='active'|'finished'|'archived';
type Props={boards:ReadonlyMap<string,GameState>;initialId?:string|null;games:SavedAdventure[];ready:boolean;busy:boolean;onOpen:(id:string)=>unknown;onReplay:(id:string)=>unknown;onUpdate:(id:string,patch:{title?:string;pinned?:boolean;archived?:boolean})=>Promise<boolean>;onDelete:(id:string)=>Promise<boolean>;
 onCamp:()=>void;onNew:(mode:'solo'|'online')=>void;onJoin:()=>void;onHelp:()=>void;onSettings:()=>void;disabled?:boolean};
const finished=(g:SavedAdventure)=>g.status==='victory'||g.status==='defeat';
const scenes=(g:SavedAdventure)=>SCENE_FOR_BIOME[g.biome??'woodland'];
const region=(g:SavedAdventure)=>TALES.find(tale=>tale.biome===(g.biome??'woodland'))?.region;
/** A renamed save keeps its own name; otherwise the journal shows the tale it follows. */
const named=(g:SavedAdventure)=>!g.title.startsWith(`${g.heroName} · `)||!g.taleTitle?g.title:g.taleTitle;
const when=(t:number)=>new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric'});
const today=(t:number)=>new Date(t).toDateString()===new Date().toDateString();
const day=(t:number)=>today(t)?'Today':when(t);
const ROMAN=['I','II','III','IV','V','VI','VII','VIII','IX','X'];
const SEARCH_FROM=8;
const yours=(g:SavedAdventure)=>g.status==='playing'&&(g.kind==='solo'||g.yourTurn);

/** Under the title: who you play and how far the tale has come. */
function whoLine(g:SavedAdventure){
 if(g.status==='lobby')return `${g.heroName} · At party camp`;
 if(g.status==='unavailable')return `${g.heroName} · Party unavailable`;
 if(g.status==='victory')return `${g.heroName} · Victory`;
 if(g.status==='defeat')return `${g.heroName} · Defeat`;
 return `${g.heroName} · Chapter ${ROMAN[g.scene]??g.scene+1}${g.chapters?` of ${ROMAN[g.chapters-1]??g.chapters}`:''}`;
}
/** At the slot's right: whose turn it is, or how it stands. */
function stateLine(g:SavedAdventure){
 if(finished(g))return 'Replay ready';
 if(g.status==='lobby')return g.kind==='online'?`Party ${g.roomCode}`:'At camp';
 if(g.status!=='playing')return '';
 return g.yourTurn?'':g.turnOf?`${g.turnOf}’s turn`:'Waiting for players';
}

/** The waymarks along the road: lit up to the chapter you are on. */
function Road({g,big=false}:{g:SavedAdventure;big?:boolean}){
 const total=g.chapters??0;if(!total||g.status==='lobby'||g.status==='unavailable')return null;
 const reached=g.status==='victory'?total:g.scene;
 if(big)return <span className="adv-bigroad" role="img" aria-label={g.status==='victory'?(total===1?'Chapter complete':`All ${total} chapters complete`):`Chapter ${g.scene+1} of ${total}`}>{Array.from({length:total},(_,i)=><span key={i} className="adv-stop-wrap">{i?<i className={i<=reached?'lit':''}/>:null}<span className={`adv-stop${i<reached?' done':''}${i===reached&&g.status==='playing'?' here':''}`}>{ROMAN[i]??i+1}</span></span>)}</span>;
 return <span className="adv-road" aria-hidden="true">{Array.from({length:total},(_,i)=><span key={i}>{i?<i className={i<=reached?'lit':''}/>:null}<b className={i<reached||(i===reached&&g.status==='playing')?'lit':''}/></span>)}</span>;
}

const tabs:Filter[]=['active','finished','archived'];
const action=(g:SavedAdventure)=>g.archived?'Restore':finished(g)?'Watch replay':g.status==='lobby'?'Open party camp':g.status==='unavailable'?'':g.kind==='online'&&!g.yourTurn?'Open':'Continue';

export default function GameLibrary({boards,initialId,games,ready,busy,onOpen,onReplay,onUpdate,onDelete,onCamp,onNew,onJoin,onHelp,onSettings,disabled=false}:Props){
 const[filter,setFilter]=useState<Filter>(()=>{
  const initial=games.find(g=>g.id===initialId);
  if(initial?.archived)return 'archived';
  if(initial)return finished(initial)?'finished':'active';
  const visible=games.filter(g=>!g.archived);
  return visible.length&&visible.every(finished)?'finished':'active';
 }),[search,setSearch]=useState(''),[edit,setEdit]=useState<SavedAdventure|null>(null),[title,setTitle]=useState(''),[remove,setRemove]=useState<SavedAdventure|null>(null),[saving,setSaving]=useState(false),[notice,setNotice]=useState(''),[picked,setPicked]=useState<Partial<Record<Filter,string>>>({});
 const panelId=useId(),list=useRef<HTMLDivElement>(null);
 function pick(id:string){setPicked(current=>({...current,[filter]:id}))}
 const filtered=useMemo(()=>games.filter(g=>(filter==='archived'?g.archived:!g.archived&&(filter==='finished'?finished(g):!finished(g)))&&`${g.title} ${g.heroName} ${g.taleTitle??''} ${g.roomCode||''}`.toLowerCase().includes(search.trim().toLowerCase())).sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.updatedAt-a.updatedAt),[games,filter,search]);
 const counts={active:games.filter(g=>!g.archived&&!finished(g)).length,finished:games.filter(g=>!g.archived&&finished(g)).length,archived:games.filter(g=>g.archived).length};
 const selected=filtered.find(g=>g.id===(picked[filter]??initialId))??filtered[0];

 const dialogOpen=!!edit||!!remove;
 async function update(id:string,patch:{pinned?:boolean;archived?:boolean}){setSaving(true);try{await onUpdate(id,patch);}finally{setSaving(false)}}
 function primary(g:SavedAdventure){if(disabled||busy||saving||!ready)return;if(g.archived)void update(g.id,{archived:false});else if(finished(g))onReplay(g.id);else if(g.status!=='unavailable')onOpen(g.id)}
 useEffect(()=>{
  list.current?.querySelector('[aria-checked=true]')?.scrollIntoView({block:'nearest'});
 },[selected?.id,selected?.pinned,filter]);
 const root=useMenuKeys((event,screen,target)=>{
  if(dialogOpen)return;
  const {key}=event,role=target.getAttribute('role'),tab=role==='tab';
  const edge=key==='Home'||key==='End';
  if(key==='Escape'){event.preventDefault();onCamp();return}
  if(key==='ArrowLeft'||key==='ArrowRight'||(tab&&edge)){
   event.preventDefault();
   const index=edge?(key==='Home'?0:tabs.length-1):(tabs.indexOf(filter)+(key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
   setFilter(tabs[index]);
   screen.querySelectorAll<HTMLButtonElement>('[role=tab]')[index]?.focus();
   return;
  }
  if(key==='Enter'||key===' '){
   if(target!==document.body&&!tab&&role!=='radio')return;
   if(tab&&key===' ')return;
   event.preventDefault();
   if(selected&&!event.repeat)primary(selected);
   return;
  }
  if(!selected||(!edge&&key!=='ArrowDown'&&key!=='ArrowUp'))return;
  event.preventDefault();
  const index=filtered.indexOf(selected);
  const next=edge?(key==='Home'?0:filtered.length-1):Math.min(filtered.length-1,Math.max(0,index+(key==='ArrowDown'?1:-1)));
  pick(filtered[next].id);
  list.current?.querySelectorAll<HTMLElement>('[role=radio]')[next]?.focus({preventScroll:true});
 });
 const details=selected?<Details key={selected.id} g={selected} game={boards.get(selected.id)} busy={busy||saving||disabled} onPrimary={()=>primary(selected)} onReplay={()=>onReplay(selected.id)} onPin={()=>void update(selected.id,{pinned:!selected.pinned})}
  onRename={()=>{setEdit(selected);setTitle(selected.title)}} onArchive={()=>void update(selected.id,{archived:true})} onDelete={()=>setRemove(selected)}/>:null;

 return <section ref={root} className="adventures" aria-label="Saved adventures">
  <header className="adv-top">
   <button type="button" className="adv-back" aria-label="Back to camp" onClick={onCamp}><ChevronLeft size={18}/>Back<span> to camp</span></button>
   <h1>Adventures</h1>
   <div className="adv-corner"><button type="button" className="adv-word" aria-label="Guide" onClick={onHelp}><Icon name="book" size={18}/><span>Guide</span></button><button type="button" className="adv-word" aria-label="Settings" onClick={onSettings}><Icon name="gear" size={18}/><span>Settings</span></button></div>
  </header>
  <div className="adv-page">
   <div className="adv-left">
    <div className="adv-tabs" role="tablist" aria-label="Adventure list">
     {tabs.map(f=><button key={f} type="button" role="tab" id={`${panelId}-${f}`} aria-controls={panelId} tabIndex={filter===f?0:-1} aria-selected={filter===f} onClick={()=>setFilter(f)}>{f==='active'?'In progress':f==='finished'?'Finished':'Archived'}{counts[f]?<b>{counts[f]}</b>:null}</button>)}
    </div>
    {games.length>=SEARCH_FROM||search?<label className="adv-search"><span className="sr-only">Search adventures</span><input type="search" value={search} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();if(search)setSearch('');else e.currentTarget.blur()}}} onChange={e=>setSearch(e.target.value)} placeholder="Find an adventure"/></label>:null}
    <div ref={list} id={panelId} role="tabpanel" aria-labelledby={`${panelId}-${filter}`} className="adv-slots-wrap">
     {!ready?<p className="adv-empty" role="status">Opening the journal…</p>
      :!filtered.length?<p className="adv-empty">{search?'No adventure by that name.':filter==='archived'?'Nothing archived.':filter==='finished'?'No tale finished yet.':'No adventure under way.'}</p>
      :<div className="adv-slots" role="radiogroup" aria-label="Saved adventures">{filtered.map(g=>{const on=g.id===selected?.id,state=stateLine(g),board=boards.get(g.id);return <div key={g.id} className={`adv-slot${on?' on':''}`}>
       <div role="radio" aria-checked={on} tabIndex={on?0:-1} className="adv-slot-face" onClick={()=>pick(g.id)} onDoubleClick={()=>{if(!busy)primary(g)}}>
        {board?<SaveMap game={board} id={g.id}/>:<img src={scenes(g).thumb} alt="" className="adv-thumb"/>}
        <span className="adv-slot-text"><strong>{named(g)}</strong><span>{whoLine(g)}</span><Road g={g}/></span>
        <span className="adv-state">{yours(g)?<span className="adv-turn">Your turn</span>:state?<span>{state}</span>:null}<span>{day(g.updatedAt)}</span></span>
        {g.pinned?<span className="adv-ribbon" aria-label="Pinned" role="img"/>:null}
       </div>
      </div>})}</div>}
    </div>
   </div>
   {details??<div className="adv-blank"><img src={SCENE_FOR_BIOME.woodland.scene} alt=""/><p>{!ready?'Opening the journal…':search?'Try another title, hero or party code.':filter==='archived'?'Archive a quest to set it aside without losing progress.':filter==='finished'?'Completed adventures and their replays will appear here.':'Start a quest to write the first page of your journal.'}</p></div>}
   {filter==='active'&&!search&&ready?<div className="adv-newslot">
      <span className="adv-plus" aria-hidden="true">+</span>
      <div><button type="button" className="adv-new" disabled={disabled} onClick={()=>onNew('solo')}>Begin a new quest</button>
       <p>or <button type="button" disabled={disabled} onClick={()=>onNew('online')}>gather a party</button> · <button type="button" disabled={disabled} onClick={onJoin}>join a party</button></p></div>
     </div>:null}
  </div>
  <div className="adv-foot"><KeyHints hints={[[['←','→'],'Tabs'],[['↑','↓'],'Choose'],...(selected&&action(selected)?[[['Enter'],action(selected)] as [string[],string]]:[]),[['Esc'],'Camp']]}/>
   <span className="adv-kept" title="Online parties end after 30 days without a visit or a move.">Saved on this device</span>
  </div>
  {notice?<p className="library-notice adv-notice" role="status">{notice}<button onClick={()=>setNotice('')} aria-label="Dismiss notification"><Icon name="close" size={14}/></button></p>:null}
  {edit?<Modal title="Rename adventure" className="game-menu parchment-note" dismissible={!saving} onClose={()=>{if(!saving)setEdit(null)}}><form className="library-dialog" onSubmit={async e=>{e.preventDefault();if(!title.trim()||saving)return;setSaving(true);try{if(await onUpdate(edit.id,{title:title.trim()}))setEdit(null)}finally{setSaving(false)}}}><label className="field">A new name for this tale<input autoFocus value={title} onChange={e=>setTitle(e.target.value)} maxLength={60} required/></label><div className="dialog-actions"><button type="button" className="button paper" disabled={saving} onClick={()=>setEdit(null)}>Cancel</button><button className="button primary" disabled={saving||!title.trim()}>{saving?'Saving…':'Save'}</button></div></form></Modal>:null}
  {remove?<Modal title="Delete saved adventure?" className="game-menu parchment-note" dismissible={!saving} onClose={()=>{if(!saving)setRemove(null)}}><div className="library-dialog"><p>Delete <strong>{remove.title}</strong> and its replay from this device? This cannot be undone.</p>{remove.kind==='online'?<p>This removes your saved seat from this device. Other players can continue. Archive instead if you want to return later.</p>:null}<div className="dialog-actions"><button className="button paper" disabled={saving} onClick={()=>setRemove(null)}>Cancel</button><button className="button danger" disabled={saving} onClick={async()=>{setSaving(true);try{if(await onDelete(remove.id)){setRemove(null);setNotice('Saved adventure deleted.')}}finally{setSaving(false)}}}>{saving?'Deleting…':'Delete adventure'}</button></div></div></Modal>:null}
 </section>;
}

type DetailsProps={g:SavedAdventure;busy:boolean;game?:GameState;onPrimary:()=>void;onReplay:()=>void;onPin:()=>void;onRename:()=>void;onArchive:()=>void;onDelete:()=>void};
function Details({g,busy,game,onPrimary,onReplay,onPin,onRename,onArchive,onDelete}:DetailsProps){
 const me=g.party?.find(p=>p.you);
 const painted=usePaintedFigure(me?.portrait);
 const hero=painted??(me?.custom?undefined:me?rosterHero(me):HEROES.find(h=>h.name===g.heroName&&h.profile.heroClass===g.heroClass)),done=finished(g),where=region(g);
 const label=action(g);
 const player=game?.actors.find(a=>g.kind==='solo'?a.playerId==='you':!a.enemy&&!a.bot&&a.name===g.heroName);
 const difficulty=game?.options.difficulty??'adventurer';
 const main=g.status==='unavailable'&&!g.archived?null:<RealmButton variant={g.archived||(g.kind==='online'&&!g.yourTurn&&g.status==='playing')?'secondary':'primary'}  disabled={busy} onClick={onPrimary}>{label}{label==='Continue'||label==='Watch replay'||label==='Open party camp'?<span aria-hidden="true">›</span>:null}</RealmButton>;
 return <article className="adv-tale" data-light={game&&worldLight(game)} aria-label={named(g)}>
  <div className="adv-scroll">
  <AdventurePreview game={game} scene={scenes(g).scene}/>
  <div className="adv-summary">
   <p className="adv-where">{game?<span className="adv-hour">{worldLight(game)} · </span>:null}{[g.kind==='online'?'Party '+g.roomCode:'Solo',where,game?(game.options.rules==='classic'?'Classic':'Streamlined'):null,game?.tactics?difficulty[0].toUpperCase()+difficulty.slice(1):null].filter(Boolean).join(' · ')}</p>
   <h2>{named(g)}</h2>
   {g.status==='unavailable'?<p className="adv-place">This party is unavailable. Only its last saved state is shown.</p>:game?<p className="adv-place">{g.sceneName}{g.status==='playing'?' · '+(yours(g)?'Your turn':stateLine(g)):''}</p>:null}
   {game?.objective&&!done?<p className="adv-objective">{game.objective}</p>:null}
  <div className="adv-party">
   <div className="adv-hero"><Portrait art={hero?.art??customHeroArt(me??{name:g.heroName,heroClass:g.heroClass,color:HERO_COLORS[0]})} face={hero?.face??CUSTOM_FACE} ratio={HERO_ART_RATIO} width={56} height={64} scale={1.6} className="adv-portrait"/>
    <div><span className="adv-label">Playing as</span><strong>{g.heroName}</strong><span>{CLASS_INFO[g.heroClass].name}{player?` · ${player.hp}/${player.maxHp} HP`:''}</span></div></div>
   <div className="adv-onroad">
    {done?<span className={`adv-result ${g.status}`}>{g.status==='victory'?'Victory':'Defeat'}</span>:<span className="adv-label">{g.status==='lobby'?'At party camp':g.status==='unavailable'?'Last recorded':`Chapter ${g.scene+1}${g.chapters?' of '+g.chapters:''}`}</span>}
    <Road g={g} big/>
    <span className="adv-when">{g.status==='playing'?`Round ${g.round} · `:''}<time dateTime={new Date(g.updatedAt).toISOString()}>{done?'finished':'played'} {today(g.updatedAt)?'today':when(g.updatedAt)}</time></span>
   </div>
  </div>
  {g.kind==='online'&&g.party?.length?<details className="adv-roster" key={g.id}>
   <summary>Party members ({g.party.length})</summary>
   <ul>{g.party.map((p,i)=><li key={i}><span className="presence-face"><PresenceMark status={p.bot?'Bot':p.presence}/></span>
    <span>{p.name}{p.you?' (you)':''}</span><span>{p.bot?'Bot':p.presence??'Player'}</span></li>)}</ul>
  </details>:null}
  {g.lastLine&&!done?<details className="adv-story"><summary>Last journal entry</summary><p className="adv-line">“{g.lastLine}”</p></details>:null}
  </div>
  </div>
  <div className="adv-controls">
  <div className="adv-acts">{main}{!done&&g.status==='playing'&&!g.archived?<RealmButton disabled={busy} onClick={onReplay}>Watch replay</RealmButton>:null}</div>
  <div className="adv-small">
   <button type="button" disabled={busy} aria-pressed={g.pinned} onClick={onPin}><Pin size={15}/>{g.pinned?'Unpin':'Pin'}</button>
   <button type="button" disabled={busy} onClick={onRename}><PenLine size={15}/>Rename</button>
   {!g.archived?<button type="button" disabled={busy} onClick={onArchive}><Archive size={15}/>Archive</button>:null}
   <button type="button" className="danger" disabled={busy} onClick={onDelete}><Trash2 size={15}/>Delete</button>
  </div>
  </div>
 </article>;
}
