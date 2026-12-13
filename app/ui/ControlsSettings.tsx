'use client';
import {useEffect,useRef,useState} from 'react';
import {useControls} from './useControls';
import {CONTROL_ACTIONS,DEFAULT_BINDINGS,bindingLabel,bindingConflict,eventBinding,type ControlAction} from './controls';
import {Chooser,MenuRow,OnOff} from './MenuKit';
import './controls.css';
export function ShortcutReference(){const{preferences}=useControls();return <div className="shortcut-reference">{CONTROL_ACTIONS.filter(([action,,group])=>group==='Actions'&&!['moveUp','moveDown','moveLeft','moveRight'].includes(action)).map(([action,label])=><span key={action}><kbd>{bindingLabel(preferences.bindings[action][0]||preferences.bindings[action][1])}</kbd>{label}</span>)}</div>}
export default function ControlsSettings({section='all'}:{section?:'all'|'bindings'|'interaction'}){
 const{preferences,update}=useControls(),[capture,setCapture]=useState<{action:ControlAction;slot:number}|null>(null),[message,setMessage]=useState(''),[query,setQuery]=useState(''),[group,setGroup]=useState('All'),[reset,setReset]=useState(false);const captureRef=useRef<HTMLButtonElement|null>(null);
 useEffect(()=>{
  if(!capture)return;
  const handler=(event:KeyboardEvent)=>{
   event.preventDefault();event.stopImmediatePropagation();if(event.key==='Escape'){setCapture(null);setMessage('');return}
   if(['Shift','Control','Alt','Meta'].includes(event.key))return;
   const key=eventBinding(event);if(!key){setMessage('Use a letter, number, arrow, or Shift combination. Browser shortcuts are reserved.');return}
   const conflict=bindingConflict(preferences.bindings,capture.action,capture.slot,key);
   if(conflict){setMessage(`${bindingLabel(key)} is assigned to ${CONTROL_ACTIONS.find(a=>a[0]===conflict)?.[1].toLowerCase()}. Clear that slot first.`);return}
   const pair=[...preferences.bindings[capture.action]] as [string|null,string|null];pair[capture.slot]=key;update({bindings:{...preferences.bindings,[capture.action]:pair}});setMessage('Shortcut saved.');setCapture(null);captureRef.current?.focus();
  };
  window.addEventListener('keydown',handler,true);return()=>window.removeEventListener('keydown',handler,true);
 },[capture,preferences.bindings,update]);
 const visible=CONTROL_ACTIONS.filter(([action,label,category])=>(group==='All'||category===group)&&`${label} ${preferences.bindings[action].map(bindingLabel).join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()));
 return <section className={`control-settings control-section-${section}`}>
 {section!=='bindings'?<div className="interaction-settings"><MenuRow name="Confirm turn end" why="Ask before ending a turn with an unused action."><OnOff label="Confirm ending a turn with an unused action" on={preferences.confirmEnd} onChange={confirmEnd=>update({confirmEnd})}/></MenuRow><MenuRow name="Chapter openings" why="The road map and the Game Master's opening at each new chapter."><OnOff label="Show chapter introductions" on={preferences.showChapterScenes} onChange={showChapterScenes=>update({showChapterScenes})}/></MenuRow><MenuRow name="Other turns" why="Watch each turn, show quicker rolls, or skip to the result. Every roll stays in the Journal."><Chooser label="Other turns" options={[{value:'watch',label:'Watch'},{value:'fast',label:'Fast'},{value:'skip',label:'Skip'}]} value={preferences.turnSpeed} onChange={turnSpeed=>update({turnSpeed})}/></MenuRow></div>:null}
 {section!=='interaction'?<div className="keybindings-editor"><p className="settings-description">Choose a slot, then press a key. Esc cancels.</p><div className="shortcut-filters"><label><span className="sr-only">Search shortcuts</span><input type="search" placeholder="Search shortcuts" value={query} onChange={e=>{setQuery(e.target.value);setCapture(null);setMessage('')}}/></label><label><span className="sr-only">Shortcut category</span><select value={group} onChange={e=>{setGroup(e.target.value);setCapture(null);setMessage('')}}>{['All','Actions','Board','Navigation','Replay'].map(g=><option key={g}>{g}</option>)}</select></label></div><div className="binding-column-labels"><span>Action</span><span>Primary</span><span>Alternate</span></div>
 {['Actions','Board','Navigation','Replay'].map(category=>{const actions=visible.filter(([, ,g])=>g===category);return actions.length?<div className="binding-group" key={category}><h3>{category}</h3>{actions.map(([action,label])=><div className="binding-row" key={action}><span>{label}</span>{preferences.bindings[action].map((key,slot)=><div className="binding-slot" key={slot}><button ref={capture?.action===action&&capture.slot===slot?captureRef:undefined} className={`binding-key ${capture?.action===action&&capture.slot===slot?'listening':''}`} aria-label={`${label} ${slot?'alternate':'primary'} shortcut${key?`: ${bindingLabel(key)}`:', unassigned'}`} onClick={()=>{setMessage('');setCapture({action,slot})}}>{capture?.action===action&&capture.slot===slot?'Press key…':bindingLabel(key)}</button><button className="binding-clear" disabled={!key} aria-label={`Clear ${label.toLowerCase()} ${slot?'alternate':'primary'} shortcut`} onClick={()=>{const pair=[...preferences.bindings[action]] as [string|null,string|null];pair[slot]=null;update({bindings:{...preferences.bindings,[action]:pair}});setCapture(null);setMessage('Shortcut cleared.')}}>×</button></div>)}</div>)}</div>:null})}
 {!visible.length?<p className="shortcut-empty">No matching shortcuts.</p>:null}
 <div className="binding-footer"><button className="text-button" onClick={()=>{setCapture(null);setReset(true)}}>Restore default shortcuts</button>{capture?<button className="text-button" onClick={()=>{setCapture(null);setMessage('')}}>Cancel capture</button>:null}</div>{reset?<div className="setting-confirm" role="group" aria-label="Restore shortcuts"><p>Replace your shortcuts with the defaults?</p><button className="button paper compact" onClick={()=>setReset(false)}>Cancel</button><button className="button primary compact" onClick={()=>{update({bindings:structuredClone(DEFAULT_BINDINGS)});setCapture(null);setReset(false);setMessage('Default shortcuts restored.')}}>Restore</button></div>:null}
 </div>:null}
 <p className="binding-message" role="status">{message||(capture?'Press a key, or Esc to cancel.':'')}</p>
 </section>;
}
