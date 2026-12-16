'use client';
import {useLayoutEffect,useRef,useState} from 'react';
import {Check,Expand,Minus,Plus} from 'lucide-react';
import {PLAYER_PROMPT_LIMIT,promptLength} from '../../game/player-prompt';
import Modal from './Modal';

const format=new Intl.NumberFormat('en-US');
type Props={value:string;onChange:(value:string)=>void;disabled:boolean};

export default function MasterManuscript({value,onChange,disabled}:Props){
 const [expanded,setExpanded]=useState(false);
 const [size,setSize]=useState(20);
 const compact=useRef<HTMLTextAreaElement>(null),wide=useRef<HTMLTextAreaElement>(null);
 const selection=useRef<[number,number]|null>(null);
 const count=promptLength(value),excess=count-PLAYER_PROMPT_LIMIT;
 const words=value.match(/\S+/g)?.length??0;
 function toggle(){
  const from=expanded?wide.current:compact.current;
  if(from)selection.current=[from.selectionStart,from.selectionEnd];
  setExpanded(!expanded);
 }
 useLayoutEffect(()=>{
  const target=expanded?wide.current:compact.current;
  if(target&&selection.current){
   target.focus({preventScroll:true});
   target.setSelectionRange(...selection.current);
   selection.current=null;
  }
 },[expanded]);
 function page(large:boolean){
  const id=large?'master-manuscript':'master-direction';
  return <div className="gm-paper" data-over={excess>0||undefined}>
   <div className="gm-paper-top">
    <label htmlFor={id}>Looks and personality <small>(optional)</small></label>
    {!large?<button type="button" disabled={disabled} onClick={toggle} aria-haspopup="dialog"><Expand size={15}/>Expand</button>:null}
   </div>
   <textarea data-quest-action={excess>0?'':undefined} ref={large?wide:compact} id={id} value={value} disabled={disabled} rows={large?12:4}
    style={large?{fontSize:size+'px'}:undefined} aria-invalid={excess>0} aria-describedby={id+'-count'}
    placeholder="A wandering storyteller in a velvet hat who speaks in riddles…"
    onScroll={e=>e.currentTarget.style.setProperty('--paper-scroll',e.currentTarget.scrollTop+'px')}
    onChange={e=>onChange(e.target.value)}/>
   <div className="gm-paper-count">
    <span>{format.format(words)} {words===1?'word':'words'}</span>
    <span className="gm-paper-track" aria-hidden="true"><i style={{width:Math.min(count/PLAYER_PROMPT_LIMIT,1)*100+'%'}}/></span>
    <span id={id+'-count'} aria-live={excess>0?'polite':'off'}>{excess>0?'Trim '+format.format(excess)+' more':format.format(count)+' / '+format.format(PLAYER_PROMPT_LIMIT)}</span>
   </div>
  </div>;
 }
 return <>
  {page(false)}
  {expanded?<Modal title="Game Master manuscript" className="gm-manuscript" wide initialFocus={wide} onClose={toggle}>
   {dismiss=><>{page(true)}
    <div className="gm-manuscript-tools">
     <button type="button" aria-label="Smaller text" disabled={size<=16} onClick={()=>setSize(size-2)}><Minus size={16}/></button>
     <span aria-live="polite">{size}px</span>
     <button type="button" aria-label="Larger text" disabled={size>=28} onClick={()=>setSize(size+2)}><Plus size={16}/></button>
     <button type="button" className="gm-done" onClick={()=>dismiss()}><Check size={18}/>Done</button>
    </div>
   </>}
  </Modal>:null}
 </>;
}
