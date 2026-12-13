'use client';
import {useState} from 'react';
import {RotateCcw} from 'lucide-react';
import {RealmTools,QUEST_STEPS} from './RealmKit';
import type {AIAccess} from './ai-preferences';
import Modal from './Modal';

const DETAILS=[
 'Clear the name, description, personality and portraits.',
 'Clear the world, its artwork, the proposal and the conversation.',
 'Clear the selected hero, custom characters, suggestions and portraits.',
 'Restore the quest settings and roll a fresh map seed.'
];

export type DraftControls={access:AIAccess|null|undefined;enabled:boolean;onAISettings?:()=>void;step:number;disabled:boolean;onReset:(all:boolean)=>void;saveFailed:boolean};

export default function QuestDraftTools({step,disabled,onReset,saveFailed,access,enabled,onAISettings}:DraftControls){
 const status=!enabled?'Built-in':access===undefined?'Checking…':access?.unlocked&&access.configured?.adventures?'AI ready':'AI unavailable';
 const note=!enabled?'Built-in storyteller · open settings':status==='AI ready'?'Generation uses the shared allowance · open settings':status==='Checking…'?'Checking storyteller access':'Check storyteller settings or switch to built-in';
 const [open,setOpen]=useState(false);
 const [all,setAll]=useState(false);
 const tab=QUEST_STEPS[step];
 return <>
  <div className="draft-tools">
   {onAISettings?<button type="button" className="realm-tool draft-status" data-status={status} data-tooltip={note} aria-label={`Storyteller settings · ${status}`} aria-haspopup="dialog" onClick={onAISettings}><i/>{status}</button>:null}
   <button className="realm-tool draft-reset" type="button" aria-haspopup="dialog" aria-label="Reset draft" data-tooltip="Reset this tab or start over"
    disabled={disabled} onClick={()=>{setAll(false);setOpen(true);}}><RotateCcw size={16} aria-hidden="true"/>Reset</button>
   <RealmTools/>
  </div>
  {saveFailed?<p className="draft-warning" role="alert">This browser couldn’t save your draft. Leaving or refreshing may lose your changes.</p>:null}
  {open?<Modal title="Reset quest draft" className="draft-dialog" onClose={()=>setOpen(false)}>{dismiss=>
   <div className="draft-options">
    <fieldset>
     <legend>What would you like to clear?</legend>
     <label><input type="radio" name="reset" checked={!all} onChange={()=>setAll(false)}/>
      <span><strong>{tab} only</strong>{DETAILS[step]} Keep the other tabs.</span></label>
     <label><input type="radio" name="reset" checked={all} onChange={()=>setAll(true)}/>
      <span><strong>Start from scratch</strong>Clear all four tabs and start a new quest draft.</span></label>
    </fieldset>
    <p>This can’t be undone. Your saved adventures are safe.</p>
    <div><button type="button" className="button paper" onClick={()=>dismiss()}>Cancel</button>
     <button type="button" className="button danger" disabled={disabled} onClick={()=>dismiss(()=>{setOpen(false);onReset(all);})}>
      {all?'Clear entire draft':'Reset '+tab}
     </button></div>
   </div>
  }</Modal>:null}
 </>;
}
