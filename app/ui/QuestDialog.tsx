'use client';

import {useState} from 'react';
import {Archive,ChevronDown,History,PenLine,Pin,Play,RotateCcw,Trash2} from 'lucide-react';
import type {SavedAdventure} from '../../game/library';
import {SCENE_FOR_BIOME,TALES} from '../../game/presets';
import {CLASS_INFO,HERO_COLORS,type GameState} from '../../game/types';
import AdventurePreview from './AdventurePreview';
import Modal from './Modal';
import {PartyFaces,SavedFace} from './RecentQuests';
import {QuestScene} from './QuestScene';
import {chapter,questName,questStatus} from './quest-library';
import {worldLight} from './world-light';
import './quest-dialog.css';

type Props={
 game:SavedAdventure;
 board?:GameState;
 disabled:boolean;
 onClose:()=>void;
 onResume:(id:string)=>void;
 onReplay:(id:string)=>void;
 onUpdate:(id:string,patch:{title?:string;pinned?:boolean;archived?:boolean})=>Promise<boolean>;
 onDelete:(id:string)=>Promise<boolean>;
};

function Party({game:g,board}:Pick<Props,'game'|'board'>){
 const me=g.party?.find(p=>p.you)??g.party?.find(p=>p.name===g.heroName)??{name:g.heroName,heroClass:g.heroClass,color:HERO_COLORS[0],bot:false,you:true};
 const others=g.party?.filter(p=>p!==me)??[];
 const player=board?.actors.find(a=>g.kind==='solo'?a.playerId==='you':!a.enemy&&!a.bot&&a.name===g.heroName);
 const summary=<>
  {g.party?.length?<PartyFaces game={g}/>:<SavedFace member={me}/>}
  <span><strong>{g.heroName}</strong> · {CLASS_INFO[g.heroClass].name}{player?' · '+player.hp+'/'+player.maxHp+' HP':''}</span>
 </>;
 if(!others.length)return <div className="qd-solo">{summary}</div>;
 return <details>
  <summary>{summary}<span className="sr-only">Party members ({others.length+1})</span><ChevronDown size={16}/></summary>
  <ul>{[me,...others].map((member,i)=><li className="quest-member" key={i}>
   <SavedFace member={member}/><span>{member.name}</span>
   <span>{member.you?'You':member.bot?'Bot':member.presence&&member.presence!=='Unknown'?member.presence:'Player'}</span>
  </li>)}</ul>
 </details>;
}

// The 2.5D board can include hundreds of props. Build it only when requested.
function BoardDetails({board,game:g}:{board:GameState;game:SavedAdventure}){
 const [expanded,setExpanded]=useState(false);
 const biome=g.biome??board.options.biome;
 const region=board.options.creation?.story.world||TALES.find(t=>t.biome===biome)?.region;
 const difficulty=board.options.difficulty??'adventurer';
 return <details data-light={worldLight(board)} onToggle={e=>setExpanded(e.currentTarget.open)}>
  <summary>Saved board<ChevronDown size={16}/></summary>
  {expanded?<AdventurePreview game={board} scene={SCENE_FOR_BIOME[biome].scene}/>:null}
  <p className="qd-meta">{[region,worldLight(board),board.options.rules==='classic'?'Classic':'Streamlined',board.tactics&&difficulty[0].toUpperCase()+difficulty.slice(1)].filter(Boolean).join(' · ')}</p>
  {board.objective&&board.status==='playing'?<p>{board.objective}</p>:null}
 </details>;
}

export default function QuestDialog({game:g,board,disabled,onClose,onResume,onReplay,onUpdate,onDelete}:Props){
 const [confirm,setConfirm]=useState<'rename'|'delete'|null>(null);
 const [title,setTitle]=useState('');
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState('');
 const busy=disabled||saving;
 const done=g.status==='victory'||g.status==='defeat';
 const name=questName(g);
 const date=new Date(g.updatedAt);
 const stage=done||g.status==='playing'?chapter(g):'';
 const resume=g.status==='lobby'?'Open party camp':g.kind==='online'&&!g.yourTurn?'Open quest':'Continue quest';

 function cancel(){setConfirm(null);setError('')}
 async function save(write:()=>Promise<boolean>,close=false){
  if(busy)return;
  setSaving(true);setError('');
  try{
   if(!await write()){setError('This change could not be saved. Please try again.');return}
   if(close)onClose();else setConfirm(null);
  }finally{setSaving(false)}
 }
 function launch(action:(id:string)=>void){
  if(busy)return;
  onClose();action(g.id);
 }
 const warning=error?<p role="alert">{error}</p>:null;

 return <>
  <Modal className="game-menu quest-details" title={name} onClose={onClose} dismissible={!saving}>
   <div className="qd-banner">
    <QuestScene game={g} board={board}/>
    <div>{[g.archived&&'Archived',questStatus(g),stage,g.round>0&&'Round '+g.round].filter(Boolean).join(' · ')}</div>
   </div>
   <div className="qd-body">
    <p className="qd-meta">{[g.roomCode&&'Party '+g.roomCode,g.status!=='lobby'&&g.sceneName,date.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})].filter(Boolean).join(' · ')}</p>
    {g.status==='unavailable'?<p>This party is unavailable. Only its last saved state is shown.</p>:g.lastLine?<p>{g.lastLine}</p>:null}
    <Party game={g} board={board}/>
    {board?<BoardDetails game={g} board={board}/>:null}
    {!confirm?warning:null}
    <div className="qd-actions">
     {g.archived?<button className="qd-main" disabled={busy} onClick={()=>void save(()=>onUpdate(g.id,{archived:false}),true)}><RotateCcw size={16}/>Restore</button>
      :g.status==='unavailable'?null:done?<button className="qd-main" disabled={busy} onClick={()=>launch(onReplay)}><History size={17}/>Watch replay</button>
      :<button className="qd-main" disabled={busy} onClick={()=>launch(onResume)}><Play size={15} fill="currentColor"/>{resume}</button>}
     {!g.archived&&g.status==='playing'?<button disabled={busy} onClick={()=>launch(onReplay)}><History size={16}/>Watch replay</button>:null}
    </div>
    <div className="qd-manage">
     <button disabled={busy} aria-pressed={g.pinned} onClick={()=>void save(()=>onUpdate(g.id,{pinned:!g.pinned}))}><Pin size={16}/>{g.pinned?'Unpin':'Pin'}</button>
     <button disabled={busy} onClick={()=>{setTitle(name);setError('');setConfirm('rename')}}><PenLine size={16}/>Rename</button>
     {!g.archived?<button disabled={busy} onClick={()=>void save(()=>onUpdate(g.id,{archived:true}),true)}><Archive size={16}/>Archive</button>:null}
     <button className="qd-delete" disabled={busy} onClick={()=>{setError('');setConfirm('delete')}}><Trash2 size={16}/>Delete</button>
    </div>
   </div>
  </Modal>
  {confirm?<Modal className="game-menu quest-confirm" title={confirm==='rename'?'Rename adventure':'Delete saved adventure?'} dismissible={!saving} onClose={cancel}>
   {confirm==='rename'?<form className="qd-body" onSubmit={e=>{e.preventDefault();if(title.trim())void save(()=>onUpdate(g.id,{title:title.trim()}))}}>
    <label>A new name for this tale<input autoFocus value={title} onChange={e=>setTitle(e.target.value)} maxLength={60} disabled={busy} required/></label>
    {warning}
    <div className="qd-actions"><button type="button" disabled={saving} onClick={cancel}>Cancel</button><button className="qd-main" disabled={busy||!title.trim()}>{saving?'Saving…':'Save'}</button></div>
   </form>:<div className="qd-body">
    <p>Delete <strong>{name}</strong> and its replay from this device? This cannot be undone.</p>
    {g.kind==='online'?<p>This removes your saved seat from this device. Other players can continue. Archive instead if you want to return later.</p>:null}
    {warning}
    <div className="qd-actions"><button disabled={saving} onClick={cancel}>Cancel</button><button className="qd-delete" disabled={busy} onClick={()=>void save(()=>onDelete(g.id),true)}>{saving?'Deleting…':'Delete adventure'}</button></div>
   </div>}
  </Modal>:null}
 </>;
}
