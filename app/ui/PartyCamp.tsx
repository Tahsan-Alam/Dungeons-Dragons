'use client';
import {TurnPaceSettings} from './TurnClock';
import {WorldImage} from './WorldInk';
import {PresenceMark} from './Presence';
import {seatPresence} from '../../game/party';
import {useChangeCue} from './sound/useCue';
import {useEffect,useRef,useState} from 'react';
import type {CSSProperties} from 'react';
import type {RoomPlayer,RoomView,Session} from '../../game/types';
import {CLASS_INFO} from '../../game/types';
import {HEROES,HERO_ART_RATIO} from '../../game/presets';
import {openSeats,partyInviteUrl} from './party';
import {InviteDialog,MoveHero} from './PartyDevices';
import Modal from './Modal';
import {Icon} from './Art';
import {RealmButton,Portrait,Check} from './RealmKit';
import {GameMasterPortrait,gameMasterArt,gameMasterLabel} from './GameMasterArt';
import {gameMasterName,gameMasterPolicy} from '../../game/game-master';
import {CUSTOM_FACE,customHeroArt} from './hero-figure';
import {paintedFigure,usePaintedTick} from './painted-portrait';
import './party-camp.css';

/* Party camp: the party stands in a shallow arc around one fire. Positions are in the 1280 × 720 scene's coordinates.
   The inner pair stands a step back; the outer heroes stay inside the firelight. */
const SLOTS:[x:number,feet:number,depth:0|1|2][]=[[450,516,1],[670,516,1],[340,536,0],[790,536,0],[230,550,0],[900,550,0],[130,562,0],[395,492,2],[725,492,2],[285,496,2]];
const HEIGHT=[260,244,228];
const pct=(v:number,of:number)=>`${(v/of*100).toFixed(3)}%`;

/** Place the same figure used by the seat portrait on the camp stage. */
function CampFigure({art,wide,slot}:{art:string;wide:boolean;slot:[number,number,0|1|2]}){
 const [x,feet,depth]=slot,h=HEIGHT[depth];
 const w=h*HERO_ART_RATIO,left=x-(wide?0.58:0.5)*w,top=feet-0.955*h;
 const box={left:pct(left,1280),top:pct(top,720),width:pct(w,1280),height:pct(h,720),zIndex:10+depth*-3+Math.round(feet/40)} as CSSProperties;
 return <>
  <span className="camp-contact" style={{left:pct(x-(wide?50:32),1280),top:pct(feet-6,720),width:pct(wide?100:64,1280)}} aria-hidden="true"/>
  <span className="camp-figure" style={box} aria-hidden="true"><img src={art} alt=""/></span>
 </>;
}

export default function PartyCamp({room,session,busy,command,onMenu,reconnecting,onEdit}:{onEdit:(kind:'hero'|'quest')=>void;room:RoomView;session:Session;busy:boolean;command:(c:unknown)=>unknown;onMenu:()=>void;reconnecting:boolean}){
 const host=room.hostId===session.playerId,me=room.players.find(p=>p.id===session.playerId);
 const [dialog,setDialog]=useState<'invite'|'move'|null>(null);
 const [removeId,setRemoveId]=useState<string|null>(null);
 const removing=host&&room.players.find(p=>p.id===removeId&&!p.bot&&p.id!==session.playerId);
 const [copied,setCopied]=useState(false),[copyFailed,setCopyFailed]=useState(false),[confirmLeave,setConfirmLeave]=useState(false),[canShare,setCanShare]=useState(false);
 const copyTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>()=>{if(copyTimer.current)clearTimeout(copyTimer.current)},[]);
 // The system share sheet exists mostly on phones; it is detected after mount so the first render matches everywhere.
 // eslint-disable-next-line react-hooks/set-state-in-effect
 useEffect(()=>{setCanShare(typeof navigator.share==='function')},[]);
 const story=room.options.creation?.story,title=room.preparing?'Gather your party':story?.title||'The lost lantern',seats=openSeats(room.players.length);
 const narrator=room.options.creation?.narrator,gm=gameMasterArt(narrator).legacy,policy=gameMasterPolicy(narrator);
 const inviteUrl=()=>partyInviteUrl(location.origin,room.code);
 async function copy(){try{await navigator.clipboard.writeText(inviteUrl());setCopied(true);setCopyFailed(false);if(copyTimer.current)clearTimeout(copyTimer.current);copyTimer.current=setTimeout(()=>setCopied(false),2500)}catch{setCopyFailed(true)}}
 async function share(){try{await navigator.share({title:'Painted Realms',text:`Join my party for “${title}”. Party code: ${room.code}`,url:inviteUrl()})}catch(error){/* Closing the share sheet is not a failure. */if((error as Error)?.name!=='AbortError')void copy()}}
 useChangeCue(room.players.length,'ui-join');useChangeCue(room.players.filter(p=>p.ready).length,'ui-latch');
 const ready=room.players.filter(p=>p.ready),waiting=room.players.filter(p=>!p.ready).map(p=>p.name),canStart=!room.preparing&&waiting.length===0;
 const waitingText=waiting.length?`Waiting for ${waiting.length>2?`${waiting.slice(0,2).join(', ')} and ${waiting.length-2} more`:waiting.join(' and ')}`:'Everyone is ready';
 // The creator's painting belongs to the first player, as in createGame.
 usePaintedTick();
 const party=room.players.map((p,i)=>{
  const hero=p.heroId?HEROES.find(h=>h.id===p.heroId):undefined;
  const figure=paintedFigure(p.customHero?.portrait??(i===0?room.options.creation?.hero.portrait:undefined))??hero;
  return {p,art:figure?.art??customHeroArt({...p,look:p.customHero?.look??(i===0?room.options.creation?.hero.look:undefined)}),face:figure?.face??CUSTOM_FACE,wide:hero?.id==='mira'&&figure===hero};
 });
 const presence=(p:RoomPlayer)=>seatPresence(p,reconnecting?undefined:room.checkedAt);
 const status=(p:RoomPlayer)=>p.ready?<span className="camp-ready"><Check size={11}/>Ready</span>:<span className="camp-not-ready"><span aria-hidden="true"/>{p.editing?p.id===room.hostId&&room.preparing?'Creating quest':'Editing':room.preparing?'In camp':'Not ready'}</span>;
 const remove=(p:RoomPlayer)=>host&&p.id!==session.playerId?<button type="button" className="camp-remove" aria-haspopup={p.bot?undefined:'dialog'} aria-label={`Remove ${p.name}`} data-tooltip={`Remove ${p.name}`} disabled={busy} onClick={()=>p.bot?command({type:'remove',playerId:p.id}):setRemoveId(p.id)}><Icon name="close" size={16}/></button>:null;

 return <div className="lobby-screen camp-scroll"><main className="realm camp" aria-labelledby="camp-title">
  <div className="camp-scroll-area">
   <header className="camp-title">
    <div className="camp-heading">
     <p className="realm-eyebrow">Party camp</p>
     <h1 id="camp-title">{title}</h1>
     <p className="camp-meta">{room.preparing?'Invite friends now. Everyone can choose a hero while the host prepares the quest.':`${narrator?'Told by '+gameMasterName(narrator):'Your narrator'} · ${room.options.rules==='simple'?'Streamlined rules':'Classic rules'}`}</p>
    </div>
    <div className="camp-leave-row">
     <button type="button" className="switch-link" disabled={busy} aria-haspopup="dialog" onClick={()=>setDialog('move')}>Switch devices</button>
     <RealmButton small disabled={busy} aria-haspopup="dialog" onClick={()=>setConfirmLeave(true)}>Leave party</RealmButton>
    </div>
   </header>
   <div className="camp-content">
    <div className="camp-story">
     <div className="camp-art">
      <div className="camp-stage">
       <WorldImage story={room.options.creation?.story} className="camp-scene" src="/art/scenes/camp.svg" alt=""/>
       <img className="camp-fire" src="/art/scenes/campfire.svg" alt="" style={{left:pct(560-70,1280),top:pct(536-112,720),width:pct(140,1280)}}/>
       {party.slice(0,SLOTS.length).map(({p,art,wide},i)=><CampFigure key={p.id} art={art} wide={wide} slot={SLOTS[i]}/>)}
      </div>
     </div>
     <section className="camp-prep realm-panel" aria-label="Party setup">
      <div className="camp-tasks">
       <span><b>{room.preparing?'Quest setup':'Your hero'}</b><small>{room.preparing?host?'Choose your guide, world and hero.':'The host is preparing the adventure.':`${me?.name} · ${me&&CLASS_INFO[me.heroClass].name}`}</small></span>
       <div className="camp-leave-row">
        {host&&!room.preparing?<RealmButton small disabled={busy} onClick={()=>onEdit('quest')}>Edit quest</RealmButton>:null}
        {!room.preparing?<RealmButton small disabled={busy} onClick={()=>onEdit('hero')}>Edit hero</RealmButton>:null}
       </div>
      </div>
      <TurnPaceSettings room={room} session={session} command={command} busy={busy}/>
     </section>
     <section className="camp-gm realm-panel" aria-label="Game Master">
      {narrator?<GameMasterPortrait profile={narrator} size={46}/>:null}
      <p><span className="realm-eyebrow">{gameMasterLabel(narrator)??'Your narrator'}</span>“{room.preparing?'Share the six letters by the fire. The adventure begins when everyone is ready.':policy?.opening??gm?.lines.setOut??story?.synopsis??'Gather round the fire. When everyone is ready, the road begins.'}”</p>
     </section>
    </div>
    <div className="camp-party">
     <section className="camp-invite realm-panel" aria-label="Invite">
      <p className="realm-eyebrow">Party code</p><strong className="camp-code">{room.code}</strong>
      <div className="camp-invite-actions">
       <RealmButton small onClick={()=>setDialog('invite')}>Show QR</RealmButton>
       <RealmButton small onClick={copy}>{copied?'Copied':'Copy invite'}</RealmButton>
       {canShare?<RealmButton small onClick={()=>void share()}>Share invite</RealmButton>:null}
      </div>
      {copyFailed?<p className="camp-note" role="status">Copy is unavailable. Share the party code above.</p>:null}
     </section>
     <section className="camp-seats realm-panel" aria-label="Seats">
      <div className="camp-seat-head">
       <div>
        <h2 className="realm-eyebrow">Party · {room.players.length} of 10</h2>
        <p className="camp-seat-count">{seats?`${seats} open ${seats===1?'seat':'seats'}`:'Every seat is taken'}</p>
       </div>
       {host?<RealmButton small disabled={busy||!seats} onClick={()=>command({type:'addBot'})}>+ Add Companion</RealmButton>:null}
      </div>
      <ul className="camp-list" aria-label="Party" tabIndex={host?undefined:0}>
       {party.map(({p,art,face})=><li key={p.id}>
        <span className="presence-face"><Portrait art={art} face={face} ratio={HERO_ART_RATIO} width={44} height={44} scale={1.6}/><PresenceMark status={presence(p)}/></span>
        <span><strong>{p.name}{p.id===session.playerId?' (you)':''}</strong><span>{CLASS_INFO[p.heroClass].name}{p.id===room.hostId?' · Host':''} · {presence(p)}</span></span>{status(p)}{remove(p)}
       </li>)}
      </ul>
     </section>
    </div>
   </div>
  </div>
  <div className="camp-action">
   <p role="status"><strong>{ready.length} of {room.players.length} ready</strong><span>{reconnecting?'Reconnecting…':room.preparing?host?'Set up the quest when you’re ready.':'Waiting for the host’s quest.':waitingText}</span></p>
   {host&&room.preparing?<RealmButton variant="primary" minWidth={190} disabled={busy} onClick={()=>onEdit('quest')}>Create quest</RealmButton>
    :host&&(!me?.ready||me.editing)?<RealmButton disabled={busy} onClick={()=>command({type:'editing',editing:false})}>Finish editing</RealmButton>
    :host?<RealmButton variant="primary" minWidth={190} disabled={busy||!canStart} onClick={()=>command({type:'start'})}>Start Quest</RealmButton>
    :me?.editing?<RealmButton disabled={busy} onClick={()=>command({type:'editing',editing:false})}>Finish editing</RealmButton>
    :room.preparing?<RealmButton variant="primary" disabled={busy} onClick={()=>onEdit('hero')}>Choose hero</RealmButton>
    :<RealmButton variant={me?.ready?'secondary':'primary'} minWidth={160} disabled={busy} aria-pressed={!!me?.ready} onClick={()=>command({type:'ready',ready:!me?.ready})}>{me?.ready?'Not ready yet':'Ready'}</RealmButton>}
  </div>
  {confirmLeave?<Modal title="Leave the party?" onClose={()=>setConfirmLeave(false)} className="realm party-devices">
   <div className="party-device-body">
    <p>Leaving gives up your seat. To keep playing on another device, choose <b>Switch devices</b>.</p>
    <div className="camp-leave-row">
     <RealmButton small onClick={()=>setConfirmLeave(false)}>Stay</RealmButton>
     <RealmButton small variant="primary" disabled={busy} onClick={async()=>{if(await command({type:'leave'}))onMenu()}}>Leave party</RealmButton>
    </div>
   </div>
  </Modal>:null}
  {removing?<Modal title={`Remove ${removing.name}?`} onClose={()=>setRemoveId(null)} className="realm party-devices">
   <div className="party-device-body">
    <p>This player will lose their seat. They can rejoin before the quest starts if a seat is open.</p>
    <div className="camp-leave-row">
     <RealmButton small onClick={()=>setRemoveId(null)}>Cancel</RealmButton>
     <RealmButton small variant="primary" disabled={busy} onClick={async()=>{if(await command({type:'remove',playerId:removing.id}))setRemoveId(null)}}>Confirm removal</RealmButton>
    </div>
   </div>
  </Modal>:null}
 {dialog==='invite'?<InviteDialog code={room.code} onClose={()=>setDialog(null)}/>:null}
 {dialog==='move'?<MoveHero session={session} name={me?.name} onClose={()=>setDialog(null)}/>:null}
 </main></div>;
}
