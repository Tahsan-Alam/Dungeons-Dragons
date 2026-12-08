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
 const on=!!(access?.enabled&&access.available);
 const status=!access?'Checking…':!access.available?'Unavailable':on?'On':access.remembered?'Off':'Locked';
 return <div className="team-ai-settings">
  <MenuRow name="Team AI" why={<span role="status">{!access?'Asking the table…':!access.available?'Paid AI is unavailable on this server. The built-in storyteller is ready to play.':access.enabled?'Use the table owner’s shared AI allowance on this device.':access.remembered?'Switched off on this device.':'Ask the table owner for the team password.'}</span>}>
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
  <MenuRow name="AI adventures" id={`${id}-adventures`} why="Use AI to create worlds, quests and characters for new adventures.">
   <OnOff label="AI adventures" describedBy={`${id}-adventures`} on={aiAdventures} onChange={setAIAdventures}/>
  </MenuRow>
  <MenuRow name="AI voice" id={`${id}-voice`} why="Allow live voice in the world creator and new generated narration at the table.">
   <OnOff label="AI voice" describedBy={`${id}-voice`} disabled={!access||busy} on={access?.voiceEnabled??false} onChange={enabled=>void change({action:'feature',feature:'voice',enabled})}/>
  </MenuRow>
  <MenuRow name="Hero painting" id={`${id}-painting`} why="Allow new AI portraits when creating heroes.">
   <OnOff label="Hero painting" describedBy={`${id}-painting`} disabled={!access||busy} on={access?.paintEnabled??false} onChange={enabled=>void change({action:'feature',feature:'paint',enabled})}/>
  </MenuRow>
  <MenuRow name="World art" id={`${id}-world-art`} why={access?.worldArtEnabled&&!access.worldArtAvailable?'On, but painting isn’t set up on this server, so worlds use existing art.'
   :`Paint new scenes and creatures for the worlds you create, in the game’s art style (paid, up to ${access?.worldImagesPerDay??8} pictures a day). Off: worlds use art already made.`}>
   <OnOff label="World art" describedBy={`${id}-world-art`} disabled={!access||busy} on={access?.worldArtEnabled??false} onChange={enabled=>void change({action:'feature',feature:'world',enabled})}/>
  </MenuRow>
  <MenuRow name="Generated effects" id={`${id}-effects`} why="Prepare custom sounds as chapters open. Recorded sounds play while generation is pending or unavailable.">
   <OnOff label="Generated effects" describedBy={`${id}-effects`} on={generatedEffects} onChange={onGeneratedEffects}/>
  </MenuRow>
  {access?<MenuRow name="Shared limits" why="The game sets aside a careful allowance before each request. This is not a bill."><span className="ai-limits"><span><b>{dollars(access.limits.month)}</b> a month</span><span><b>{dollars(access.limits.day)}</b> a day</span><span><b>{dollars(access.limits.campaign)}</b> a tale</span></span></MenuRow>:null}
 </div>;
}
