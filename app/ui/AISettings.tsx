'use client';
import {useEffect,useId,useRef,useState} from 'react';
import {AI_ACCESS_CHANGE,useAIPreference,type AIAccess} from './ai-preferences';
import {MenuRow,OnOff} from './MenuKit';
type AccessChange={action:'unlock'|'enable'|'disable'|'forget'}|{action:'feature';feature:'voice'|'paint'|'world';enabled:boolean};
const dollars=(micro:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(micro/1_000_000);
export default function AISettings({generatedEffects,onGeneratedEffects}:{generatedEffects:boolean;onGeneratedEffects:(enabled:boolean)=>void}){
 const [access,setAccess]=useState<AIAccess|null>(null),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [aiAdventures,setAIAdventures]=useAIPreference();
 const pending=useRef(false),checking=useRef<AbortController|null>(null),id=useId();
 useEffect(()=>{
  async function refresh(){
   if(pending.current)return;
   checking.current?.abort();const controller=new AbortController();checking.current=controller;
   try{
    const response=await fetch('/api/ai/access',{cache:'no-store',signal:controller.signal});
    if(!response.ok)throw new Error();
    const result=await response.json() as AIAccess;
    if(!controller.signal.aborted){setAccess(result);setError('');}
   }catch{if(!controller.signal.aborted)setError('Could not check AI access. Reopen settings to try again.');}
  }
  void refresh();window.addEventListener('focus',refresh);return()=>{checking.current?.abort();window.removeEventListener('focus',refresh);};
 },[]);
 async function change(input:AccessChange){
  if(pending.current)return;pending.current=true;checking.current?.abort();setBusy(true);setError('');
  try{
   const response=await fetch('/api/ai/access',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input.action==='unlock'?{...input,password}:input)});
   const result=await response.json() as AIAccess&{error?:string};
   if(!response.ok)throw new Error(result.error||'Could not update AI settings. Try again.');
   setAccess(result);
   if(input.action!=='feature')setAIAdventures(result.unlocked);
   window.dispatchEvent(new Event(AI_ACCESS_CHANGE));
  }catch(error){setError(error instanceof Error?error.message:'Could not update AI settings. Try again.');}
  finally{setPassword('');pending.current=false;setBusy(false);}
 }
 const configured=access?.configured;
 const on=!!(access?.enabled&&access.available);
 const status=!access?'Checking…':!access.available?'Unavailable':on?'On':access.remembered?'Off':'Locked';
 return <div className="team-ai-settings">
  <MenuRow name="Team AI" why={<span role="status">{!access?'Asking the table…':!access.available?'Paid AI is unavailable on this server. The built-in storyteller is ready to play.':access.enabled?'This device can use the table owner’s shared allowance. Keep personal details out of prompts.':access.remembered?'Switched off on this device.':'Ask the table owner for the team password.'}</span>}>
   {access?.remembered&&(access.available||access.passwordRequired)?<OnOff label="Team AI on this device" disabled={busy||(!access.available&&!access.enabled)} on={access.enabled} onChange={next=>void change({action:next?'enable':'disable'})}/>:<span className={`ai-status${on?' on':''}`}>{status}</span>}
  </MenuRow>
  {access?.remembered&&(access.available||access.passwordRequired)?<>
   <p className="mk-aside">Turn off Team AI to stop new paid requests from this device. Work already underway can finish.</p>
   {access.passwordRequired?<div className="ai-device-actions"><button type="button" className="mk-link" disabled={busy} onClick={()=>void change({action:'forget'})}>Forget this device</button><span className="settings-description">Remembered for up to a year, until browser data is cleared or the password changes.</span></div>:null}
  </>:access?.available?<form className="ai-unlock-form" onSubmit={event=>{event.preventDefault();void change({action:'unlock'})}}>
   <label htmlFor={`${id}-password`}>Team password</label><div className="ai-unlock-fields"><input id={`${id}-password`} name="team-password" type="password" autoComplete="current-password" minLength={12} maxLength={128} required disabled={busy} value={password} onChange={event=>setPassword(event.target.value)} aria-describedby={`${id}-password-note`} /><button className="button primary" type="submit" disabled={busy||password.length<12}>{busy?'Unlocking…':'Unlock AI'}</button></div><p className="settings-description" id={`${id}-password-note`}>Ask the table owner for the shared password. No API key needed.</p>
  </form>:null}
  {error?<p className="settings-audio-error" role="alert">{error}</p>:null}
  <h4 className="mk-group">Features</h4>
  <MenuRow name="AI adventures" id={`${id}-adventures`} why={configured?.adventures?'OpenAI uses your brief, characters and game events to shape the story and answer questions.':'Use the built-in storyteller and play without an AI service.'}>
   {configured?.adventures||aiAdventures?<OnOff label="AI adventures" describedBy={`${id}-adventures`} disabled={busy||(!aiAdventures&&(!on||!configured?.adventures))} on={aiAdventures} onChange={setAIAdventures}/>:<FeatureStatus access={access}/>}
  </MenuRow>
  <MenuRow name="AI voice" id={`${id}-voice`} why={configured?.voice?'Talk to the Game Master in the world creator. Calls send microphone audio to OpenAI.'+(configured.speech?' AI readings are optional during play.':''):'Your device can read captions when it supports speech.'}>
   {configured?.voice?<OnOff label="AI voice" describedBy={`${id}-voice`} disabled={!on||busy} on={access?.voiceEnabled??false} onChange={enabled=>void change({action:'feature',feature:'voice',enabled})}/>:<FeatureStatus access={access}/>}
  </MenuRow>
  <MenuRow name="Hero painting" id={`${id}-painting`} why={configured?.portraits?`Ask fal to paint a custom hero. Up to ${access?.imagesPerDay} pictures a day.`:'Choose a roster hero or build one with the game’s artwork.'}>
   {configured?.portraits?<OnOff label="Hero painting" describedBy={`${id}-painting`} disabled={!on||busy} on={access?.paintEnabled??false} onChange={enabled=>void change({action:'feature',feature:'paint',enabled})}/>:<FeatureStatus access={access}/>}
  </MenuRow>
  <MenuRow name="World art" id={`${id}-world-art`} why={configured?.worldArt?`Ask fal to paint scenes and creatures on approval. Up to ${access?.worldImagesPerDay} pictures a day.`:'Worlds use scenes and creatures from the game’s collection.'}>
   {configured?.worldArt?<OnOff label="World art" describedBy={`${id}-world-art`} disabled={!on||busy} on={access?.worldArtEnabled??false} onChange={enabled=>void change({action:'feature',feature:'world',enabled})}/>:<FeatureStatus access={access}/>}
  </MenuRow>
  <MenuRow name="Generated effects" id={`${id}-effects`} why={configured?.effects?'Ask fal to prepare custom sounds as chapters open. Recorded sounds play in the meantime.':'The game uses its recorded sounds.'}>
   {configured?.effects?<OnOff label="Generated effects" describedBy={`${id}-effects`} disabled={!on||busy} on={generatedEffects} onChange={onGeneratedEffects}/>:<FeatureStatus access={access}/>}
  </MenuRow>
  {access?.available?<MenuRow name="Shared limits" why="The game reserves part of the shared allowance before each request. These are spending caps."><span className="ai-limits"><span><b>{dollars(access.limits.month)}</b> a month</span><span><b>{dollars(access.limits.day)}</b> a day</span><span><b>{dollars(access.limits.campaign)}</b> a tale</span></span></MenuRow>:null}
 </div>;
}

function FeatureStatus({access}:{access:AIAccess|null}){
 return <span className="ai-status">{access?'Built-in':'Checking…'}</span>;
}
