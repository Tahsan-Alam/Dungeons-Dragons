'use client';
import {gameMasterName} from '../../game/game-master';
import {gameMasterLabel} from './GameMasterArt';
import {boardName} from '../../game/structure-board';
import {useEffect,useRef,useState} from 'react';
import type {GameState,RoomView,Session} from '../../game/types';
import {currentNarration} from '../../game/ai';
import GameMasterScene from './GameMasterScene';
import {askGameMaster,suggestedQuestions} from './ask-game-master';
import {guidancePosition,isTurnQuestion} from '../../game/guidance';
import TurnAdvice,{type PreviewTurn} from './TurnAdvice';
import type {Exchange} from './narrator-thread';
import {Icon} from './Art';
import {trialOptions} from '../../game/trials';
import type {TrialAction} from '../../game/types';
import IdeaDesk from './IdeaDesk';

const ROMAN=['I','II','III','IV','V'];

/** Ask the Game Master, standing in the encounter's place. Numbered questions that fit the moment, or your own.
    Questions are free. Only an explicit skill roll changes the game. */
export default function AskScene({game,room,session,thread,reading,talking=false,onExchange,onListen,onDialogue,onClose,startIdea=false,onTrial,onPreview}:{startIdea?:boolean;onTrial?:(action:TrialAction)=>Promise<boolean>;onPreview?:PreviewTurn;game:GameState;room:RoomView|null;session:Session|null;thread:Exchange[];reading:React.ReactNode;talking?:boolean;onExchange:(question:string,answer:string,local:boolean)=>void;onListen?:(line:string)=>void;onDialogue:()=>void;onClose:()=>void}){
 const profile=game.options.creation?.narrator;
 const [trying,setTrying]=useState(startIdea);
 const hero=game.actors.find(a=>a.playerId===(session?.playerId??'you'));
 const plans=hero?trialOptions(game,hero):[];
 const incident=plans.find(p=>p.prompt);
 const narrator=gameMasterName(profile)??'The storyteller';
 const[custom,setCustom]=useState(false),[text,setText]=useState(''),[pending,setPending]=useState(''),[failed,setFailed]=useState(''),[pick,setPick]=useState(0);
 const request=useRef<AbortController|null>(null),input=useRef<HTMLInputElement>(null),reply=useRef<HTMLDivElement>(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 useEffect(()=>{if(custom)input.current?.focus()},[custom]);
 const questions=suggestedQuestions(game),last=thread.at(-1);
 const earlier=last?.position!==undefined&&last.position!==guidancePosition(game);
 async function ask(prompt:string){
  if(!prompt.trim()||pending)return;
  request.current?.abort();const controller=new AbortController();request.current=controller;
  setPending(prompt.trim());setFailed('');
  // A phone can be scrolled down to the choices. Bring the pending answer back into view.
  reply.current?.focus({preventScroll:true});reply.current?.scrollIntoView({block:'start'});
  try{const {answer,local}=await askGameMaster({game,room,session,prompt:prompt.trim(),signal:controller.signal});if(!controller.signal.aborted){onExchange(prompt.trim(),answer,local);setText('');setCustom(false)}}
  catch{if(!controller.signal.aborted)setFailed(prompt.trim())}
  finally{if(request.current===controller){request.current=null;setPending('')}}
 }
 function keys(e:React.KeyboardEvent){if(trying||custom||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;const n=Number(e.key);if(n>=1&&n<=questions.length){e.preventDefault();setPick(n-1);void ask(questions[n-1])}}
 const chapter=`Chapter ${ROMAN[game.scene]??game.scene+1} · ${boardName(game)}`;
 return <GameMasterScene game={game} label={`Ask ${narrator}`} title={`Ask ${narrator}`} eyebrow={chapter} talking={talking} onClose={onClose} className="gm-ask" action="Return to the encounter" onKeyDown={keys}>
  {trying&&plans.length?<IdeaDesk key={guidancePosition(game)} plans={plans} room={room} session={session}
   onTrial={onTrial} onBack={()=>setTrying(false)} onClose={onClose}/>:<div className="gm-ask-grid">
   <div className="gm-ask-reply" ref={reply} tabIndex={-1}>
    <div className="gm-ask-head"><span className="gm-speaker">{gameMasterLabel(profile)??narrator}</span><button type="button" className="gm-secondary small" onClick={onDialogue}>Dialogue Log</button></div>
    <div role="status" aria-live="polite" aria-atomic="true" className="gm-ask-status">
     {pending?<><p className="gm-asked">You asked: <span>{pending}</span></p><p className="gm-waiting"><i/><i/><i/>Waiting for {narrator}…</p></>
     :failed?<div className="gm-failed"><p>{narrator} couldn’t answer just now. Your question is kept.</p><button type="button" className="gm-secondary small" onClick={()=>void ask(failed)}>Try again</button></div>
     :last?<><p className="gm-asked">You asked: <span>{last.question}</span></p><p className="gm-line">“{last.answer}”</p><small className="gm-note">{last.local?'Built-in guidance':'AI guidance'}{earlier?' · Board has changed':''}</small>
      <div className="gm-answer-tools">
       {!earlier&&onPreview&&isTurnQuestion(last.question)?<TurnAdvice game={game} playerId={session?.playerId??'you'} onPreview={onPreview} compact/>:null}
       {onListen?<button type="button" className="gm-link" onClick={()=>onListen(last.answer)}><Icon name="sound" size={14}/>Device voice</button>:null}
      </div></>
     :<><p className="gm-line">“{currentNarration(game)}”</p>{reading}</>}
    </div>
   </div>
   <div className="gm-ask-choices">
    {custom?<form className="gm-custom" onSubmit={e=>{e.preventDefault();void ask(text)}}>
     <label htmlFor="ask-own">What do you ask?</label>
     <input ref={input} id="ask-own" type="text" maxLength={400} value={text} onChange={e=>setText(e.target.value)} placeholder="Ask about this chapter…" disabled={!!pending}/>
     <div className="gm-actions left"><button type="submit" className="gm-primary small" disabled={!!pending||!text.trim()}>Speak</button><button type="button" className="gm-link" onClick={()=>setCustom(false)}>Back to choices</button></div>
    </form>:<>
     {plans.length?<button type="button" className="gm-secondary gm-idea" disabled={!!pending||!onTrial} onClick={()=>setTrying(true)}>
      Try an idea{incident?' · '+incident.label:''}</button>:null}
     <div role="group" aria-label="Questions" className="gm-choices">{questions.map((q,i)=><button key={q} type="button" className={`gm-choice${i===pick?' picked':''}`} disabled={!!pending} onClick={()=>{setPick(i);void ask(q)}}><span>{i+1}.</span>{q}</button>)}</div>
     <button type="button" className="gm-link" onClick={()=>setCustom(true)}>Ask something else</button>
    </>}
   </div>
  </div>}
 </GameMasterScene>;
}
