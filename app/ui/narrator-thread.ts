export interface Exchange {id:number;question:string;answer:string;/** True for built-in replies, including play without AI. */local?:boolean;eventSequence?:number}

export const THREAD_LIMIT=12;

/** Adds a question and its reply to the conversation, keeping only the newest exchanges. */
export function addExchange(thread:Exchange[],question:string,answer:string,local=false,limit=THREAD_LIMIT,eventSequence?:number):Exchange[] {
 const id=(thread.at(-1)?.id??0)+1;
 return [...thread,{id,question:question.trim(),answer:answer.trim(),...(local?{local:true}:{}),...(eventSequence!==undefined?{eventSequence}:{})}].slice(-Math.max(1,limit));
}
