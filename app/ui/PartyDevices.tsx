'use client';
import {useEffect, useEffectEvent, useRef, useState} from 'react';
import {QRCodeSVG} from 'qrcode.react';
import type {Session} from '../../game/types';
import Modal from './Modal';
import {RealmButton} from './RealmKit';
import {partyInviteUrl} from './party';
import './party-devices.css';

type Close = {onClose:()=>void};

function PartyQR({code}:{code:string}){
 return <div className="party-qr">
  <QRCodeSVG value={partyInviteUrl(location.origin,code)} level="M" marginSize={4}
   size={240} title={`Party invitation for ${code}`} role="img"/>
  <span className="realm-eyebrow">Party code</span>
  <strong>{code}</strong>
 </div>;
}

export function InviteDialog({code,onClose}:Close & {code:string}){
 return <Modal title="Join the party" onClose={onClose} className="realm party-devices">
  <div className="party-device-body">
   <PartyQR code={code}/>
   <p>Scan with your phone camera, or enter the six letters under <b>Play with friends → Join party</b>.</p>
  </div>
 </Modal>;
}

async function transfer(code:string,body:Record<string,string>,token?:string){
 const response=await fetch(`/api/rooms/${code}/transfer`,{
  method:'POST',cache:'no-store',signal:AbortSignal.timeout(12_000),
  headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},
  body:JSON.stringify(body),
 });
 const value=await response.json();
 if(!value||typeof value!=='object')throw new Error('Incomplete response');
 const data=value as Record<string,unknown>;
 if(!response.ok)throw new TransferError(typeof data.error==='string'?data.error:'Could not reach the party.',response.status);
 if(body.action==='approve'&&data.approved!==true)throw new Error('Approval was not confirmed');
 return data;
}

class TransferError extends Error {
 status:number;
 constructor(message:string,status:number){super(message);this.status=status;}
}

export function MoveHero({session,name,onClose}:Close & {session:Session;name?:string}){
 const [digits,setDigits]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [approved,setApproved]=useState(false);
 async function approve(){
  if(busy||digits.length!==8)return;
  setBusy(true);
  setError('');
  try{
   await transfer(session.code,{action:'approve',pairingCode:digits},session.token);
   setApproved(true);
  }catch(e){
   setError(e instanceof TransferError?e.message:'Check the new device before trying again.');
  }finally{setBusy(false);}
 }
 return <Modal title="Move my hero" onClose={onClose} className="realm party-devices" dismissible={!busy}>
  {approved?<div className="party-device-body" role="status">
   <p>Approved. Keep the other device open until your hero arrives.</p>
   <RealmButton onClick={onClose}>Done</RealmButton>
  </div>:<form className="party-device-body" onSubmit={e=>{e.preventDefault();void approve()}}>
   <PartyQR code={session.code}/>
   <p>On your new device, scan this invitation or enter the party code. Choose <b>Move my hero here</b>.</p>
   <label htmlFor="device-code">Eight digits from your new device</label>
   <input id="device-code" inputMode="numeric" autoComplete="off" placeholder="0000 0000"
    value={digits} onChange={e=>setDigits(e.target.value.replace(/\D/g,'').slice(0,8))}/>
   {error?<p role="alert">{error}</p>:null}
   <p className="device-hint">This device will give up control of <b>{name||'your hero'}</b>.</p>
   <RealmButton type="submit" variant="primary" disabled={busy||digits.length!==8}>{busy?'Checking…':'Approve move'}</RealmButton>
  </form>}
 </Modal>;
}

export type ReceiveSeat = (data:unknown)=>Promise<void>;

/** The private request stays in this tab, including through an interrupted response. */
export function ReceiveHero({code,onReceive,onClose}:Close & {code:string;onReceive:ReceiveSeat}){
 const key=`painted-realms.transfer.${code}`;
 const [requestId]=useState(()=>{
  try{return sessionStorage.getItem(key)||crypto.randomUUID();}catch{return null;}
 });
 const [digits,setDigits]=useState('');
 const [message,setMessage]=useState(requestId?'':'Allow browser storage to move a hero here.');
 const [finished,setFinished]=useState(!requestId);
 const [closing,setClosing]=useState(false);
 const stopping=useRef(false);
 async function receive(data:unknown){
  stopping.current=true;
  setClosing(true);
  try{
   await onReceive(data);
   sessionStorage.removeItem(key);
  }catch{
   // The move already committed. Keep the request ID so another attempt
   // in this tab can recover the same seat without a second approval.
   setMessage('Your hero moved, but this browser could not save the seat. Free up storage, then reopen the move in this tab.');
   setFinished(true);
   setClosing(false);
   stopping.current=false;
  }
 }
 const receiveFromPoll=useEffectEvent(receive);
 useEffect(()=>{
  let stopped=false;
  let timer:ReturnType<typeof setTimeout>;
  async function check(){
   if(stopped||stopping.current||!requestId)return;
   let delay=1800;
   try{
    const action=sessionStorage.getItem(key)?'collect':'begin';
    const data=await transfer(code,{action,requestId});
    if(stopped||stopping.current)return;
    if(data.session){await receiveFromPoll(data);return;}
    if(typeof data.pairingCode==='string'&&/^\d{8}$/.test(data.pairingCode)){
     try{sessionStorage.setItem(key,requestId);}
     catch{
      setMessage('Allow browser storage to move a hero here.');
      setFinished(true);
      return;
     }
     setDigits(data.pairingCode);
    }
    setMessage('');
   }catch(e){
    if(stopped||stopping.current)return;
    if(e instanceof TransferError&&[400,401,404,410].includes(e.status)){
     sessionStorage.removeItem(key);
     setMessage(e.message);
     setFinished(true);
     return;
    }
    delay=e instanceof TransferError&&e.status===429?60_000:4000;
    setMessage(e instanceof TransferError?e.message:'Connection interrupted. Retrying…');
   }
   if(!stopped&&!stopping.current)timer=setTimeout(check,delay);
  }
  void check();
  return ()=>{stopped=true;clearTimeout(timer);};
 },[code,key,requestId]);
 async function close(){
  if(stopping.current)return;
  stopping.current=true;
  setClosing(true);
  try{
   if(requestId&&!finished&&sessionStorage.getItem(key)){
    const result=await transfer(code,{action:'cancel',requestId});
    // A simultaneous collection may already have committed on the server.
    if(result.session){await receive(result);return;}
    sessionStorage.removeItem(key);
   }
  }catch{
   // Keep the recovery ID for the next visit if the result is uncertain.
  }
  onClose();
 }
 return <Modal title="Move my hero here" onClose={()=>void close()} dismissible={!closing} className="realm party-devices">
  <div className="party-device-body">
   {!finished?<><p>On the device with your hero, open <b>Move my hero</b> in Party camp or the game menu. Enter this code there.</p>
    <strong className="device-digits">{digits?digits.slice(0,4)+' '+digits.slice(4):'…'}</strong>
    <p className="device-hint">The code lasts three minutes. Keep this window open.</p></>:null}
   <p role="status">{message||(digits?'Waiting for approval…':'Connecting…')}</p>
   <RealmButton onClick={()=>void close()} disabled={closing}>{finished?'Close':'Cancel'}</RealmButton>
  </div>
 </Modal>;
}
