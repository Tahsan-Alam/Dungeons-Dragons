import type {GameState,RoomView,Session} from '../../game/types';
import {guidanceFixture} from '../../game/guidance.ts';
import {currentRoom} from '../../game/structure-board.ts';
import {localActors} from '../../game/travel.ts';

type Assistance={reply?:string;source?:'openai'|'fixture';audio?:string|null;version?:number};

async function assist(session:Session,version:number,input:{audio:true}|{text:string;guidance:true},signal?:AbortSignal):Promise<Assistance>{
 const response=await fetch(`/api/rooms/${session.code}/assist`,{method:'POST',
  headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.token}`},
  body:JSON.stringify({version,...input}),signal:AbortSignal.any([...(signal?[signal]:[]),AbortSignal.timeout(20_000)])});
 if(!response.ok)throw new Error('Guidance unavailable');
 const data:Assistance=await response.json();
 if(data.version!==version)throw new Error('This turn has changed');
 return data;
}

/** The server selects the committed caption. Clients cannot submit arbitrary text for paid speech. */
export async function requestReading(session:Session,version:number,signal:AbortSignal){
 const {audio}=await assist(session,version,{audio:true},signal);
 return typeof audio==='string'&&audio.startsWith('data:audio/wav;base64,')?audio:null;
}

/** Asks the Game Master a question. Solo play answers from the game's own guidance; a party asks the room's
    narrator and falls back to that guidance when it is unavailable. Never changes the game. */
export async function askGameMaster({game,room,session,prompt,signal}:{game:GameState;room:RoomView|null;session:Session|null;prompt:string;signal?:AbortSignal}):Promise<{answer:string;local:boolean}> {
 const local=guidanceFixture(game,prompt,session?.playerId??'you');
 if(!session||!room||game.options.aiEnabled===false)return {answer:local,local:true};
 try{
  const data=await assist(session,room.version,{text:prompt,guidance:true},signal);
  return {answer:data.reply||local,local:!data.reply||data.source!=='openai'};
 }catch(error){
  if(signal?.aborted)throw error;
  return {answer:local,local:true};
 }
}

/** Three questions that fit the moment: the first follows the encounter, then what to do and how to play. */
export function suggestedQuestions(game:GameState):string[] {
 const foes=localActors(game).some(a=>a.enemy&&!a.defeated&&a.hp>0);
 const first=foes?'What do you know about the guardians?':currentRoom(game)?'How do I get back to the chapter?':!game.chest.opened?'What’s in the chest?':'How do I reach the gateway?';
 return [first,'What should I do next?','How do I play?'];
}
