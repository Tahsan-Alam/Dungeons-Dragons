'use client';
import {useEffect,useEffectEvent,useRef,useState} from 'react';
import type {GameState,RoomView} from '../../game/types';
import {guidancePosition} from '../../game/guidance';
import {addExchange,loadDialogue,newExchanges,saveDialogue,THREAD_LIMIT,type Exchange} from './narrator-thread';

type Props={
 id:string|null;game:GameState|null;room:RoomView|null;open:boolean;
 readReplies:(line:string)=>void;
};

/** Keep the conversation alive when the player closes the panel. Room commands
 * publish their own answers, so only offline games append a reply locally. */
export function useDialogue({id,game,room,open,readReplies}:Props){
 const soloId=room?null:id;
 const [solo,setSolo]=useState(()=>({id:soloId,thread:loadDialogue(soloId)}));
 if(solo.id!==soloId)setSolo({id:soloId,thread:loadDialogue(soloId)});
 const thread=room?room.dialogue??[]:solo.thread;
 function recordExchange(question:string,answer:string,local:boolean){
  if(!soloId||!game)return;
  const next=addExchange(solo.thread,question,answer,local,THREAD_LIMIT,guidancePosition(game));
  setSolo({id:soloId,thread:next});
  saveDialogue(soloId,next);
 }

 const scope=game&&id?id:'';
 const previous=useRef<{scope:string;id:number}|null>(null);
 const lastId=thread.at(-1)?.id??0;
 const [notice,setNotice]=useState<Exchange|null>(null);
 if(notice&&(open||!scope||!thread.includes(notice)))setNotice(null);
 const receive=useEffectEvent(()=>{
  const added=newExchanges(previous.current,scope,thread);
  previous.current={scope,id:lastId};
  const latest=added.at(-1);
  if(!latest)return;
  if(!open)setNotice(latest);
  readReplies(added.map(entry=>entry.answer).join(' '));
 });
 useEffect(()=>{receive()},[scope,lastId]);
 useEffect(()=>{
  if(!notice)return;
  const timer=setTimeout(()=>setNotice(null),9500);
  return ()=>clearTimeout(timer);
 },[notice]);
 return {thread,recordExchange,notice};
}
