'use client';
import {PLAYER_PROMPT_LIMIT} from '../../game/player-prompt.ts';
import {useEffectEvent,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {BookOpen,Maximize2,Minimize2,Send,X} from 'lucide-react';
import {gameMasterName} from '../../game/game-master';
import {GuideImage} from './GameMasterArt';
import type {GameState,RoomView,Session,TrialAction} from '../../game/types';
import {currentNarration} from '../../game/ai';
import {askGameMaster,suggestedQuestions} from './ask-game-master';
import {guidancePosition,isTurnQuestion} from '../../game/guidance';
import TurnAdvice,{type PreviewTurn} from './TurnAdvice';
import type {Exchange} from './narrator-thread';
import {Icon} from './Art';
import {trialOptions} from '../../game/trials';
import IdeaDesk from './IdeaDesk';
import {useOpenCue} from './sound/useCue';
import './gm-scene.css';
import './gm-chat.css';

type Props={
 game:GameState;room:RoomView|null;session:Session|null;thread:Exchange[];busy:boolean;
 chatControls:ReactNode;reading:ReactNode;talking:boolean;paused:boolean;
 startIdea?:boolean;onTrial?:(action:TrialAction)=>Promise<boolean>;onPreview?:PreviewTurn;
 command:(command:{type:'ask';text:string})=>Promise<unknown>;
 onExchange:(question:string,answer:string,local:boolean)=>void;onListen?:(line:string)=>void;
 onDialogue:()=>void;onClose:()=>void;
};

/** A non-modal conversation next to the board. Only the explicit trial roll spends an action. */
export default function AskScene({game,room,session,thread,reading,talking,paused,chatControls,busy,command,onExchange,onListen,onDialogue,onClose,startIdea=false,onTrial,onPreview}:Props){
 const profile=game.options.creation?.narrator;
 const narrator=gameMasterName(profile)??'Game Master';
 const playerId=session?.playerId??'you';
 const hero=game.actors.find(a=>a.playerId===playerId);
 const plans=hero?trialOptions(game,hero):[];
 const incident=plans.find(p=>p.prompt);
 const [trying,setTrying]=useState(startIdea),[expanded,setExpanded]=useState(false);
 const [text,setText]=useState(''),[pending,setPending]=useState(''),[failed,setFailed]=useState('');
 const [listening,setListening]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null),log=useRef<HTMLDivElement>(null),request=useRef<AbortController|null>(null);
 const questions=suggestedQuestions(game),last=thread.at(-1);
 const trial=trying&&plans.length>0,lastId=last?.id;
 const position=guidancePosition(game);
 const phase=pending?'Thinking':paused?'Paused':talking?'Speaking':listening?'Listening':room?'Party chat':'Your guide';
 const disabled=!!pending||busy;
 useOpenCue('ui-book-open','ui-close');
 const exit=useEffectEvent(onClose);
 useLayoutEffect(()=>{
  const previous=document.activeElement;
  const el=dialog.current;
  el?.show();
  function escape(e:KeyboardEvent){
   if(e.key==='Escape'&&!e.defaultPrevented&&!document.querySelector('dialog:modal')){
    e.preventDefault();exit();
   }
  }
  document.addEventListener('keydown',escape);
  return ()=>{
   request.current?.abort();
   document.removeEventListener('keydown',escape);
   const restore=el?.contains(document.activeElement);
   el?.close();
   if(restore&&previous instanceof HTMLElement)previous.focus({preventScroll:true});
  };
 },[]);
 useLayoutEffect(()=>{
  if(!trial&&log.current&&(lastId||pending||failed))log.current.scrollTop=log.current.scrollHeight;
 },[lastId,trial,pending,failed]);
 async function ask(prompt:string){
  const question=prompt.trim();
  if(!question||disabled||request.current)return;
  const controller=new AbortController();
  request.current=controller;
  setPending(question);setFailed('');
  try{
   if(room){
    // The one command generates and broadcasts the reply to every seat, including ours.
    if(!await command({type:'ask',text:question}))throw new Error('Question not sent');
   }else{
    const result=await askGameMaster({game,room:null,session:null,prompt:question,signal:controller.signal});
    if(!controller.signal.aborted)onExchange(question,result.answer,result.local);
   }
   if(!controller.signal.aborted&&question===text.trim())setText('');
  }catch{if(!controller.signal.aborted)setFailed(question)}
  finally{request.current=null;if(!controller.signal.aborted)setPending('')}
 }
 function keys(e:React.KeyboardEvent){
  if(trial||e.altKey||e.ctrlKey||e.metaKey||e.repeat||e.target instanceof HTMLInputElement)return;
  const n=Number(e.key);
  if(n>=1&&n<=questions.length){e.preventDefault();void ask(questions[n-1].question)}
 }
 return <dialog ref={dialog} className="gm-scene realm gm-ask gm-chat" data-expanded={expanded} data-phase={phase} aria-label={'Ask '+narrator} onKeyDown={keys}>
  <header className="gm-chat-head">
   <div className="gm-figure" aria-hidden="true"><GuideImage profile={profile}/></div>
   <div className="gm-title">
    <strong>{narrator}</strong>
    <span role="status"><i aria-hidden="true"/>{phase}{phase==='Thinking'?'…':''}</span>
   </div>
   <button type="button" aria-label="Dialogue Log" title="Dialogue Log" onClick={onDialogue}><BookOpen size={17}/></button>
   <button type="button" aria-label={expanded?'Compact chat':'Expand chat'} title={expanded?'Compact chat':'Expand chat'} onClick={()=>setExpanded(!expanded)}>{expanded?<Minimize2 size={17}/>:<Maximize2 size={17}/>}</button>
   <button type="button" aria-label={trial?'Close chat':'Return to the encounter'} title="Close chat" onClick={onClose}><X size={20}/></button>
  </header>
  <section className="gm-panel">
   <div className="gm-body" ref={log}>
    {trial?<IdeaDesk key={position} plans={plans} room={room} session={session} onTrial={onTrial} onBack={()=>setTrying(false)} onClose={onClose}/>:
      <div role="log" className="gm-history" aria-label={'Conversation with '+narrator} tabIndex={0}>
       {!thread.length&&!pending?<div className="gm-greeting"><p className="gm-line">“{currentNarration(game)}”</p>{reading}</div>:null}
       {thread.map(entry=>{
        const earlier=entry.position!==undefined&&entry.position!==position;
        const mine=!entry.playerId||entry.playerId===playerId;
        return <div key={entry.id} className="gm-exchange">
         <p className="gm-asked"><b>{entry.name??'You'}</b><span>{entry.question}</span></p>
         <p className="gm-line">“{entry.answer}”</p>
         <div className="gm-answer-tools">
          <small className="gm-note">{entry.local?'Built-in guidance':'AI guidance'}{earlier?' · Board has changed':''}</small>
          {onListen?<button type="button" className="gm-link" aria-label={'Read reply to '+entry.question} onClick={()=>onListen(entry.answer)}><Icon name="sound" size={14}/>Listen</button>:null}
          {mine&&entry===last&&!earlier&&onPreview&&isTurnQuestion(entry.question)?<TurnAdvice game={game} playerId={playerId} onPreview={onPreview} compact/>:null}
         </div>
        </div>;
       })}
       {pending?<p className="gm-asked"><b>You</b><span>{pending}</span></p>:null}
       {failed?<div className="gm-failed"><p>Couldn’t send “{failed}”.</p><button type="button" className="gm-secondary small" disabled={disabled} onClick={()=>void ask(failed)}>Try again</button></div>:null}
      </div>}
   </div>
   {trial?<footer className="gm-actions">{chatControls}<button type="button" className="gm-primary" onClick={onClose}>Return to the encounter</button></footer>:
    <footer>
     <div className="gm-chat-bar">
      {chatControls}
      {plans.length?<button type="button" className="gm-secondary small gm-idea" disabled={disabled||!onTrial} title={incident?.label} onClick={()=>setTrying(true)}>Try an idea</button>:null}
     </div>
     <div role="group" aria-label="Questions" className="gm-chips">
      {questions.map(({question,label})=><button key={question} type="button" title={question} aria-label={question} disabled={disabled} onClick={()=>void ask(question)}>{label}</button>)}
     </div>
     <form className="gm-custom" onSubmit={e=>{e.preventDefault();void ask(text)}}>
      <input id="ask-own" aria-label="What do you ask?" maxLength={PLAYER_PROMPT_LIMIT} value={text} onChange={e=>setText(e.target.value)} onFocus={()=>setListening(true)} onBlur={()=>setListening(false)}
       placeholder={room?'Ask in party chat…':'Ask about this chapter…'} disabled={!!pending}/>
      <button type="submit" className="gm-primary" aria-label="Speak" title="Send question" disabled={disabled||!text.trim()}><Send size={17}/></button>
     </form>
    </footer>}
  </section>
 </dialog>;
}
