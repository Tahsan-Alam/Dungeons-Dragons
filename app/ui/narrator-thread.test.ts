import assert from 'node:assert/strict';
import test from 'node:test';
import {addExchange,parseDialogue,newExchanges,THREAD_LIMIT} from './narrator-thread.ts';

test('device history accepts only bounded solo exchanges and survives corrupt storage',()=>{
 const thread=addExchange([],'What next?','Look for the door.',true,THREAD_LIMIT,'turn-1');
 assert.deepEqual(parseDialogue(JSON.stringify(thread)),thread);
 assert.deepEqual(parseDialogue('{'),[]);
 assert.deepEqual(parseDialogue(JSON.stringify([null,{},{...thread[0],answer:23},thread[0],thread[0]])),thread);
 const many=Array.from({length:100},(_,i)=>({...thread[0],id:i+1,name:'Unexpected',local:false}));
 const restored=parseDialogue(JSON.stringify(many));
 assert.equal(restored.length,THREAD_LIMIT);
 assert.deepEqual(restored.at(-1),{...thread[0],id:100});
});

test('device narration ignores existing dialogue when opening or switching games',()=>{
 const thread=addExchange(addExchange([],'question','answer'),'another','second');
 assert.deepEqual(newExchanges(null,'game',thread),[]);
 assert.deepEqual(newExchanges({scope:'different',id:0},'game',thread),[]);
 assert.deepEqual(newExchanges({scope:'game',id:2},'game',thread),[]);
 assert.deepEqual(newExchanges({scope:'game',id:1},'game',thread),thread.slice(1));
 assert.deepEqual(newExchanges({scope:'game',id:0},'game',thread),thread);
});
