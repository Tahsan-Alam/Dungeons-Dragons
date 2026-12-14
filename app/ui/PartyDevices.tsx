'use client';
import {useEffect, useEffectEvent, useRef, useState} from 'react';
import {QRCodeSVG} from 'qrcode.react';
import {ScanQrCode} from 'lucide-react';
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

// This QR contains only what is visible on the new device. A scan never
// submits the form. The original player still has to approve the switch.
const pairingPrefix=(code:string)=>`painted-realms:switch:${code}:`;
function PairingScanner({code,onResult}:{code:string;onResult:(digits:string,error?:string)=>void}){
 const video=useRef<HTMLVideoElement>(null);
 const result=useEffectEvent(onResult);
 useEffect(()=>{
  const view=video.current!;
  let closed=false,stream:MediaStream|undefined,timer:ReturnType<typeof setTimeout>;
  const release=()=>stream?.getTracks().forEach(track=>track.stop());
  const fail=()=>{if(!closed)result('','Camera unavailable. Enter the eight digits instead.');};
  async function start(){
   stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
   if(closed){release();return;}
   view.srcObject=stream;
   await view.play();
   const {default:decode}=await import('jsqr');
   const canvas=document.createElement('canvas');
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   if(!ctx){fail();return;}
   function scan(){
    if(closed)return;
    try{
     const size=Math.min(view.videoWidth,view.videoHeight);
     if(size){
      const side=Math.min(480,size);
      canvas.width=canvas.height=side;
      ctx!.drawImage(view,(view.videoWidth-size)/2,(view.videoHeight-size)/2,size,size,0,0,side,side);
      const qr=decode(ctx!.getImageData(0,0,side,side).data,side,side,{inversionAttempts:'dontInvert'});
      if(qr){
       const prefix=pairingPrefix(code),digits=qr.data.slice(prefix.length);
       if(qr.data.startsWith(prefix)&&/^\d{8}$/.test(digits))result(digits);
       else result('','Scan the switch code for this party on your new device.');
       return;
      }
     }
     timer=setTimeout(scan,180);
    }catch{fail();}
   }
   scan();
  }
  void start().catch(fail);
  return()=>{closed=true;clearTimeout(timer);release();view.srcObject=null;};
 },[code]);
 return <video className="device-scanner" ref={video} playsInline muted aria-label="Point the camera at your new device’s QR code"/>;
}

export function MoveHero({session,name,onClose}:Close & {session:Session;name?:string}){
 const [digits,setDigits]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [approved,setApproved]=useState(false);
 const [scanning,setScanning]=useState(false);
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
 return <Modal title="Switch devices" onClose={onClose} className="realm party-devices" dismissible={!busy}>
  {approved?<div className="party-device-body" role="status">
   <p>Approved. Keep the new device open until your adventure appears there.</p>
   <RealmButton onClick={onClose}>Done</RealmButton>
  </div>:<form className="party-device-body" onSubmit={e=>{e.preventDefault();void approve()}}>
   <p>On your <b>new device</b>, open <b>Join party</b>, enter <b>{session.code}</b> and choose <b>Already playing on another device?</b></p>
   <details className="device-invite"><summary>Show party invite QR</summary><PartyQR code={session.code}/></details>
   {scanning?<><PairingScanner code={session.code} onResult={(value,reason)=>{setScanning(false);setError(reason??'');setDigits(value);}}/>
    <RealmButton onClick={()=>setScanning(false)}>Enter digits instead</RealmButton></>:<>
    <label htmlFor="device-code">Eight digits from your new device</label>
    <div className="device-entry">
     <input id="device-code" inputMode="numeric" autoComplete="off" placeholder="0000 0000" disabled={busy}
      value={digits} onChange={e=>{setDigits(e.target.value.replace(/\D/g,'').slice(0,8));setError('');}}/>
     {typeof navigator.mediaDevices?.getUserMedia==='function'?<RealmButton disabled={busy} onClick={()=>{setError('');setDigits('');setScanning(true);}}><ScanQrCode size={18}/>Scan QR</RealmButton>:null}
    </div>
   </>}
   {error?<p role="alert">{error}</p>:null}
   <p className="device-hint">Only approve your own device. You’ll control <b>{name||'your hero'}</b> there and disconnect here.</p>
   <RealmButton type="submit" variant="primary" disabled={busy||digits.length!==8}>{busy?'Checking…':'Approve switch'}</RealmButton>
  </form>}
 </Modal>;
}

export type ReceiveSeat = (data:unknown)=>Promise<void>;

function PairingCode({code,digits,expiresAt}:{code:string;digits:string;expiresAt:number}){
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{
  const timer=setInterval(()=>setNow(Date.now()),1000);
  return()=>clearInterval(timer);
 },[]);
 const left=Math.ceil((expiresAt-now)/1000);
 if(left<=0)return <p>Time’s up. Checking the switch…</p>;
 return <>
  <div className="party-qr device-pairing">
   <QRCodeSVG value={pairingPrefix(code)+digits} level="M" marginSize={4} size={200} title="Device switch code" role="img"/>
   <strong className="device-digits">{digits.slice(0,4)+' '+digits.slice(4)}</strong>
  </div>
  <p className="device-wait">Waiting for approval · <span role="timer">{Math.floor(left/60)}:{String(left%60).padStart(2,'0')} left</span></p>
 </>;
}

/** The private request stays in this tab, including through an interrupted response. */
export function ReceiveHero({code,onReceive,onClose}:Close & {code:string;onReceive:ReceiveSeat}){
 const key=`painted-realms.transfer.${code}`;
 const [requestId]=useState(()=>{
  try{return sessionStorage.getItem(key)||crypto.randomUUID();}catch{return null;}
 });
 const [pairing,setPairing]=useState<{digits:string;expiresAt:number}|null>(null);
 const [message,setMessage]=useState(requestId?'':'Allow browser storage to switch devices.');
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
   setMessage('The switch went through, but this browser could not save the seat. Free up storage, then reopen this window in the same tab.');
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
    if(typeof data.pairingCode==='string'&&/^\d{8}$/.test(data.pairingCode)&&typeof data.expiresAt==='number'){
     try{sessionStorage.setItem(key,requestId);}
     catch{
      setMessage('Allow browser storage to switch devices.');
      setFinished(true);
      return;
     }
     setPairing({digits:data.pairingCode,expiresAt:data.expiresAt});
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
 return <Modal title="Continue on this device" onClose={()=>void close()} dismissible={!closing} className="realm party-devices">
  <div className="party-device-body">
   {!finished?<><p>On your <b>original device</b>, open <b>Switch devices</b> in the game menu or Party camp. Scan this QR or enter the eight digits, then approve.</p>
    {pairing?<PairingCode code={code} {...pairing}/>:null}
    <p className="device-hint">Keep this window open. Your original device will disconnect when you continue here.</p></>:null}
   {message||!pairing?<p role="status">{message||'Connecting…'}</p>:null}
   <RealmButton onClick={()=>void close()} disabled={closing}>{finished?'Close':'Cancel'}</RealmButton>
  </div>
 </Modal>;
}
