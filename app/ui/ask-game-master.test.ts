import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../../game/engine.ts';
import {DEFAULT_OPTIONS,HERO_COLORS,type Session,type RoomView} from '../../game/types.ts';
import {askGameMaster,requestReading} from './ask-game-master.ts';

const session:Session={playerId:'you',code:'AAAAAA',token:'mock-seat'};
const game=createGame([{id:'you',name:'Ren',heroClass:'mage',color:HERO_COLORS[0],bot:false}],{...DEFAULT_OPTIONS,aiEnabled:true});
const room:RoomView={code:session.code,hostId:session.playerId,version:7,game,players:[],options:game.options,createdAt:1};
const question={game,room,session,prompt:'What should I do next?'};

test('the dialogue source follows the returned answer, including fallback and stale responses',async t=>{
 let data:Record<string,unknown>={reply:'Move within range.',source:'openai',version:7};
 const network=t.mock.method(globalThis,'fetch',async()=>Response.json(data));
 assert.deepEqual(await askGameMaster(question),{answer:'Move within range.',local:false});
 data.source='fixture';
 assert.deepEqual(await askGameMaster(question),{answer:'Move within range.',local:true});
 data={reply:'Stale answer',source:'openai',version:6};
 const stale=await askGameMaster(question);
 assert.ok(stale.local);assert.notEqual(stale.answer,data.reply);
 assert.ok((await askGameMaster({...question,room:null,session:null})).local);
 assert.ok((await askGameMaster({...question,game:{...game,options:{...game.options,aiEnabled:false}}})).local);
 assert.equal(network.mock.callCount(),3);
});

test('a voice request can only select a saved turn and cannot play a foreign URL or stale response',async t=>{
 const data={version:7,audio:'https://example.com/not-a-clip'};
 const bodies:unknown[]=[];
 t.mock.method(globalThis,'fetch',async(_url:string,init:RequestInit)=>{
  bodies.push(JSON.parse(String(init.body)));return Response.json(data);
 });
 const read=()=>requestReading(session,room.version,new AbortController().signal);
 assert.equal(await read(),null);
 assert.deepEqual(bodies,[{version:7,audio:true}]);
 data.audio='data:audio/wav;base64,AAAA';
 assert.equal(await read(),data.audio);
 data.version++;
 await assert.rejects(read(),/turn has changed/);
});
test('cancelled guidance never turns into a local answer',async t=>{
 const controller=new AbortController();
 t.mock.method(globalThis,'fetch',async()=>{controller.abort();throw new DOMException('Stopped','AbortError');});
 await assert.rejects(askGameMaster({...question,signal:controller.signal}),{name:'AbortError'});
});
