import {useLayoutEffect,useEffectEvent,useRef} from 'react';

/** A menu is playable as soon as it opens, even before the first Tab or click. */
export function useMenuKeys(handle:(event:KeyboardEvent,menu:HTMLElement,target:HTMLElement)=>void){
 const root=useRef<HTMLElement>(null);
 const onKey=useEffectEvent((event:KeyboardEvent)=>{
  const menu=root.current,target=event.target;
  if(!menu||!(target instanceof HTMLElement)||event.defaultPrevented||event.isComposing||
   event.altKey||event.metaKey||event.ctrlKey||event.shiftKey||document.querySelector('dialog[open]'))return;
  if(target!==document.body&&!menu.contains(target))return;
  if(target.isContentEditable||target.closest('input,textarea,select,[role=slider]'))return;
  handle(event,menu,target);
 });
 useLayoutEffect(()=>{
  const listener=(event:KeyboardEvent)=>onKey(event);
  window.addEventListener('keydown',listener);
  return()=>window.removeEventListener('keydown',listener);
 },[]);
 return root;
}
