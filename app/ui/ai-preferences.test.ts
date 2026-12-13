import {test} from 'node:test';
import assert from 'node:assert/strict';
import {adoptLegacyAIUnlock,AI_PREFERENCE_KEY,readAIPreference,readAIStatus,setAIPreference} from './ai-preferences.ts';

test('AI access checks use one uncached read and discard unconfirmed capabilities',async()=>{
 const abort=new AbortController();
 const enabled={available:true,enabled:true,unlocked:true,configured:{adventures:true},limits:{campaign:1,day:2,month:3}};
 let reads=0;
 const result=await readAIStatus(abort.signal,async (url,options)=>{
  reads++;
  assert.equal(url,'/api/ai/access');assert.equal(options?.cache,'no-store');
  assert.equal(options?.method??'GET','GET');assert.ok(options?.signal);
  return Response.json(enabled);
 });
 assert.equal(reads,1);assert.deepEqual(result,enabled);
 assert.equal(await readAIStatus(abort.signal,async()=>Response.json(enabled,{status:503})),null);
 assert.equal(await readAIStatus(abort.signal,async()=>Response.json({...enabled,limits:null})),null);
 assert.equal(await readAIStatus(abort.signal,async()=>new Response('<html>Sign in</html>')),null);
 assert.equal(await readAIStatus(abort.signal,async()=>{throw new TypeError('Offline')}),null);
});

test('legacy server unlock repairs the old false default once and respects later offline choices',()=>{
 const oldWindow=Object.getOwnPropertyDescriptor(globalThis,'window'),oldStorage=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 const entries=new Map([[AI_PREFERENCE_KEY,'false']]),events=new EventTarget();
 Object.defineProperty(globalThis,'window',{configurable:true,value:events});
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>entries.get(k)??null,setItem:(k:string,v:string)=>entries.set(k,v)}});
 try{
  adoptLegacyAIUnlock(false);assert.equal(readAIPreference(),false);
  adoptLegacyAIUnlock(true);assert.equal(readAIPreference(),true);
  setAIPreference(false);adoptLegacyAIUnlock(true);assert.equal(readAIPreference(),false);
  setAIPreference(true);assert.equal(readAIPreference(),true);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new Error('Storage blocked');}});
  setAIPreference(false);adoptLegacyAIUnlock(true);assert.equal(readAIPreference(),false);
 }finally{
  if(oldWindow)Object.defineProperty(globalThis,'window',oldWindow);else Reflect.deleteProperty(globalThis,'window');
  if(oldStorage)Object.defineProperty(globalThis,'localStorage',oldStorage);else Reflect.deleteProperty(globalThis,'localStorage');
 }
});
