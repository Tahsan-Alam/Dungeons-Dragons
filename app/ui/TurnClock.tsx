'use client';
import {useEffect,useState} from 'react';
import {Hourglass} from 'lucide-react';
import {DEFAULT_TIMER,REMINDER_MS,TURN_TIMERS} from '../../game/party';
import type {RoomView,Session} from '../../game/types';
import './turn-clock.css';

interface ClockProps {
 room:RoomView;
 session:Session;
 busy:boolean;
 command:(change:unknown)=>unknown;
}

export function TurnPaceSettings({room,session,busy,command}:ClockProps){
 const seconds=room.pace?.seconds??DEFAULT_TIMER;
 return <div className="pace-setting">
  <label><Hourglass size={16}/>Turn timer
   {room.hostId===session.playerId?<select value={seconds} disabled={busy} onChange={e=>command({type:'pace',seconds:Number(e.target.value)})}>
    {TURN_TIMERS.map(s=><option key={s} value={s}>{s?`${s} seconds`:'Off'}</option>)}
   </select>:<strong>{seconds?`${seconds}s`:'Off'}</strong>}
  </label>
  <small>{!seconds?'Reminders only. No turns are skipped.':'After one idle minute, another player can start the timer. At zero, a bot guards if possible and ends just that turn.'}</small>
 </div>;
}

export function TurnClock({room,session,busy,command}:ClockProps){
 const {game,pace,checkedAt}=room;
 const actor=game?.actors.find(a=>a.id===game.activeActorId);
 const mine=actor?.playerId===session.playerId;
 // Anchor the display to the latest poll. Only the server can advance a turn.
 const [clock,setClock]=useState(checkedAt??pace?.since??0);
 useEffect(()=>{
  if(!pace||!checkedAt)return;
  const start=performance.now();
  const tick=()=>setClock(checkedAt+performance.now()-start);
  tick();
  const timer=setInterval(tick,500);
  return ()=>clearInterval(timer);
 },[checkedAt,pace]);
 if(!pace||game?.status!=='playing'||room.players.filter(p=>!p.bot).length<2)return null;
 if(pace.assisted&&clock-pace.since<5400)return <div className="turn-clock" role="status">The timer ran out. A bot finished {pace.assisted}’s turn.</div>;
 if(actor?.bot||!actor?.playerId||actor.enemy||(!pace.deadline&&clock-pace.since<REMINDER_MS))return null;
 const left=pace.deadline?Math.max(0,Math.ceil((pace.deadline-clock)/1000)):null;
 if(!mine&&!pace.seconds)return null;
 return <div className="turn-clock" role="status">
  <Hourglass size={18}/>
  <span><strong>{mine?'Still your turn':`Waiting for ${actor.name}`}</strong>
   <small>{left!==null?`Bot will finish this turn in ${left}s`:mine?'Take an action when you’re ready.':'Idle for a minute. At zero a bot will finish this turn.'}</small>
  </span>
  {mine?<button disabled={busy} onClick={()=>command({type:'resumeTurn'})}>I’m here</button>:left===null?<button disabled={busy} onClick={()=>command({type:'countdown'})}>Start {pace.seconds}s timer</button>:null}
 </div>;
}
