import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readAIUsage,remaining,usageDollars} from './ai-usage.ts';

const openai={used:1230000,held:20000,limit:5000000},fal={used:900000,held:0,limit:2000000};
const report={asOf:Date.now(),openai,fal,shared:{day:{used:3000000,held:20000,limit:8000000},month:{used:13000000,held:20000,limit:25000000}}};

test('daily dollars include current holds and keep very small balances visible',()=>{
 assert.equal(usageDollars(openai.used+openai.held),'$1.25');
 assert.equal(usageDollars(remaining(report.shared.day)),'$4.98');
 assert.equal(usageDollars(0),'$0.00');
 assert.equal(usageDollars(100),'<$0.01');
 assert.equal(usageDollars(4_999_999),'$4.99');
 assert.equal(remaining({...openai,limit:1}),0);
});

test('a cookie handshake can retry once and never submits a write',async()=>{
 const signal=new AbortController().signal;
 let attempts=0;
 assert.deepEqual(await readAIUsage(signal,async(url,init)=>{
  assert.equal(url,'/api/ai/usage');assert.equal(init?.cache,'no-store');assert.equal(init?.method??'GET','GET');
  return Response.json(++attempts===1?{needsCookie:true}:report);
 }),report);
 assert.equal(attempts,2);
 attempts=0;
 assert.equal(await readAIUsage(signal,async()=>{attempts++;return Response.json({needsCookie:true});}),'cookies');
 assert.equal(attempts,2);
});

test('no invented balances on missing, corrupted or inaccessible usage',async()=>{
 const signal=new AbortController().signal;
 for(const data of [null,{}, {...report,shared:null},{...report,openai:{...openai,used:-1}},{...report,fal:{...fal,held:2.5}}]){
  assert.equal(await readAIUsage(signal,async()=>Response.json(data)),'unavailable');
 }
 assert.equal(await readAIUsage(signal,async()=>Response.json({locked:true})),'locked');
 assert.equal(await readAIUsage(signal,async()=>Response.json(report,{status:503})),'unavailable');
 assert.equal(await readAIUsage(signal,async()=>{throw new TypeError('Offline');}),'unavailable');
});
