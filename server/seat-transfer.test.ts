import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DEFAULT_OPTIONS} from '../game/types.ts';
import {MemoryRoomStore} from './room-store.ts';
import {RoomService} from './rooms.ts';

async function setup(){
 let now=100_000;
 const store=new MemoryRoomStore();
 const server=new RoomService(store,()=>now);
 const creation={name:'Rowan',heroClass:'knight',options:{...DEFAULT_OPTIONS,companions:0},requestId:crypto.randomUUID()};
 const host=await server.create(creation);
 const {code,token}=host.session;
 const requestId=crypto.randomUUID();
 const begin=await server.transfer(code,{action:'begin',requestId});
 assert.ok(begin.pairingCode);
 const approve={action:'approve',pairingCode:begin.pairingCode};
 const collect={action:'collect',requestId};
 return {store,server,host,creation,code,token,requestId,approve,collect,advance:()=>{now+=181_000;}};
}

test('a move keeps the same hero, game, host and replay and revokes only the original device',async()=>{
 const {store,server,host,creation,code,token,requestId,approve,collect}=await setup();
 const guest=await server.join({code,name:'Willow',heroClass:'mage'});
 const ready=await server.command(code,guest.session.token,{version:guest.room.version,requestId:crypto.randomUUID(),command:{type:'ready',ready:true}});
 assert.ok('room' in ready);
 const started=await server.command(code,token,{version:ready.room.version,requestId:crypto.randomUUID(),command:{type:'start'}});
 assert.ok('room' in started);
 assert.equal((await server.transfer(code,collect)).waiting,true);
 await server.transfer(code,approve,token);
 await server.transfer(code,approve,token);
 await server.get(code,token);
 const phone=new RoomService(store,()=>100_001);
 const [moved,retry]=await Promise.all([phone.transfer(code,collect),server.transfer(code,collect)]);
 assert.ok(moved.session&&moved.room);
 assert.equal(moved.session.playerId,host.session.playerId);
 assert.notEqual(moved.session.token,token);
 assert.deepEqual(retry.session,moved.session);
 assert.deepEqual(moved.room.game,started.room.game);
 assert.deepEqual(moved.room.replay,started.room.replay);
 assert.equal(moved.room.version,started.room.version);
 assert.equal(moved.room.hostId,host.session.playerId);
 await assert.rejects(server.get(code,token),{code:'SEAT_MOVED'});
 await assert.rejects(server.create(creation),{code:'SEAT_LEFT'});
 await assert.rejects(server.command(code,token,{version:moved.room.version,requestId:crypto.randomUUID(),command:{type:'leave'}}),{code:'SEAT_MOVED'});
 await server.get(code,moved.session.token);
 await server.get(code,guest.session.token);
 const stored=JSON.stringify(await store.read(code));
 for(const secret of [requestId,token,moved.session.token])assert.ok(!stored.includes(secret));
});

test('an invite and pairing digits alone cannot take a seat or reveal private requests',async()=>{
 const {server,code,token,requestId,approve,collect}=await setup();
 assert.equal((await server.transfer(code,{action:'begin',requestId})).pairingCode,approve.pairingCode);
 await assert.rejects(server.transfer(code,approve),{status:401});
 await assert.rejects(server.transfer(code,approve,'0'.repeat(64)),{status:401});
 await assert.rejects(server.transfer(code,{action:'collect',requestId:approve.pairingCode}),{status:400});
 await assert.rejects(server.transfer(code,{action:'collect',requestId:crypto.randomUUID()}),{status:410});
 assert.equal((await server.transfer(code,collect)).waiting,true);
 for(const view of [await server.get(code,token),await server.preview(code)]){
  assert.doesNotMatch(JSON.stringify(view),/recipientHash|pairingCode|transfers|movedFrom/);
 }
});

test('a cancelled, expired, or removed player transfer cannot be redeemed',async()=>{
 const {server,code,token,approve,requestId,collect,advance}=await setup();
 await server.transfer(code,approve,token);
 await server.transfer(code,{action:'cancel',requestId});
 await assert.rejects(server.transfer(code,collect),{status:410});
 await server.get(code,token);
 const other=await setup();
 await other.server.transfer(other.code,other.approve,other.token);
 other.advance();
 await assert.rejects(other.server.transfer(other.code,other.collect),{status:410});
 await other.server.get(other.code,other.token);
 const guest=await server.join({code,name:'Mira',heroClass:'ranger'});
 const next=crypto.randomUUID();
 const {pairingCode}=await server.transfer(code,{action:'begin',requestId:next});
 await server.transfer(code,{action:'approve',pairingCode},guest.session.token);
 await server.command(code,token,{version:guest.room.version,requestId:crypto.randomUUID(),command:{type:'remove',playerId:guest.session.playerId}});
 await assert.rejects(server.transfer(code,{action:'collect',requestId:next}),{status:410});
 advance();
 await server.get(code,token);
});

test('only the latest approved destination can claim a seat and another player cannot overwrite approval',async()=>{
 const {server,code,token,approve,collect}=await setup();
 const guest=await server.join({code,name:'Willow',heroClass:'mage'});
 const next=crypto.randomUUID();
 const {pairingCode}=await server.transfer(code,{action:'begin',requestId:next});
 await server.transfer(code,approve,token);
 await assert.rejects(server.transfer(code,approve,guest.session.token),{code:'INVALID_PAIRING'});
 await server.transfer(code,{action:'approve',pairingCode},token);
 await assert.rejects(server.transfer(code,collect),{code:'TRANSFER_EXPIRED'});
 const moved=await server.transfer(code,{action:'collect',requestId:next});
 assert.ok(moved.session);
 const lateCancel=await server.transfer(code,{action:'cancel',requestId:next});
 assert.deepEqual(lateCancel.session,moved.session);
 await server.get(code,guest.session.token);
});
