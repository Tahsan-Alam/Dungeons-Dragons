'use client';
import type {HeroProfile} from '../../game/creation';
import {useEffect,useRef,useState} from 'react';
import {DEFAULT_OPTIONS} from '../../game/types';
import type {GameOptions,HeroClass,RoomPreview,RoomPlayer,RoomView} from '../../game/types';
import {HEROES,HERO_ART_RATIO,SCENE_FOR_BIOME} from '../../game/presets';
import type {Role} from '../../game/presets';
import {normalizePartyCode,partyCodeComplete} from './party';
import {RealmButton,RealmTools,Portrait,Check} from './RealmKit';
import {useHeroLibrary} from './SavedHeroes';
import OwnHeroBench,{ownHeroPreset} from './OwnHeroBuilder';
import {OWN_HERO_DEFAULT,freshOwnHero,ownHero,editableHero,type OwnHeroInput} from '../../game/own-hero';
import {ownPortrait} from '../../game/own-paintings';
import {usePaintedFigure} from './painted-portrait';
import {HeroStep} from './QuestSetup';
import {ReceiveHero,type ReceiveSeat} from './PartyDevices';
import type {SavedAdventure} from '../../game/library';
import {CUSTOM_FACE,customHeroArt} from './hero-figure';
import './quest-setup.css';
import './party-camp.css';

export type JoinOptions={
 library:SavedAdventure[];
 onResume:(id:string)=>void;
 onReceive:ReceiveSeat;
};
type Props=JoinOptions & {edit?:{room:RoomView;seat:RoomPlayer};onBack:()=>void;onStart:(name:string,cls:HeroClass,options:GameOptions,code:string,heroId?:string,customHero?:HeroProfile)=>unknown;busy:boolean;initialCode?:string};
type Lookup={state:'idle'}|{state:'checking'}|{state:'found';preview:RoomPreview}|{state:'missing'}|{state:'error'};
type Answer={code:string;result:Lookup};
const Arrow=()=><svg width="9" height="14" viewBox="0 0 9 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 1l6 6-6 6"/></svg>;
const BackArrow=()=><svg width="9" height="14" viewBox="0 0 9 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 1L1 7l6 6"/></svg>;

/** Join a party: the code on the left, an invitation that opens on the right, then a hero from the roster. */
export default function JoinParty({edit,onBack,onStart,busy,initialCode='',library,onResume,onReceive}:Props){
 const [code,setCode]=useState(()=>normalizePartyCode(initialCode)),[answer,setAnswer]=useState<Answer|null>(null);
 const [step,setStep]=useState<'code'|'hero'>(edit?'hero':'code'),[heroId,setHeroId]=useState(edit?.seat.heroId??(edit?.seat.customHero?'own':'')),[role,setRole]=useState<'All'|Role>('All');
 const heroLibrary=useHeroLibrary();
 const [custom,setCustom]=useState<OwnHeroInput|null>(()=>{
  const h=edit?.seat.customHero;
  if(!h)return null;
  return heroLibrary.heroes.find(d=>JSON.stringify(ownHero(d))===JSON.stringify(h))??editableHero(h);
 }),[draft,setDraft]=useState<OwnHeroInput|null>(null);
 const [sheet,setSheet]=useState(false);
 const heading=useRef<HTMLHeadingElement>(null);
 const editing=!!draft;
 useEffect(()=>{
  if(step==='hero'){
   heading.current?.closest('.qs-scroll')?.scrollTo(0,0);
   heading.current?.focus({preventScroll:true});
  }
 },[step,editing,sheet]);
 const boxes=useRef<(HTMLInputElement|null)[]>([]);
 const [moving,setMoving]=useState(false);
 const [retry,setRetry]=useState(0);
 const saved=library.find(g=>g.roomCode===code&&(g.status==='playing'||g.status==='lobby'));

 // The invitation is fetched once all six letters are in; a changed code starts over.
 useEffect(()=>{
  if(edit||!partyCodeComplete(code))return;
  const controller=new AbortController(),settle=(result:Lookup)=>setAnswer({code,result});
  fetch(`/api/rooms/${code}/preview`,{cache:'no-store',signal:controller.signal})
   .then(async r=>settle(r.ok?{state:'found',preview:await r.json() as RoomPreview}:{state:r.status===404?'missing':'error'}))
   .catch(()=>{if(!controller.signal.aborted)settle({state:'error'});});
  return()=>controller.abort();
 },[code,retry,edit]);
 // Until the server answers for exactly this code, the lookup is idle (code incomplete) or checking.
 const lookup:Lookup=!partyCodeComplete(code)?{state:'idle'}:answer?.code===code?answer.result:{state:'checking'};

 const preview:RoomPreview|null=edit?{title:edit.room.options.creation?.story.title??'Party camp',code:edit.room.code,capacity:10,host:'',world:'',biome:edit.room.options.biome,started:false,players:edit.room.players.filter(p=>p.id!==edit.seat.id)}:lookup.state==='found'?lookup.preview:null;
 const taken:Record<string,string>=Object.fromEntries((preview?.players??[]).filter(p=>p.heroId).map(p=>[p.heroId!,p.name]));
 const seatsLeft=preview?preview.capacity-preview.players.length:0;
 const joinable=!!preview&&!preview.started&&seatsLeft>0;
 const input=draft??custom??OWN_HERO_DEFAULT;
 const profile=ownHero(input),painting=usePaintedFigure(ownPortrait(input));
 const complete=!!profile&&(input.mode!=='paint'||!!painting);
 const handmade=ownHeroPreset(input,profile,painting);
 const hero=heroId==='own'&&custom?handmade:HEROES.find(h=>h.id===heroId&&!taken[h.id])??HEROES.find(h=>!taken[h.id])??HEROES[0];

 function setLetter(i:number,value:string){
  const letters=code.padEnd(6,' ').split('');
  const typed=normalizePartyCode(value);
  if(typed.length>1){setCode(normalizePartyCode(code.slice(0,i)+typed).slice(0,6));boxes.current[Math.min(5,i+typed.length)]?.focus();return;}
  letters[i]=typed||' ';
  setCode(letters.join('').replace(/\s+$/,'').replace(/\s/g,''));
  if(typed&&i<5)boxes.current[i+1]?.focus();
 }
 const status=saved?<p className="jp-status ok" role="status">You have a saved seat as {saved.heroName}.</p>
  :lookup.state==='found'?(preview!.started?<p className="jp-status" role="status">The adventure has started. New players can’t join.</p>:seatsLeft<1?<p className="jp-status bad" role="status">That party is full.</p>:<p className="jp-status ok" role="status"><Check size={13}/>Code verified</p>)
  :lookup.state==='checking'?<p className="jp-status" role="status">Looking for the party…</p>
  :lookup.state==='missing'?<p className="jp-status bad" role="status">No open party uses that code. Check the letters with your host.</p>
  :lookup.state==='error'?<p className="jp-status bad" role="status">Could not reach the party. Try again in a moment.</p>
  :<p className="jp-status" role="status"><span className="jp-dot" aria-hidden="true"/>{6-code.length===6?'Six letters from your host’s invite.':`${6-code.length} more ${6-code.length===1?'letter':'letters'} to go`}</p>;

 if(step==='hero'&&preview)return <main className="realm qs" aria-labelledby="jp-hero-title">
  <div className="qs-scroll">
   <header className="qs-top"><h1 ref={heading} id="jp-hero-title" tabIndex={-1}>{editing?'Make your hero':sheet?hero.name:'Who will you be?'}</h1><p className="jp-joining">{edit?'Editing in':'Joining'} <strong>{preview.title}</strong> · {preview.code}</p><div className="qs-top-end"><RealmTools/></div></header>
   {draft?<><p className="qs-note">Your party can see your hero and backstory.</p><OwnHeroBench hero={handmade} own={draft} setOwn={setDraft}/></>:
    <HeroStep hero={hero} role={role} setRole={setRole} pick={setHeroId} sheet={sheet} openSheet={()=>setSheet(true)} taken={taken} sealed={false}
     own={{library:heroLibrary,recall:setDraft,create:()=>setDraft(freshOwnHero(custom?.name)),open:()=>setDraft(custom??freshOwnHero()),story:null}}/>}
  </div>
  <footer className="qs-footer">
   <RealmButton onClick={()=>draft?setDraft(null):sheet?setSheet(false):edit?onBack():setStep('code')}><BackArrow/>Back</RealmButton>
   {draft?<RealmButton variant="primary" minWidth={190} disabled={busy||!complete} onClick={()=>{heroLibrary.remember(draft);setCustom(draft);setHeroId('own');setDraft(null)}}>{complete?'Done':profile?draft.paintings?.length?'Pick a painting':'Portrait needed':'Name your hero'}<Arrow/></RealmButton>
   :<RealmButton variant="primary" minWidth={220} disabled={busy||(hero.id==='own'&&!complete)} onClick={async()=>{if(await onStart(hero.profile.name,hero.profile.heroClass,DEFAULT_OPTIONS,code,hero.id==='own'?undefined:hero.id,hero.id==='own'?hero.profile:undefined)===false&&!edit){setSheet(false);setStep('code');setAnswer(null);setRetry(n=>n+1);}}}>{busy?'Saving…':edit?`Save as ${hero.short}`:`Join as ${hero.short}`}<Arrow/></RealmButton>}
  </footer>
 </main>;

 return <main className="realm qs jp" aria-labelledby="jp-title">
  <img className="jp-scene" src="/art/scenes/camp.svg" alt=""/><img className="jp-fire" src="/art/scenes/campfire.svg" alt=""/>
  <header className="qs-top"><span/><div className="qs-top-end"><RealmTools/></div></header>
  <div className="jp-main">
   <section className="jp-code realm-panel" aria-labelledby="jp-title">
    <h1 id="jp-title">Join a party</h1>
    <p>Enter the six letters from your host’s invite, or open the invite link they sent.</p>
    <div className="jp-boxes" role="group" aria-label="Party code">
     {Array.from({length:6},(_,i)=><input key={i} ref={el=>{boxes.current[i]=el;}} aria-label={`Letter ${i+1}`} value={code[i]??''} inputMode="text" autoComplete="off" autoCapitalize="characters" spellCheck={false}
      className={i===Math.min(code.length,5)&&lookup.state!=='found'?'next':''} autoFocus={i===code.length}
      onChange={e=>setLetter(i,e.target.value)} onKeyDown={e=>{if(e.key==='Backspace'&&!code[i]&&i>0){e.preventDefault();setCode(code.slice(0,i-1));boxes.current[i-1]?.focus();}}}/>)}
    </div>
    {status}
    {lookup.state==='error'?<RealmButton small onClick={()=>{setAnswer(null);setRetry(n=>n+1);}}>Retry connection</RealmButton>:null}
    {preview&&!saved?<button type="button" className="switch-link" aria-haspopup="dialog" disabled={busy} onClick={()=>setMoving(true)}>Already playing on another device?</button>:null}
   </section>
   <section className="jp-invite realm-panel" aria-label={preview?'Invitation':'Party preview'} aria-live="polite">
    <div className="jp-invite-frame">
     {preview?<>
      <img className="jp-banner" src={SCENE_FOR_BIOME[preview.biome].scene} alt=""/>
      <div className="jp-invite-head"><h2>{preview.title}</h2><p>Hosted by {preview.host}{preview.world?` · ${preview.world}`:''}</p></div>
      <p className="realm-eyebrow">Already at the fire</p>
      <ul className="jp-party">{preview.players.map((p,i)=>{const h=p.heroId?HEROES.find(x=>x.id===p.heroId):undefined;return <li key={i}>
       <Portrait art={h?.art??customHeroArt({name:p.name,heroClass:p.heroClass,color:'#a3bbf0'})} face={h?.face??CUSTOM_FACE} ratio={HERO_ART_RATIO} width={64} height={64} scale={1.6}/>
       <span>{p.name}</span></li>;})}</ul>
      <p className="jp-seats"><strong>{preview.players.length} of {preview.capacity} seats taken</strong> · {seatsLeft} open {seatsLeft===1?'seat':'seats'}</p>
      {joinable&&!saved?<p className="qs-note">Create your own hero or choose an available hero on the next screen.</p>:null}
     </>:<div className="jp-waiting"><img src="/art/scenes/join-lantern.svg" alt=""/><p>The host, tale and party appear here once the code matches an open party.</p></div>}
    </div>
   </section>
  </div>
  <footer className="qs-footer">
   <RealmButton onClick={onBack}><BackArrow/>Back</RealmButton>
   {saved?<RealmButton variant="primary" disabled={busy} onClick={()=>onResume(saved.id)}>Resume adventure<Arrow/></RealmButton>
    :preview&&!joinable?null
    :<RealmButton variant="primary" minWidth={200} disabled={busy||!joinable} onClick={()=>setStep('hero')}>Join Party<Arrow/></RealmButton>}
  </footer>
  {moving?<ReceiveHero code={code} onClose={()=>setMoving(false)} onReceive={onReceive}/>:null}
 </main>;
}
