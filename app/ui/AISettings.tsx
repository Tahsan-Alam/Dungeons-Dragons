'use client';
import {useEffect,useId,useRef,useState} from 'react';
import {AI_ACCESS_CHANGE,AI_ACCESS_UNCONFIRMED,readAIStatus,useAIPreference,type AIAccess} from './ai-preferences';
import {MenuRow,OnOff} from './MenuKit';
type AccessChange={action:'unlock'|'enable'|'disable'|'forget'}|{action:'feature';feature:'voice'|'paint'|'world';enabled:boolean};
const dollars=(micro:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(micro/1_000_000);
export default function AISettings({generatedEffects,onGeneratedEffects}:{generatedEffects:boolean;onGeneratedEffects:(enabled:boolean)=>void}){
 const [access,setAccess]=useState<AIAccess|null>(null),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [aiAdventures,setAIAdventures]=useAIPreference();
 const painter=access?.imageProvider==='openai'?'OpenAI':'fal';
 const [offline,setOffline]=useState(false),[retrying,setRetrying]=useState(false);
 const pending=useRef(false),checking=useRef<AbortController|null>(null),id=useId();
 useEffect(()=>{
  async function refresh(){
   if(pending.current)return;
   checking.current?.abort();const controller=new AbortController();checking.current=controller;
   const result=await readAIStatus(controller.signal);
   if(controller.signal.aborted)return;
   setRetrying(false);setOffline(!result);setAccess(result);
   if(result)setError('');
   else window.dispatchEvent(new Event(AI_ACCESS_UNCONFIRMED));
  }
  const events=[AI_ACCESS_CHANGE,'focus','online'];
  void refresh();for(const event of events)window.addEventListener(event,refresh);
  return()=>{checking.current?.abort();for(const event of events)window.removeEventListener(event,refresh);};
 },[]);
 async function change(input:AccessChange){
  if(pending.current)return;pending.current=true;checking.current?.abort();setBusy(true);setError('');
  try{
   const response=await fetch('/api/ai/access',{method:'POST',signal:AbortSignal.timeout(12000),headers:{'Content-Type':'application/json'},body:JSON.stringify(input.action==='unlock'?{...input,password}:input)});
   const result=await response.json() as AIAccess&{error?:string};
   if(!response.ok)throw new Error(result.error||'Could not update AI settings. Try again.');
   setAccess(result);
   if(input.action!=='feature')setAIAdventures(result.unlocked);
   window.dispatchEvent(new Event(AI_ACCESS_CHANGE));
  }catch(error){
   if(error instanceof TypeError||error instanceof SyntaxError||(error instanceof DOMException&&error.name==='TimeoutError')){
    setOffline(true);setAccess(null);setError('That change could not be confirmed. Check again before retrying.');
    window.dispatchEvent(new Event(AI_ACCESS_UNCONFIRMED));
   }else setError(error instanceof Error?error.message:'Could not update AI settings. Try again.');
  }
  finally{setPassword('');pending.current=false;setBusy(false);}
 }
 if(offline)return <div className="team-ai-settings">
  <MenuRow name="Team AI" why={<span role="status">{error||'Could not check AI access. You can still play a built-in solo quest.'}</span>}>
   <button type="button" className="mk-link ai-retry" disabled={retrying} onClick={()=>{
    setRetrying(true);window.dispatchEvent(new Event(AI_ACCESS_CHANGE));
   }}>{retrying?'Checking…':'Check again'}</button>
  </MenuRow>
  {aiAdventures?<MenuRow name="AI adventures" why="Turn off on this device to keep playing with the built-in storyteller.">
   <OnOff label="AI adventures" on={aiAdventures} onChange={setAIAdventures}/>
  </MenuRow>:null}
 </div>;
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
  <h3 className="mk-group">Features</h3>
  <MenuRow name="AI adventures" id={`${id}-adventures`} why={configured?.adventures?'OpenAI uses your brief, characters and game events to shape the story and answer questions.':'Use the built-in storyteller and play without an AI service.'}>
   {configured?.adventures||aiAdventures?<OnOff label="AI adventures" describedBy={`${id}-adventures`} disabled={busy||(!aiAdventures&&(!on||!configured?.adventures))} on={aiAdventures} onChange={setAIAdventures}/>:<FeatureStatus access={access}/>}
  </MenuRow>
  <MenuRow name="AI voice" id={`${id}-voice`} why={configured?.voice?'Talk to the Game Master in the world creator. Calls send microphone audio to OpenAI.'+(configured.speech?' In play, turn on OpenAI narration in Music and voice.':''):'Your device can read captions when it supports speech.'}>
   {configured?.voice?<OnOff label="AI voice" describedBy={`${id}-voice`} disabled={!on||busy} on={access?.voiceEnabled??false} onChange={enabled=>void change({action:'feature',feature:'voice',enabled})}/>:<FeatureStatus access={access}/>}
  </MenuRow>
  <MenuRow name="Character painting" id={`${id}-painting`} why={configured?.portraits?`${painter} paints a portrait when you generate a hero or Game Master. ${access?.imagesPerDay?`Up to ${access.imagesPerDay} pictures a day.`:'Each new image uses your daily allowance.'}`:'Use the game’s portraits or draw your own hero.'}>
   {configured?.portraits?<OnOff label="Character painting" describedBy={`${id}-painting`} disabled={!on||busy} on={access?.paintEnabled??false} onChange={enabled=>void change({action:'feature',feature:'paint',enabled})}/>:<FeatureStatus access={access}/>}
  </MenuRow>
  <MenuRow name="World art" id={`${id}-world-art`} why={configured?.worldArt?`${painter} paints a fresh landscape for each custom world on approval, then missing scenery and creatures. ${access?.worldImagesPerDay?`Up to ${access.worldImagesPerDay} pictures a day.`:'Reusing artwork is free.'}`:'Worlds use scenes and creatures from the game’s collection.'}>
   {configured?.worldArt?<OnOff label="World art" describedBy={`${id}-world-art`} disabled={!on||busy} on={access?.worldArtEnabled??false} onChange={enabled=>void change({action:'feature',feature:'world',enabled})}/>:<FeatureStatus access={access}/>}
  </MenuRow>
  <MenuRow name="Generated effects" id={`${id}-effects`} why={configured?.effects?'On by default outside Quick start. New sounds use your fal allowance. Try “laser sounds” in your world prompt.':'The game uses its recorded sounds.'}>
   {configured?.effects?<OnOff label="Generated effects" describedBy={`${id}-effects`} disabled={!on||busy} on={generatedEffects} onChange={onGeneratedEffects}/>:<FeatureStatus access={access}/>}
  </MenuRow>
  {access?.available&&access.limits.playerDay?<MenuRow name="Daily limits" why="The site pays for these requests. All quests in this browser share the limits until midnight UTC.">
   <span className="ai-limits"><span><b>{dollars(access.limits.playerDay.openai)}</b> OpenAI</span><span><b>{dollars(access.limits.playerDay.fal)}</b> FAL</span></span>
  </MenuRow>:null}
  {access?.available?<MenuRow name="Shared limits" why="These limits cover everyone. If either runs out, you can keep playing with built-in content.">
   <span className="ai-limits"><span><b>{dollars(access.limits.day)}</b> a day</span><span><b>{dollars(access.limits.month)}</b> a month</span></span>
  </MenuRow>:null}
 </div>;
}

function FeatureStatus({access}:{access:AIAccess|null}){
 return <span className="ai-status">{access?'Built-in':'Checking…'}</span>;
}
