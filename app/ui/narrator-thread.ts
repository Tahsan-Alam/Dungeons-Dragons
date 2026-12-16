import {PLAYER_PROMPT_LIMIT} from '../../game/player-prompt.ts';
export interface Exchange {id:number;question:string;answer:string;name?:string;playerId?:string;/** True for built-in replies, including play without AI. */local?:boolean;position?:string}

export const THREAD_LIMIT=40;

/** Adds a question and its reply to the conversation, keeping only the newest exchanges. */
export function addExchange(thread:Exchange[],question:string,answer:string,local=false,limit=THREAD_LIMIT,position?:string):Exchange[] {
 const id=(thread.at(-1)?.id??0)+1;
 return [...thread,{id,question:question.trim(),answer:answer.trim(),...(local?{local:true}:{}),...(position!==undefined?{position}:{})}].slice(-Math.max(1,limit));
}

/** Only solo answers live in browser storage. A room's history is always server-authored. */
export function parseDialogue(raw:string|null):Exchange[]{
 if(!raw)return [];
 try{
  const list:unknown=JSON.parse(raw);
  if(!Array.isArray(list))return [];
  const entries:Exchange[]=[];
  for(const item of list.slice(-THREAD_LIMIT)){
   if(!item||!Number.isSafeInteger(item.id)||item.id<=(entries.at(-1)?.id??0)
    ||typeof item.question!=='string'||typeof item.answer!=='string'||!item.question.trim()||!item.answer.trim())continue;
   entries.push({id:item.id,question:item.question.slice(0,PLAYER_PROMPT_LIMIT),answer:item.answer.slice(0,4000),
    local:true,...(typeof item.position==='string'?{position:item.position}:{})});
  }
  return entries;
 }catch{return []}
}
const prefix='painted-realms.dialogue.v1.';
export function loadDialogue(id:string|null){
 try{return id?parseDialogue(localStorage.getItem(prefix+id)):[]}catch{return []}
}
export function saveDialogue(id:string,thread:Exchange[]|null){
 try{
  if(thread)localStorage.setItem(prefix+id,JSON.stringify(thread.slice(-THREAD_LIMIT)));
  else localStorage.removeItem(prefix+id);
 }catch{/* The open adventure keeps its history in memory if device storage is unavailable. */}
}

/** Treat the first snapshot as history, including when switching tables or resuming a save. */
export function newExchanges(previous:{scope:string;id:number}|null,scope:string,thread:Exchange[]){
 return scope&&previous?.scope===scope?thread.filter(entry=>entry.id>previous.id):[];
}
