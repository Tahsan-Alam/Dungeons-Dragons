'use client';
import {useRef,useState} from 'react';
import {Check,Trash2,Shuffle} from 'lucide-react';
import {GUIDES,GUIDE_GROUPS,type Guise} from '../../game/creator-rolls';
import {GAME_MASTER_PERSONALITIES,gameMasterProfile,type GameMasterPersonality} from '../../game/game-master';
import {GUIDE_LIMIT,type GuideEntry,type SavedGuide} from '../../game/saved-guides';
import Modal from './Modal';
import {GuideImage} from './GameMasterArt';
import './guide-picker.css';

export const presets=Object.entries(GUIDE_GROUPS).flatMap(([mood,group])=>group.map((guise:Guise):GuideEntry=>({
 id:guise,name:GUIDES[guise][0],guise,personality:mood as GameMasterPersonality,prompt:'',
})));
export default function GuidePicker({guides,onPick,onRandom,onDelete,onClose,error}:{
 guides:GuideEntry[];onPick:(g:SavedGuide)=>void;onRandom:()=>void;onDelete:(ids:Set<string>)=>boolean;onClose:()=>void;error:string;
}){
 const [saved,setSaved]=useState(guides.length>0),[manage,setManage]=useState(false),[confirm,setConfirm]=useState(false);
 const [query,setQuery]=useState(''),[selection,setSelection]=useState(new Set<string>());
 const drag=useRef<boolean|null>(null),mousePick=useRef('');
 const entries=saved?guides:presets;
 const shown=entries.filter(g=>[g.name,g.personality,g.temperament,g.prompt,GUIDES[g.guise][1]].join(' ').toLowerCase().includes(query.toLowerCase().trim()));
 function reset(){setSelection(new Set());setManage(false);setConfirm(false);setQuery('');drag.current=null}
 function mark(id:string,add:boolean){
  setSelection(current=>{const next=new Set(current);if(add)next.add(id);else next.delete(id);return next});
 }
 const count=selection.size;
 return <Modal title="Choose a Game Master" className="realm guide-picker" wide onClose={onClose}>
  <div className="guide-shelf">
   <div className="guide-bar">
    <div role="group" aria-label="Collection">
     <button type="button" aria-pressed={!saved} onClick={()=>{reset();setSaved(false)}}>Presets · {presets.length}</button>
     <button type="button" aria-pressed={saved} onClick={()=>{reset();setSaved(true)}}>Saved · {guides.length}</button>
    </div>
    {!saved?<button type="button" onClick={onRandom}><Shuffle size={16}/>Random preset</button>
     :guides.length?<button type="button" onClick={()=>{reset();setManage(!manage)}}>{manage?'Done':'Manage'}</button>:null}
   </div>
   {error?<p role="alert">{error}</p>:null}
   {confirm?<div className="guide-confirm" role="alert">
    <strong>Delete {count===1?'this Game Master':count+' Game Masters'}?</strong>
    <p>This clears the selection from this device’s collection. Current drafts, adventures and presets stay intact.</p>
    <div className="guide-bar"><button type="button" autoFocus onClick={()=>setConfirm(false)}>Cancel</button>
    <button className="guide-danger" type="button" onClick={()=>{if(onDelete(selection))reset();else setConfirm(false)}}>Confirm deletion</button></div>
   </div>:<>
    {entries.length?<input type="search" placeholder="Search by name or personality" aria-label="Search Game Masters" value={query}
     onChange={e=>{setQuery(e.target.value);setSelection(new Set())}}/>:null}
    {manage?<div className="guide-manage">
     <p>Click or drag across portraits to select them.</p>
     <div className="guide-bar">
      <button type="button" disabled={!shown.length} onClick={()=>setSelection(new Set(count===shown.length?[]:shown.map(g=>g.id)))}>
       {count===shown.length&&count?'Clear selection':query?'Select results':'Select all'}
      </button>
      <button className="guide-danger" type="button" disabled={!count} onClick={()=>setConfirm(true)}><Trash2 size={16}/>Delete ({count})</button>
     </div>
    </div>:null}
    <div className="guide-grid" onPointerLeave={()=>{drag.current=null}} onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}}>
     {shown.map(g=>{
      const selected=selection.has(g.id);
      return <button type="button" key={g.id} className="guide-tile" role={manage?'checkbox':undefined} aria-checked={manage?selected:undefined}
       onPointerDown={e=>{
        mousePick.current='';
        if(!manage||e.button!==0||e.pointerType!=='mouse')return;
        mousePick.current=g.id;
        drag.current=!selected;mark(g.id,!selected);
       }}
       onPointerEnter={e=>{if(manage&&e.buttons===1&&drag.current!==null)mark(g.id,drag.current)}}
       onClick={e=>{if(!manage)onPick(g);else if(!e.detail||mousePick.current!==g.id)mark(g.id,!selected);mousePick.current=''}}>
       <GuideImage showMissing profile={{...gameMasterProfile(g.personality,g.name,g.guise),portrait:g.portrait}} draggable={false} loading="lazy"/>
       <strong>{g.name}</strong><span>{g.temperament??GAME_MASTER_PERSONALITIES[g.personality].label}</span>
       {manage?<i aria-hidden="true">{selected?<Check size={14}/>:null}</i>:null}
      </button>;
     })}
    </div>
    {!shown.length?<p>{query?'No matching Game Masters.':'Your generated Game Masters will appear here.'}</p>:null}
    {saved?<p>Saved on this device · {guides.length} / {GUIDE_LIMIT}. Only text and portrait references are stored.</p>:null}
   </>}
  </div>
 </Modal>;
}
