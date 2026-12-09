import {test} from 'node:test';
import {FOE_ROLE} from '../game/tactics.ts';
import assert from 'node:assert/strict';
import {DEFAULT_OPTIONS,type RoomView,type Session} from '../game/types.ts';
import {gameMasterProfile} from '../game/game-master.ts';
import type {StoryBlueprint} from '../game/creation.ts';
import {reconstructReplay} from '../game/replay.ts';
import {RoomService} from './rooms.ts';
import {MemoryRoomStore} from './room-store.ts';
import {BudgetLedger,MemoryLedger} from './ai-ledger.ts';
import {GameAI} from './ai-service.ts';

test('a hosted realm starts from the reviewed plan and shares the Game Master’s name with all seats and replay',async()=>{
 const requests:string[]=[];
 const config={mode:'openai',enabled:'I_ACCEPT_SMALL_API_CHARGES',key:'mock-only'};
 const ai=new GameAI(config,new BudgetLedger(new MemoryLedger()),async(_url,init)=>{requests.push(JSON.parse(String(init?.body)).text.format.name);throw Error('Use fixture narration');});
 const store=new MemoryRoomStore(), rooms=new RoomService(store,Date.now,ai);
 const narrator=gameMasterProfile('severe','Maris Vale');
 const story:StoryBlueprint={world:'Veyra',biome:'coast',title:'The Bell Road',synopsis:'Keep the lanterns lit for returning sailors.',
  timeline:'Before the last tide',locations:['The Saltwall'],encounters:[{chapter:1,enemies:[{name:'Glass wolf',art:'wolf',role:'melee'}],event:null}],allowOptionalStructures:true};
 const hero={name:'Ren',heroClass:'knight' as const,color:'#edcf75',background:'A traveler seeking safe harbor.',personality:['Patient']};
 const host=await rooms.create({name:hero.name,heroClass:hero.heroClass,options:{...DEFAULT_OPTIONS,biome:story.biome,aiEnabled:true,companions:0,creation:{narrator,story,hero}}});
 const guest=await rooms.join({code:host.session.code,name:'Scout',heroClass:'ranger'});
 const command=(session:Session,room:RoomView,command:unknown)=>rooms.command(session.code,session.token,{requestId:crypto.randomUUID(),version:room.version,command});
 const ready=await command(guest.session,guest.room,{type:'ready',ready:true});assert.ok('room' in ready);
 const started=await command(host.session,ready.room,{type:'start'});assert.ok('room' in started);
 assert.deepEqual(requests,['narrate']);
 assert.deepEqual(started.room.game?.options.creation?.story,story);
 assert.ok(started.room.game?.actors.some(actor=>actor.name.startsWith('Glass wolf')&&actor.realmArt==='wolf'&&actor.speed===5+FOE_ROLE[actor.role!].speed));
 const view=await rooms.get(guest.session.code,guest.session.token);assert.ok('room' in view);
 assert.deepEqual(view.room.game?.options.creation?.narrator,narrator);
 assert.deepEqual(reconstructReplay(started.room.replay!).at(-1),started.room.game);
});
