import assert from 'node:assert/strict';
import test from 'node:test';
import {applyAction,createGame} from '../game/engine.ts';
import {newReplay, reconstructReplay} from '../game/replay.ts';
import {boardName, passagesFor, PREVIOUS_CHAPTER} from '../game/structure-board.ts';
import {playerBoard} from '../game/travel.ts';
import {structureFixture} from '../game/structure-fixtures.ts';
import type {StructurePlan} from '../game/structure-recipe.ts';
import {DEFAULT_GUIDE} from '../game/creation.ts';
import {DEFAULT_OPTIONS, type PlayerSpec, type RoomView, type Session} from '../game/types.ts';
import {BudgetLedger, MemoryLedger} from './ai-ledger.ts';
import {GameAI} from './ai-service.ts';
import {MemoryRoomStore} from './room-store.ts';
import {RoomService, validateOptions} from './rooms.ts';

const config={mode:'openai',enabled:'I_ACCEPT_SMALL_API_CHARGES',key:'mock-only'};
const plan: StructurePlan={chapters:[{name:'The Well House',rooms:[
 {name:'The Rope Room',description:'The winch smells of damp hemp.',entrance:'door',terrain:'timber',parent:-1,guarded:false},
]},null,null]};
const options={...DEFAULT_OPTIONS,aiEnabled:true,companions:0};
const players: PlayerSpec[]=[{id:'you',name:'Ari',heroClass:'ranger',color:'#ef997c',bot:false}];
const reply=(value:unknown)=>Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(value)}]}],usage:{input_tokens:200,output_tokens:100}});

test('the narrator plan is validated, cached, and falls back to the chapter fixtures',async()=>{
 const game=createGame(players,options), ledger=new BudgetLedger(new MemoryLedger());
 let attempts=0;
 const transport:typeof fetch=async(_url,request)=>{
  attempts++;
  const payload=JSON.parse(String(request?.body));
  assert.equal(payload.text.format.name,'structure');
  assert.equal(JSON.parse(payload.input).chapters.length,3);
  return attempts===1?reply(plan):reply({chapters:[{name:'Injected',rooms:[{...plan.chapters[0]!.rooms[0],parent:0}]},null,null]});
 };
 assert.deepEqual(await new GameAI(config,ledger,transport).planStructures('generated',game),plan);
 assert.deepEqual(await new GameAI(config,ledger,transport).planStructures('generated',game),plan);
 const expected={chapters:Array.from({length:3},(_,i)=>structureFixture(options.seed,options.biome,i))};
 const ai=new GameAI(config,ledger,transport);
 assert.deepEqual(await ai.planStructures('bad',game),expected);
 assert.deepEqual(await ai.planStructures('bad',game),expected);
 assert.deepEqual(await ai.planStructures('opted-out',{...game,options:{...options,aiEnabled:false}}),expected);
 assert.deepEqual(await new GameAI({...config,mode:'fixture'},ledger,transport).planStructures('offline',game),expected);
 assert.equal(attempts,2);
});

test('reviewed chapter recipes win over accepted, omitted and invalid optional plans',async()=>{
 const required={...plan.chapters[0]!,rooms:[
  ...plan.chapters[0]!.rooms,
  {name:'The Cistern',description:'Water gleams.',entrance:'door' as const,terrain:'cavern' as const,parent:0,guarded:false},
 ]};
 const creation={narrator:DEFAULT_GUIDE,hero:{name:'Ari',heroClass:'ranger' as const,color:'#ef997c',personality:['Curious'],background:'A watchful traveler.'},
  story:{title:'The Bell Above',synopsis:'Find the missing bell in the first chapter.',timeline:'After harvest',world:'Wickmarket',
   locations:['The market','The Well House','The dawn road'],biome:'woodland' as const,structures:[{chapter:1,recipe:required}]}};
 const opts={...options,seed:'quest-06cc5269',creation}, game=createGame(players,opts);
 const moved={chapters:[null,required,null]};
 const replaced={chapters:[plan.chapters[0],null,null]};
 for(const generated of [moved,replaced,{chapters:[null]}]){
  const ai=new GameAI(config,new BudgetLedger(new MemoryLedger()),async(_url,request)=>{
   const payload=JSON.parse(String(request?.body));
   assert.deepEqual(JSON.parse(payload.input).requiredChapters,[1]);
   return reply(generated);
  });
  const effective=await ai.planStructures('test',game);
  assert.deepEqual(effective.chapters[0],required);
  assert.ok(effective.chapters.slice(1).every(chapter=>chapter?.name!==required.name));
 }
 const offline=createGame(players,{...opts,aiEnabled:false});
 assert.deepEqual(offline.structure?.site?.recipe,required);
 assert.match(passagesFor(offline)[0].label,/Well House/);
 const later={...opts,creation:{...creation,story:{...creation.story,structures:[{chapter:2,recipe:required}]}}};
 assert.throws(()=>validateOptions({...later,duration:'short'}),/includes every requested/);
 assert.throws(()=>createGame(players,{...later,duration:'short'}),/includes every requested/);
 const before=createGame(players,later),active=before.actors.find(actor=>actor.id===before.activeActorId)!;
 for(const enemy of before.actors.filter(actor=>actor.enemy)){enemy.hp=0;enemy.defeated=true;}
 before.chest.opened=true;
 Object.assign(active,before.exit);
 const after=applyAction(before,active.playerId!,{type:'advance'});
 assert.equal(after.scene,1);
 assert.deepEqual(after.structure?.site?.recipe,required);
 const store=new MemoryRoomStore(), ai=new GameAI(config,new BudgetLedger(new MemoryLedger()),async(_url,request)=>{
  return JSON.parse(String(request?.body)).text.format.name==='structure'?reply(moved):new Response('',{status:503});
 });
 const rooms=new RoomService(store,Date.now,ai);
 const created=await rooms.create({name:'Ari',heroClass:'ranger',options:opts});
 const response=await rooms.command(created.room.code,created.session.token,{version:created.room.version,requestId:'structure-locked',command:{type:'start'}});
 assert.ok('room' in response);
 const {room}=response;
 assert.equal(room.game?.scene,0);
 assert.deepEqual(room.game?.structure?.site?.recipe,required);
 assert.deepEqual(room.game?.structure?.plan?.chapters[0],required);
 assert.deepEqual(reconstructReplay(room.replay!).at(-1),room.game);
});

test('room start records the chosen plan and authenticated traversal is independent and replayable',async()=>{
 const store=new MemoryRoomStore(), ledger=new BudgetLedger(new MemoryLedger());
 let structureRequests=0;
 const ai=new GameAI(config,ledger,async(_url,request)=>{
  if(JSON.parse(String(request?.body)).text.format.name!=='structure')return new Response('',{status:503});
  structureRequests++;return reply(plan);
 });
 const service=new RoomService(store,Date.now,ai);
 const host=await service.create({name:'Ari',heroClass:'ranger',options});
 const guest=await service.join({code:host.session.code,name:'Wren',heroClass:'mage'});
 async function command(session:Session,room:RoomView,command:unknown,requestId=crypto.randomUUID()){
  const result=await service.command(room.code,session.token,{version:room.version,command,requestId});
  assert.ok('room' in result);
  return result.room;
 }
 const ready=await command(guest.session,guest.room,{type:'ready',ready:true});
 const started=await command(host.session,ready,{type:'start'});
 assert.equal(structureRequests,1);
 assert.deepEqual(started.game!.structure?.plan,plan);
 assert.deepEqual(started.replay!.initial.structure?.plan,plan);
 assert.deepEqual(reconstructReplay(started.replay!).at(-1),started.game);
 assert.match(passagesFor(started.game!)[0].label,/Well House/);
 const record=(await store.read(started.code))!;
 const game=record.room.game!, actor=game.actors.find(a=>a.id===game.activeActorId)!;
 const leader=actor.playerId===host.session.playerId?host.session:guest.session;
 const other=leader===host.session?guest.session:host.session;
 for(const foe of game.actors.filter(a=>a.enemy)){foe.hp=0;foe.defeated=true;}
 Object.assign(actor,passagesFor(game)[0].at);
 record.room.replay=newReplay(game,false);
 assert.ok(await store.compareAndSwap(started.code,record.revision,record));
 const action={type:'action',action:{type:'passage',passageId:0}};
 await assert.rejects(command(leader,started,{type:'action',action:{type:'passage',passageId:4}}),/valid passage/);
 await assert.rejects(command(other,started,action),/your turn/);
 const id=crypto.randomUUID(), entered=await command(leader,started,action,id);
 assert.equal(boardName(entered.game!),'The Rope Room');
 assert.equal(entered.game!.actors.filter(a=>!a.enemy).length,2);
 assert.equal(boardName(playerBoard(entered.game!,other.playerId)),game.sceneName);
 assert.equal((await command(leader,started,action,id)).replay!.commands.length,1);
 const restored=await new RoomService(store).get(started.code,other.token);
 assert.ok('room' in restored);
 assert.deepEqual(restored.room.game,entered.game);
 assert.deepEqual(reconstructReplay(restored.room.replay!).at(-1),entered.game);
 const returned=await command(leader,entered,{type:'action',action:{type:'passage',passageId:-1}});
 assert.equal(boardName(returned.game!),game.sceneName);
 assert.deepEqual(reconstructReplay(returned.replay!).at(-1),returned.game);
 const atGateway=(await store.read(started.code))!;
 const before=atGateway.room.game!;
 before.chest.opened=true;before.relics=1;
 const advancing=before.actors.find(a=>a.playerId===leader.playerId)!;
 Object.assign(advancing,before.exit);
 atGateway.room.replay=newReplay(before,false);
 assert.ok(await store.compareAndSwap(started.code,atGateway.revision,atGateway));
 const next=await command(leader,returned,{type:'action',action:{type:'advance'}});
 assert.equal(next.game!.scene,1);
 assert.equal(playerBoard(next.game!,other.playerId).scene,0);
 const previous=await command(leader,next,{type:'action',action:{type:'passage',passageId:PREVIOUS_CHAPTER}});
 assert.equal(previous.game!.scene,0);
 assert.equal(previous.game!.relics,1);
 assert.deepEqual(reconstructReplay(previous.replay!).at(-1),previous.game);
 assert.equal(structureRequests,1);
});
