'use client';
import {useLayoutEffect,useRef,useState} from 'react';
import Modal from './Modal';
import {sound} from './sound/engine';
import './trailer.css';

const movie='/trailer/roll-for-persuasion.mp4';
const format='video/mp4; codecs="avc1.640029, mp4a.40.2"';

// Sites returns the entire static file even for a byte-range request. Feed the
// fragmented MP4 into a seekable buffer, or use one local Blob on older browsers.
function playTrailer(video:HTMLVideoElement,onFailure:()=>void){
 const controller=new AbortController();
 const {signal}=controller;
 const attach=(media:MediaSource|Blob)=>{
  video.src=URL.createObjectURL(media);
  // If autoplay is blocked the native play button still works.
  void video.play().catch(()=>{if(!signal.aborted&&video.error)onFailure()});
 };
 async function load(source?:MediaSource){
  const response=await fetch(movie,{signal});
  if(!response.ok||!response.body)throw new Error('Trailer unavailable');
  if(!source){
   const blob=await response.blob();
   if(!signal.aborted)attach(blob);
   return;
  }
  const buffer=source.addSourceBuffer(format);
  source.duration=44.08;
  await response.body.pipeTo(new WritableStream<Uint8Array<ArrayBuffer>>({
   write(chunk){
    return new Promise<void>(resolve=>{
     buffer.addEventListener('updateend',()=>resolve(),{once:true});
     buffer.appendBuffer(chunk);
    });
   },
  }),{signal});
  if(!signal.aborted)source.endOfStream();
 }
 const fail=()=>{if(!signal.aborted)onFailure()};
 if(window.MediaSource?.isTypeSupported(format)){
  const source=new MediaSource();
  source.addEventListener('sourceopen',()=>void load(source).catch(fail),{once:true,signal});
  attach(source);
 }else void load().catch(fail);
 return()=>{
  controller.abort();
  video.pause();
  if(video.src)URL.revokeObjectURL(video.src);
  video.removeAttribute('src');
  video.load();
 };
}

export default function Trailer({muted,onClose}:{muted:boolean;onClose:()=>void}){
 const player=useRef<HTMLVideoElement>(null);
 const [status,setStatus]=useState<'loading'|'ready'|'failed'>('loading');
 const failed=status==='failed';

 useLayoutEffect(()=>{
  sound.pauseForVideo(true);
  return()=>sound.pauseForVideo(false);
 },[]);

 useLayoutEffect(()=>{
  const video=player.current;
  if(video&&!failed)return playTrailer(video,()=>setStatus('failed'));
 },[failed]);

 return <Modal title="Roll for Persuasion" className="trailer-dialog" onClose={onClose} initialFocus={player}>
  {failed?<div className="trailer-error">
   <p role="alert">The trailer couldn’t play here.</p>
   <button type="button" className="button secondary" onClick={()=>setStatus('loading')}>Try again</button>
   <a href="https://drive.google.com/file/d/1EOu5CLDARUY6SUy1Lw9FwvsFlhwCvGSi/view?usp=drivesdk" target="_blank" rel="noopener noreferrer">Watch on Google Drive</a>
  </div>:<div className="trailer-frame">
   <video ref={player} aria-label="Painted Realms trailer" controls playsInline muted={muted}
     poster="/trailer/cover.webp" onLoadedData={()=>setStatus('ready')} onError={()=>setStatus('failed')}>
    <track kind="captions" src="/trailer/roll-for-persuasion.vtt" srcLang="en" label="English" default={muted}/>
   </video>
   {status==='loading'?<span role="status">Loading trailer…</span>:null}
  </div>}
 </Modal>;
}
