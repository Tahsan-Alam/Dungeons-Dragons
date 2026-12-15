import type {GameState,RoomView,Session} from '../../game/types';
import {guidanceFixture} from '../../game/guidance.ts';
import {currentRoom} from '../../game/structure-board.ts';
import {localActors} from '../../game/travel.ts';
import {teamTactics} from '../../game/tactics.ts';
import {matchIdea,type TrialPlan} from '../../game/trials.ts';
import type {LegalChoice} from '../../game/legal-actions.ts';
import {recall} from '../../game/deeds.ts';

type Assistance={reply?:string;source?:'openai'|'fixture';audio?:string|null;version?:number;choice?:LegalChoice|null};

async function assist(session:Session,version:number,input:{audio:true}|{text:string;guidance:true}|{text:string;idea:true},signal?:AbortSignal):Promise<Assistance>{
 const response=await fetch(`/api/rooms/${session.code}/assist`,{method:'POST',
  headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.token}`},
  body:JSON.stringify({version,...input}),signal:AbortSignal.any([...(signal?[signal]:[]),AbortSignal.timeout('audio' in input?65_000:20_000)])});
 if(!response.ok)throw new Error('Guidance unavailable');
 const data:Assistance=await response.json();
 if(data.version!==version)throw new Error('This turn has changed');
 return data;
}

/** Suggestions are previews only. Never submit a provider's action or outcome. */
export async function interpretIdea(text:string,plans:TrialPlan[],session:Session|null,room:RoomView|null,signal:AbortSignal){
 const local=matchIdea(text,plans);
 if(local||!session||!room||room.game?.options.aiEnabled!==true)return local;
 try{
  const {choice}=await assist(session,room.version,{text,idea:true},signal);
  const action=choice?.action;
  if(action?.type==='trial')return plans.find(p=>p.action.skill===action.skill&&p.action.subjectId===action.subjectId);
 }catch(error){if(signal.aborted)throw error}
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

/** Keep all three prompts in reach on a phone. Only the full question is sent. */
export function suggestedQuestions(game:GameState) {
 const foes=localActors(game).some(a=>a.enemy&&!a.defeated&&a.hp>0);
 const first=recall(game)?{label:'Our choices?',question:'What do you remember about our choices?'}
  :foes?{label:'Guardians?',question:'What do you know about the guardians?'}
  :currentRoom(game)?{label:'Way back?',question:'How do I get back to the chapter?'}
  :!game.chest.opened?{label:'Loot?',question:'What’s in the chest?'}
  :{label:'Gateway?',question:'How do I reach the gateway?'};
 const team=teamTactics(game)&&foes&&localActors(game).filter(a=>!a.enemy&&a.hp>0&&!a.defeated).length>1;
 return [first,{label:'What next?',question:'What should I do next?'},team?
  {label:'Teamwork?',question:'How can we work together?'}:{label:'Rules?',question:'How do I play?'}];
}
