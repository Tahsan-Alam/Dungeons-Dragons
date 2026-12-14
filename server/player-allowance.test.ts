import assert from 'node:assert/strict';
import {test} from 'node:test';
import {BudgetLedger,MemoryLedger} from './ai-ledger.ts';
import {payerKey,playerCookie,PLAYER_DAY} from './player-budget.ts';

test('guest budgets follow the browser across rooms, not the shared Wi-Fi or request body',async()=>{
 const request=(cookie='',ip='192.0.2.1')=>new Request('https://example.com/api/ai/access',{headers:{cookie,'cf-connecting-ip':ip}});
 const issued=playerCookie(request())!;
 assert.match(issued,/^__Host-painted-realms-player=[a-f0-9]{32}; Path=\/; HttpOnly; SameSite=Strict; Max-Age=31536000; Secure$/);
 const cookie=issued.split(';')[0],first=await payerKey(request(cookie),'openai');
 assert.equal(playerCookie(request(cookie)),null);
 assert.equal(await payerKey(request(cookie,'192.0.2.2'),'openai'),first);
 assert.notEqual(await payerKey(request(playerCookie(request())!.split(';')[0]),'openai'),first);
 assert.notEqual(await payerKey(request(cookie),'fal'),first);
 assert.equal(await payerKey(request(cookie+'; '+cookie),'fal'),await payerKey(request(),'fal'));
 assert.equal(await payerKey(request('__Host-painted-realms-player=bad'),'openai'),await payerKey(request(),'openai'));
 assert.ok(!first.includes(cookie.split('=')[1]));
 assert.deepEqual(PLAYER_DAY,{openai:5_000_000,fal:2_000_000});
});

test('the former adventure ceiling no longer blocks a player, but all providers and older receipts share site limits',async()=>{
 const store=new MemoryLedger();
 const limits={campaign:2_000_000,day:8_000_000,month:25_000_000,concurrency:8};
 let time=Date.parse('2026-12-10T12:00Z');
 const now=()=>time;
 const ledger=(payer:string,provider:keyof typeof PLAYER_DAY)=>new BudgetLedger(store,limits,now,{payer:provider+':'+payer,limit:PLAYER_DAY[provider]});
 const old=new BudgetLedger(store,limits,now);
 assert.equal(await old.reserve('legacy','room',1_000_000),'reserved');
 await old.finish('legacy',{});
 for(let day=0;day<3;day++){
  for(const provider of ['openai','fal'] as const){
   const l=ledger('a',provider),key=provider+day;
   assert.equal(await l.reserve(key,'room',PLAYER_DAY[provider]),'reserved');
   await l.finish(key,{});
  }
  const b=ledger('b','openai'),amount=day===0?0:1_000_000;
  if(amount){assert.equal(await b.reserve('b'+day,'room',amount),'reserved');await b.finish('b'+day,{});}
  assert.equal(await b.reserve('excess','room',1),'blocked');
  time+=86_400_000;
 }
 assert.equal(await ledger('b','fal').reserve('last','room',1_000_000),'reserved');
 assert.equal(await ledger('c','openai').reserve('month','room',1),'blocked');
 time=Date.parse('2027-01-01T00:00Z');
 assert.equal(await ledger('c','openai').reserve('month','room',1),'reserved');
});

const caps={campaign:10_000_000,day:50_000_000,month:80_000_000,concurrency:8};
test('a daily allowance spans scopes, charges pending requests once and resets at UTC midnight',async()=>{
 const store=new MemoryLedger();
 let time=Date.parse('2026-12-10T23:59:59Z');
 const ledger=(payer:string,limit:number)=>new BudgetLedger(store,caps,()=>time,{payer,limit});
 const first=ledger('openai:a',5_000_000),secondTab=ledger('openai:a',5_000_000);
 const results=await Promise.all([first.reserve('creator','creator:1',3_000_000),secondTab.reserve('voice','room:2',3_000_000)]);
 assert.deepEqual(results.sort(),['blocked','reserved']);
 const key=Object.keys((await store.read()).entries)[0];
 await first.finish(key,{failed:true});
 assert.deepEqual(await secondTab.cached(key),{failed:true});
 assert.equal(await secondTab.reserve('portrait','paint',2_000_000),'reserved');
 assert.equal(await first.reserve('next','new adventure',1),'blocked');
 assert.equal(await ledger('openai:b',5_000_000).reserve('other','room:2',5_000_000),'reserved');
 const effects=ledger('fal:a',2_000_000);
 assert.equal(await effects.reserve('pack','sfx',2_000_000),'reserved');
 assert.equal(await effects.reserve('extra','another pack',1),'blocked');
 time+=1000;
 assert.equal(await first.reserve('new day','room:2',5_000_000),'reserved');
 assert.equal(await effects.reserve('new day pack','sfx',2_000_000),'reserved');
});

test('reused receipts are free and invalid player limits cannot authorize a new call',async()=>{
 const store=new MemoryLedger();
 const old=new BudgetLedger(store,caps);
 assert.equal(await old.reserve('saved','story',1),'reserved');
 await old.finish('saved',{caption:'hello'});
 for(const limit of [0,-1,Infinity,NaN,.5]){
  const l=new BudgetLedger(store,caps,Date.now,{payer:'openai:a',limit});
  assert.deepEqual(await l.reserve('saved','story',1),(await store.read()).entries.saved);
  assert.equal(await l.reserve('fresh','story',1),'blocked');
 }
 assert.equal(await new BudgetLedger(store,caps,Date.now,{payer:'',limit:1}).reserve('no identity','story',1),'blocked');
});
