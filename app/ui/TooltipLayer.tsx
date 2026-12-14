'use client';
import {useEffect,useId} from 'react';
import './tooltip-layer.css';

type TipTarget=HTMLButtonElement|SVGGElement;
type SavedTitle={present:boolean;value:string};
const clean=(value:string|null|undefined)=>value?.replace(/\s+/g,' ').trim()||'';

/** One delegated tooltip for app buttons, including controls inside native dialogs. */
export default function TooltipLayer(){
 const id=useId();
 useEffect(()=>{
  const tooltip=document.createElement('div');
  tooltip.id=`button-tooltip-${id}`;tooltip.className='app-button-tooltip';tooltip.setAttribute('role','tooltip');tooltip.hidden=true;
  let supportsPopover=typeof tooltip.showPopover==='function';
  if(supportsPopover)tooltip.setAttribute('popover','manual');
  const label=document.createElement('span'),shortcut=document.createElement('span');shortcut.className='app-button-tooltip-shortcut';tooltip.appendChild(label);tooltip.appendChild(shortcut);
  document.body.appendChild(tooltip);
  const titles=new Map<TipTarget,SavedTitle>();
  let hovered:TipTarget|null=null,focused:TipTarget|null=null,active:TipTarget|null=null,candidate:TipTarget|null=null,dismissed:TipTarget|null=null;
  let timer:ReturnType<typeof setTimeout>|null=null,keyboard=true,observing:MutationObserver|null=null;

  function buttonAt(target:EventTarget|null){
   const element=target instanceof Element?target:null,button=element?.closest('button,g[data-actor-hint][role="button"]');
   // data-tooltip="none": the button's own large label already says it all. On the menu screens (.game-menu) and in the
   // creator (.qs) a button that shows words gets no tooltip unless it asks for one; icon-only buttons keep theirs.
   if(!(button instanceof HTMLButtonElement||button instanceof SVGGElement)||button.dataset.tooltip==='none'||!button.closest('.app-root,dialog.modal,.toast'))return null;
   return button.closest('.game-menu,.qs')&&!button.dataset.tooltip&&!button.getAttribute('title')&&!titles.get(button)?.value&&visibleText(button)?null:button;
  }
  function visibleText(button:TipTarget){const clone=button.cloneNode(true) as TipTarget;clone.querySelectorAll('svg,kbd,[aria-hidden="true"],.sr-only').forEach(node=>node.remove());return clean(clone.textContent)}
  function nativeTitle(button:TipTarget){
   const current=button.getAttribute('title');
   return current!==null&&current!==''?current:titles.get(button)?.value||'';
  }
  function suppressTitle(button:TipTarget){
   const current=button.getAttribute('title');
   if(!titles.has(button))titles.set(button,{present:current!==null,value:current||''});
   else if(current!==null&&current!=='')titles.set(button,{present:true,value:current});
   // An empty title also suppresses titles inherited from surrounding elements.
   if(current!=='')button.setAttribute('title','');
  }
  function restoreTitle(button:TipTarget){
   const saved=titles.get(button);if(!saved)return;
   if(button.getAttribute('title')===''){if(saved.present)button.setAttribute('title',saved.value);else button.removeAttribute('title')}
   titles.delete(button);
  }
  function restoreUnusedTitles(){for(const button of titles.keys())if(!button.isConnected||(button!==hovered&&(button!==focused||!keyboard)))restoreTitle(button)}
  function content(button:TipTarget){
   const explicit=clean(button.getAttribute('data-tooltip'))||clean(nativeTitle(button))||clean(button.getAttribute('aria-label'));
   const clone=button.cloneNode(true) as TipTarget;
   clone.querySelectorAll('svg,kbd,[aria-hidden="true"],.sr-only').forEach(node=>node.remove());
   const text=explicit||clean(clone.textContent);
   const keys=[...new Set([...button.querySelectorAll('kbd')].map(node=>clean(node.textContent)).filter(Boolean))];
   return {text:text.length>420?`${text.slice(0,417).trimEnd()}…`:text,keys:keys.join(' / ')};
  }
  function detachDescription(){
   if(!active)return;
   const other=(active.getAttribute('aria-describedby')||'').split(/\s+/).filter(value=>value&&value!==tooltip.id);
   if(other.length)active.setAttribute('aria-describedby',other.join(' '));else active.removeAttribute('aria-describedby');
  }
  function hide(){
   if(timer){clearTimeout(timer);timer=null}candidate=null;
   observing?.disconnect();observing=null;detachDescription();active=null;
   if(supportsPopover&&tooltip.matches(':popover-open'))tooltip.hidePopover();
   tooltip.hidden=true;restoreUnusedTitles();
  }
  function position(button:TipTarget){
   const bounds=button.getBoundingClientRect(),dock=button.closest('.action-dock,.ph-dock')?.getBoundingClientRect(),viewport=window.visualViewport;
   const viewportLeft=viewport?.offsetLeft||0,viewportTop=viewport?.offsetTop||0;
   const viewportRight=viewportLeft+(viewport?.width||window.innerWidth),viewportBottom=viewportTop+(viewport?.height||window.innerHeight);
   const dialog=!supportsPopover?tooltip.closest('dialog[open]') as HTMLDialogElement|null:null;
   const dialogBounds=dialog?.getBoundingClientRect();
   // Dialog animations create a containing block for fixed descendants. The fallback
   // uses its scrollable content coordinates and stays inside its visible client area.
   const scaleX=dialog&&dialogBounds&&dialog.offsetWidth?dialogBounds.width/dialog.offsetWidth:1;
   const scaleY=dialog&&dialogBounds&&dialog.offsetHeight?dialogBounds.height/dialog.offsetHeight:1;
   const dialogLeft=dialog&&dialogBounds?dialogBounds.left+dialog.clientLeft*scaleX:viewportLeft;
   const dialogTop=dialog&&dialogBounds?dialogBounds.top+dialog.clientTop*scaleY:viewportTop;
   const left=Math.max(viewportLeft,dialogLeft),top=Math.max(viewportTop,dialogTop);
   const right=Math.min(viewportRight,dialog?dialogLeft+dialog.clientWidth*scaleX:viewportRight);
   const bottom=Math.min(viewportBottom,dialog?dialogTop+dialog.clientHeight*scaleY:viewportBottom);
   const gap=8,margin=8;
   tooltip.style.position=dialog?'absolute':'fixed';
   tooltip.style.maxWidth=`${Math.max(1,Math.min(320,(right-left-margin*2)/scaleX))}px`;
   tooltip.style.maxHeight=`${Math.max(1,(bottom-top-margin*2)/scaleY)}px`;
   const size=tooltip.getBoundingClientRect(),anchorTop=dock?.top??bounds.top,anchorBottom=dock?.bottom??bounds.bottom;
   const aboveSpace=anchorTop-top-margin-gap,belowSpace=bottom-margin-anchorBottom-gap;
   const above=aboveSpace>=size.height||(belowSpace<size.height&&aboveSpace>=belowSpace);
   let x=Math.max(left+margin,Math.min(right-size.width-margin,bounds.left+bounds.width/2-size.width/2));
   let y=Math.max(top+margin,Math.min(bottom-size.height-margin,above?anchorTop-size.height-gap:anchorBottom+gap));
   if(!dialog&&tooltip.classList.contains('actor-tooltip')&&!dock){
    const roomRight=right-bounds.right-gap-margin,roomLeft=bounds.left-left-gap-margin;
    if(Math.max(roomRight,roomLeft)>=size.width){
     // Put board hints toward the nearer edge to leave the middle of the fight clear.
     const toRight=roomLeft<size.width||(roomRight>=size.width&&roomRight<roomLeft);
     x=toRight?bounds.right+gap:bounds.left-gap-size.width;
     y=Math.max(top+margin,Math.min(bottom-size.height-margin,bounds.top+(bounds.height-size.height)/2));
    }
   }
   tooltip.style.left=`${Math.round(dialog?(x-dialogLeft)/scaleX+dialog.scrollLeft:x)}px`;
   tooltip.style.top=`${Math.round(dialog?(y-dialogTop)/scaleY+dialog.scrollTop:y)}px`;
   tooltip.dataset.side=above?'above':'below';
  }
  function updateContent(button:TipTarget){
   const rows=button.hasAttribute('data-actor-hint')?button.dataset.tooltip?.split('\n').map(clean).filter(Boolean):null;
   tooltip.classList.toggle('actor-tooltip',!!rows?.length);
   if(rows?.length){
    label.replaceChildren(...rows.map(text=>{
     const row=document.createElement('span'),split=text.indexOf(' · ');
     if(split<0)row.textContent=text;
     else{
      const title=document.createElement('strong');title.textContent=text.slice(0,split);
      row.appendChild(title);row.appendChild(document.createTextNode(' · '+text.slice(split+3)));
     }
     return row;
    }));
    shortcut.hidden=true;shortcut.textContent='';return true;
   }
   const next=content(button);if(!next.text)return false;
   suppressTitle(button);label.textContent=next.text;
   shortcut.textContent=next.keys?`Shortcut: ${next.keys}`:'';shortcut.hidden=!next.keys;
   return true;
  }
  function show(button:TipTarget){
   timer=null;
   if(candidate!==button||dismissed===button||!button.isConnected||button.closest('[inert]')||!button.getClientRects().length){hide();return}
   if(!updateContent(button)){hide();return}
   active=button;
   const host=button.closest('dialog[open]')||document.body;
   if(tooltip.parentElement!==host)host.appendChild(tooltip);
   tooltip.style.visibility='hidden';tooltip.hidden=false;
   if(supportsPopover){try{tooltip.showPopover()}catch{supportsPopover=false;tooltip.removeAttribute('popover')}}
   position(button);tooltip.style.visibility='';
   const descriptions=new Set((button.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean));descriptions.add(tooltip.id);button.setAttribute('aria-describedby',[...descriptions].join(' '));
   observing=new MutationObserver(()=>{if(active!==button)return;if(updateContent(button))position(button);else hide()});
   observing.observe(button,{attributes:true,attributeFilter:['title','data-tooltip','aria-label','disabled','aria-disabled'],childList:true,characterData:true,subtree:true});
  }
  function request(button:TipTarget|null,delay=350){
   if(!button||button===dismissed){hide();return}
   if(button===active||button===candidate)return;
   hide();candidate=button;suppressTitle(button);timer=setTimeout(()=>show(button),delay);
  }
  function pointerMove(event:PointerEvent){
   if(event.buttons||event.pointerType!=='mouse'&&event.pointerType!=='pen')return;
   const next=buttonAt(event.target);if(next===hovered)return;
   hovered=next;if(dismissed!==focused)dismissed=null;request(next);restoreUnusedTitles();
  }
  function pointerOut(event:PointerEvent){
   if(event.pointerType!=='mouse'&&event.pointerType!=='pen')return;
   if(!hovered||(event.relatedTarget instanceof Node&&hovered.contains(event.relatedTarget)))return;
   hovered=null;if(dismissed!==focused)dismissed=null;
   request(keyboard?focused:null);restoreUnusedTitles();
  }
  function focusIn(event:FocusEvent){
   focused=buttonAt(event.target);if(dismissed!==focused)dismissed=null;
   if(keyboard)request(focused,180);restoreUnusedTitles();
  }
  function focusOut(event:FocusEvent){
   focused=buttonAt(event.relatedTarget);if(dismissed!==focused&&dismissed!==hovered)dismissed=null;
   request(hovered||(keyboard?focused:null));restoreUnusedTitles();
  }
  function pointerDown(){keyboard=false;dismissed=hovered||active;hovered=null;hide()}
  function keyDown(event:KeyboardEvent){
   keyboard=true;
   if(event.key==='Escape'){
    const visible=!tooltip.hidden;dismissed=active||candidate||hovered||focused;hide();
    if(visible){event.preventDefault();event.stopImmediatePropagation()}
   }else if(event.key==='Enter'||event.key===' '){dismissed=active||candidate;hide()}
  }
  function blur(){hovered=null;focused=null;dismissed=null;hide()}
  const removal=new MutationObserver(()=>{if((active&&!active.isConnected)||(candidate&&!candidate.isConnected))hide()});
  removal.observe(document.body,{childList:true,subtree:true});
  // A scene change can put a new button under a stationary pointer. Wait for real movement.
  document.addEventListener('pointermove',pointerMove,true);document.addEventListener('pointerout',pointerOut,true);document.addEventListener('pointerdown',pointerDown,true);
  document.addEventListener('focusin',focusIn,true);document.addEventListener('focusout',focusOut,true);document.addEventListener('keydown',keyDown,true);
  document.addEventListener('scroll',hide,true);window.addEventListener('resize',hide);window.addEventListener('blur',blur);
  window.visualViewport?.addEventListener('resize',hide);window.visualViewport?.addEventListener('scroll',hide);
  return()=>{
   removal.disconnect();hovered=null;focused=null;hide();for(const button of titles.keys())restoreTitle(button);tooltip.remove();
   document.removeEventListener('pointermove',pointerMove,true);document.removeEventListener('pointerout',pointerOut,true);document.removeEventListener('pointerdown',pointerDown,true);
   document.removeEventListener('focusin',focusIn,true);document.removeEventListener('focusout',focusOut,true);document.removeEventListener('keydown',keyDown,true);
   document.removeEventListener('scroll',hide,true);window.removeEventListener('resize',hide);window.removeEventListener('blur',blur);
   window.visualViewport?.removeEventListener('resize',hide);window.visualViewport?.removeEventListener('scroll',hide);
  };
 },[id]);
 return null;
}
