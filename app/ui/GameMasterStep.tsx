'use client';
import {useEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Shuffle,Library} from 'lucide-react';
import CharacterName from './CharacterName';
import {normalizeGameMasterName,GAME_MASTER_PERSONALITIES,gameMasterProfile,type GameMasterPersonality} from '../../game/game-master';
import {GUIDES,GUIDE_GROUPS,GUISES,characterName,guideTemperament,nextRoll,pickGuise,type Guise} from '../../game/creator-rolls';
import {castMaster,isMasterVoice,MASTER_VOICES,type MasterVoice} from '../../game/master-voice';
import type {VoiceSample} from './useAudio';
import {addPainting} from '../../game/own-paintings';
import {requestPainting} from './request-painting';
import {GUIDE_LIMIT,readGuides,rememberGuide,writeGuides,type SavedGuide,type GuideEntry} from '../../game/saved-guides';
import GuidePicker,{presets} from './GuidePicker';
import {PLAYER_PROMPT_LIMIT,promptLength} from '../../game/player-prompt';
import MasterManuscript from './MasterManuscript';
import MasterEther from './MasterEther';
import {useTheme} from './Theme';
import {gameMasterArt,GuideImage} from './GameMasterArt';
import {useCreation} from './useCreation';
import {CreatorActions,type GeneratorProps} from './CreatorActions';
import './game-master-setup.css';

const CHOICES = Object.entries(GAME_MASTER_PERSONALITIES) as [GameMasterPersonality, (typeof GAME_MASTER_PERSONALITIES)[GameMasterPersonality]][];
export type MasterDraft={
 gameMasterName:string;prefilledName?:boolean;temperament?:string;personality:GameMasterPersonality;guise:Guise;masterPrompt:string;masterReady:boolean;
 masterPaintings:string[];masterPortrait?:string;suggestedName?:string;sample?:string;chosenMood?:boolean;autoStyle?:GameMasterPersonality;masterRoll?:number;masterVoice?:MasterVoice;
};
export function masterName(s:MasterDraft){
 return normalizeGameMasterName(s.gameMasterName)??s.suggestedName??GUIDES[s.guise][0];
}
export function masterProfile(s:MasterDraft){
 if(!s.masterReady)return gameMasterProfile(s.personality);
 const profile=gameMasterProfile(s.personality,masterName(s),s.guise,s.temperament??guideTemperament(s.guise,s.masterPrompt));
 profile.voiceStyle=s.masterVoice??castMaster(s.guise,s.masterPrompt);
 if(s.masterPortrait)profile.portrait=s.masterPortrait;
 return profile;
}
type Method='roll'|'ai'|'paint';

// Do not replace a saved choice until the new image is actually ready to display.
async function loadPortrait(draft:MasterDraft,signal:AbortSignal){
 const art=new Image();
 art.src=gameMasterArt(masterProfile(draft)).art;
 const stop=()=>art.removeAttribute('src');
 signal.addEventListener('abort',stop,{once:true});
 const timer=setTimeout(stop,15000);
 try{await art.decode();}
 catch{throw new Error('Could not load the portrait. Your previous choices are still here.');}
 finally{clearTimeout(timer);signal.removeEventListener('abort',stop);}
}

export default function GameMasterStep({draft:s,update,scope,access,resume,summoning,setSummoning,sampleAudio}:GeneratorProps&{
 sampleAudio:VoiceSample;
 resume?:{name:string;run:()=>void};summoning:boolean;setSummoning:(value:boolean)=>void;draft:MasterDraft;update:(patch:Partial<MasterDraft>)=>void;
}){
 const creation=useCreation(scope),stage=useRef<HTMLElement>(null);
 const {reducedMotion}=useTheme();
 const job=useRef<AbortController|null>(null);
 const [reveal,setReveal]=useState(false);
 const [collection,setCollection]=useState<GuideEntry[]|null>(null);
 const [storageNote,setStorageNote]=useState('');
 const [storageError,setStorageError]=useState('');
 const [recentSave,setRecentSave]=useState(false);
 const [unpainted,setUnpainted]=useState<Partial<MasterDraft>|null>(null);
 useEffect(()=>()=>job.current?.abort(),[]);
 const name=normalizeGameMasterName(s.gameMasterName);
 const invalid=!!s.gameMasterName.trim()&&!name;
 const tooLong=promptLength(s.masterPrompt)>PLAYER_PROMPT_LIMIT;
 const ready=s.masterReady&&!summoning;
 const autoVoice=castMaster(s.guise,s.masterPrompt);
 const voice=s.masterVoice??autoVoice;
 const {stopSpeech}=sampleAudio;
 useEffect(()=>()=>stopSpeech(),[stopSpeech,voice,ready,s.guise]);
 const revealing=ready&&reveal&&!reducedMotion;
 const phase=summoning?'summoning':ready?'ready':'idle';
 const edit=(patch:Partial<MasterDraft>)=>{creation.setError('');setUnpainted(null);setRecentSave(false);setStorageNote('');update(patch);};
 function save(draft:MasterDraft){
  setStorageNote('');setRecentSave(false);
  try{
   const next=rememberGuide(readGuides(),{name:masterName(draft),guise:draft.guise,personality:draft.personality,temperament:draft.temperament,
    prompt:draft.masterPrompt,sample:draft.sample,portrait:draft.masterPortrait,masterVoice:draft.masterVoice});
   if(!next){setStorageNote(`Collection full. Remove a Game Master to save another (limit ${GUIDE_LIMIT}).`);return}
   writeGuides(next);setRecentSave(true);
  }catch{setStorageNote('Couldn’t save to this browser. You can still play with this Game Master.')}
 }
 function showCollection(){
  setStorageError('');
  try{setCollection(readGuides())}catch{setCollection([]);setStorageError('Couldn’t read the collection on this device.')}
 }
 function forget(ids:Set<string>){
  try{
   const remaining=readGuides().filter(g=>!ids.has(g.id));
   writeGuides(remaining);setCollection(remaining);setRecentSave(false);setStorageNote('');setStorageError('');
   return true;
  }catch{setStorageError('Couldn’t remove those Game Masters. Check browser storage and try again.');return false}
 }
 function choose(g:SavedGuide){
  setCollection(null);setReveal(false);
  edit({personality:g.personality,autoStyle:g.personality,temperament:g.temperament,chosenMood:true,guise:g.guise,masterPrompt:g.prompt,masterVoice:g.masterVoice,masterReady:true,
   gameMasterName:g.name,prefilledName:false,suggestedName:undefined,sample:g.sample,masterPortrait:g.portrait,
   masterPaintings:g.portrait?addPainting(s.masterPaintings,g.portrait):s.masterPaintings});
 }
 function randomPreset(){
  const pool=presets.filter(g=>!s.masterReady||g.guise!==s.guise);
  choose(pool[Math.floor(Math.random()*pool.length)]);
 }
 function browse(delta:number){
  const count=GUISES.length+s.masterPaintings.length;
  const current=s.masterPortrait?GUISES.length+s.masterPaintings.indexOf(s.masterPortrait):GUISES.indexOf(s.guise);
  const index=(current+delta+count)%count;
  const guise=s.masterReady?GUISES[index]??s.guise:GUIDE_GROUPS[s.personality].at(delta>0?0:-1)!;
  setReveal(false);
  edit({guise,masterReady:true,sample:undefined,suggestedName:undefined,masterPortrait:s.masterReady?s.masterPaintings[index-GUISES.length]:undefined});
 }
 async function paint(draft:MasterDraft,signal:AbortSignal):Promise<Partial<MasterDraft>>{
  const brief=draft.masterPrompt.trim();
  const description=brief.length>=3?brief:`${brief} ${draft.personality} ${draft.guise} storyteller named ${masterName(draft)} with an expressive face`.trim();
  const id=await requestPainting({kind:'master'},description,signal);
  const masterPaintings=addPainting(s.masterPaintings,id);
  return {masterPortrait:id,masterPaintings,guise:draft.guise};
 }
 async function generate(enabled:boolean):Promise<Partial<MasterDraft>|null>{
  const roll=nextRoll(s.masterRoll);
  const requested=(s.prefilledName?normalizeGameMasterName(characterName(s.masterPrompt)):undefined)??name;
  const result=await creation.run({action:'master',enabled,roll,prompt:s.masterPrompt,message:requested??'',
   traits:{},history:[],narrator:masterProfile(s)});
  if(!result?.master)return null;
  const {master}=result, personality=s.chosenMood?s.personality:master.disposition;
  const guise=!s.masterPrompt.trim()&&s.masterReady&&master.guise===s.guise?pickGuise(personality,roll,s.guise):master.guise;
  return {personality,autoStyle:master.disposition,guise,temperament:master.temperament??guideTemperament(guise,s.masterPrompt),
   gameMasterName:requested??master.name,prefilledName:false,masterPortrait:undefined,masterRoll:roll,suggestedName:undefined,sample:result.reply.slice(0,180)};
 }
 function cancel(){
  job.current?.abort();job.current=null;
  setUnpainted(null);
  creation.cancel();setSummoning(false);
 }
 async function summon(method:Method){
  if(job.current||invalid||tooLong)return;
  const controller=new AbortController(),{signal}=controller;
  job.current=controller;
  setReveal(false);setSummoning(true);creation.setError('');
  const start=performance.now();
  stage.current?.scrollIntoView({block:'nearest'});
  try{
   if(method!=='paint')setUnpainted(null);
   let patch=method==='paint'?unpainted??{}:await generate(method==='ai');
   if(!patch||signal.aborted)return;
   if((method==='paint'||(method==='ai'&&access?.imagesAvailable))&&!patch.masterPortrait){
    setUnpainted(patch);
    const painted=await paint({...s,...patch},signal);
    if(signal.aborted)return;
    patch={...patch,...painted};
    setUnpainted(patch);
   }
   await loadPortrait({...s,...patch,masterReady:true},signal);
   // A fast local roll gets one build-up. Never add a delay to a long wait.
   const remaining=900-(performance.now()-start);
   if(!reducedMotion&&remaining>0)await new Promise(resolve=>setTimeout(resolve,remaining));
   if(signal.aborted)return;
   setUnpainted(null);setReveal(!reducedMotion);
   update({...patch,masterReady:true});
   save({...s,...patch,masterReady:true});
   stage.current?.scrollIntoView({block:'nearest'});
  }catch(error){
   if(!signal.aborted)creation.setError(error instanceof Error?error.message:'Could not create this Game Master.');
  }finally{
   if(!signal.aborted){job.current=null;setSummoning(false);}
  }
 }
 return <div className="gm-setup-step">
  <figure ref={stage} className="gm-setup-stage" data-phase={phase} data-reveal={revealing||undefined}>
   <div className="gm-gallery">
    <button type="button" aria-label="Previous portrait" disabled={summoning} onClick={()=>browse(-1)}><ChevronLeft/></button>
    <div className="gm-medallion">
     {!ready||revealing?<MasterEther active={summoning} input={s.gameMasterName+s.masterPrompt+s.personality+(s.chosenMood?'!':'')} reducedMotion={reducedMotion}/>:null}
     {ready?<GuideImage key={s.masterPortrait} showMissing className="gm-setup-art" profile={masterProfile(s)} alt={s.masterPortrait?'Painted Game Master':'Game Master portrait, '+s.guise} onAnimationEnd={()=>setReveal(false)}/>:null}
     {revealing?<i className="gm-bloom" aria-hidden="true"/>:null}
     <span aria-hidden="true">✦</span>
    </div>
    <button type="button" aria-label="Next portrait" disabled={summoning} onClick={()=>browse(1)}><ChevronRight/></button>
   </div>
   <figcaption aria-live="polite">
    {ready?<><strong>{masterName(s)}</strong>
     <blockquote>“{s.sample??GUIDES[s.guise][2]}”</blockquote></>:<>
     <strong>{summoning?'Summoning…':'The Ether'}</strong>
     <p>{summoning?'Your Game Master is taking shape.':'Describe your guide or choose a familiar face.'}</p></>}
    {s.masterPaintings.length?<div className="gm-paintings" role="group" aria-label="Your paintings">
     <button className="qs-link" disabled={summoning} aria-pressed={s.masterReady&&!s.masterPortrait} onClick={()=>edit({masterReady:true,masterPortrait:undefined})}>Illustration</button>
     {s.masterPaintings.map((id,i)=><button key={id} className="qs-link" disabled={summoning} aria-pressed={s.masterPortrait===id} onClick={()=>edit({masterReady:true,masterPortrait:id})}>Painting {s.masterPaintings.length-i}</button>)}
    </div>:null}
   </figcaption>
  </figure>
  <div className="gm-setup-panel realm-panel">
   {resume?<button className="qs-link gm-resume" disabled={summoning} onClick={resume.run}>Resume draft · {resume.name}</button>:null}
   <div className="gm-pick-actions">
    <button type="button" className="qs-link" disabled={summoning} aria-haspopup="dialog" onClick={showCollection}><Library size={17}/>Choose Game Master</button>
    <button type="button" className="qs-link" disabled={summoning} onClick={randomPreset}><Shuffle size={16}/>Random preset</button>
   </div>
   <CharacterName master value={s.gameMasterName} description={s.masterPrompt} placeholder={s.masterReady?s.suggestedName??GUIDES[s.guise][0]:'Leave it to chance'}
    disabled={summoning} invalid={invalid} onChange={gameMasterName=>edit({gameMasterName,prefilledName:false,suggestedName:undefined,sample:undefined})}/>
   {invalid?<p role="alert">Use a name without angle brackets.</p>:null}
   <MasterManuscript value={s.masterPrompt} disabled={summoning} onChange={masterPrompt=>edit({masterPrompt})}/>
   <div className="gm-temperament" aria-live="polite">
    <span>Personality</span>
    {s.masterReady?<strong>{s.temperament??guideTemperament(s.guise,s.masterPrompt)}</strong>
     :<small>{summoning?'Taking shape…':'Generated from your description'}</small>}
   </div>
   <fieldset disabled={summoning}>
    <legend>Play style</legend>
    <div className="gm-setup-options">
     <button type="button" className="realm-choice" aria-pressed={!s.chosenMood} onClick={()=>edit({chosenMood:false,personality:s.autoStyle??s.personality})}>Auto</button>
     {CHOICES.map(([id,option])=><button className="realm-choice" key={id} type="button" aria-pressed={!!s.chosenMood&&s.personality===id}
      onClick={()=>edit({personality:id,chosenMood:true,autoStyle:s.autoStyle??s.personality})}>{option.label}</button>)}
    </div>
    <p>{!s.chosenMood&&!s.masterReady?'Auto picks a play style when you generate. Choose one to set the challenge yourself.':
     <>{!s.chosenMood?<strong>Auto · {GAME_MASTER_PERSONALITIES[s.personality].label} — </strong>:null}{GAME_MASTER_PERSONALITIES[s.personality].description}</>}</p>
   </fieldset>
   {ready?<div className="gm-voice">
    <label htmlFor="gm-voice">Voice</label>
    <select id="gm-voice" aria-label="Game Master voice" value={s.masterVoice??''}
     onChange={event=>edit({masterVoice:isMasterVoice(event.target.value)?event.target.value:undefined})}>
     <option value="">Auto · {MASTER_VOICES[autoVoice].label}</option>
     {Object.entries(MASTER_VOICES).map(([id,item])=><option key={id} value={id}>{item.label}</option>)}
    </select>
    {sampleAudio.available?<button type="button" className="qs-link" disabled={!sampleAudio.preferences.voiceVolume}
     onClick={()=>sampleAudio.speaking?stopSpeech():sampleAudio.readCaption(s.sample??GUIDES[s.guise][2],voice)}>
     {sampleAudio.speaking?'Stop sample':sampleAudio.preferences.voiceVolume?'Device sample':'Voice muted'}
    </button>:null}
   </div>:null}
   <CreatorActions creation={creation} disabled={invalid||tooLong||summoning} onCancel={summoning?cancel:undefined}
    onPaint={ready||unpainted?()=>summon('paint'):undefined} retry={!!unpainted} kind="master" onGenerate={ai=>summon(ai?'ai':'roll')} access={access}/>
   {!summoning&&unpainted?.masterRoll!==undefined?<button type="button" className="qs-link" onClick={()=>edit({...unpainted,masterReady:true,masterPortrait:undefined})}>Keep character with built-in art</button>:null}
   <div className="gm-save" role="status">
    {storageNote||(recentSave&&ready?'Saved on this device.':'')}
    {ready&&!invalid&&!tooLong&&!recentSave?<button type="button" className="qs-link" onClick={()=>save(s)}>Save to collection</button>:null}
   </div>
  </div>
  {collection?<GuidePicker guides={collection} onPick={choose} onDelete={forget} onRandom={randomPreset} error={storageError} onClose={()=>setCollection(null)}/>:null}
 </div>;
}
