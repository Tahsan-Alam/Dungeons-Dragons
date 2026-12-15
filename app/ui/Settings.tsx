'use client';
import {useEffect,useId,useRef,useState} from 'react';
import type {CSSProperties} from 'react';
import Modal from './Modal';
import {Icon} from './Art';
import {useTheme} from './Theme';
import type {useAudio} from './useAudio';
import {ACCENT_NAMES,ACCENT_PALETTES} from './appearance';
import ControlsSettings from './ControlsSettings';
import AISettings from './AISettings';
import AIDiagrams from './AIDiagrams';
import AIUsage from './AIUsage';
import {Chooser,KeyHints,MenuRow,Notches,OnOff,moveBetweenControls} from './MenuKit';
import {rankVoices,voiceLabel} from './narrator-voice';
import './settings.css';
import './options-menu.css';
export type SettingsSection='appearance'|'audio'|'controls'|'game'|'ai';
export interface SettingsProps{
 onClose:()=>void;onAI:()=>void;initialSection?:SettingsSection;
 audio:ReturnType<typeof useAudio>;
 game?:{kind:'solo'|'online';roomCode?:string;seed?:string;onGames:()=>void;onLeave?:()=>Promise<boolean>;busy?:boolean};
}
const SECTIONS=[['appearance','The look'],['audio','Sound'],['controls','Controls'],['game','At the table'],['ai','AI Features']] as const;
export default function Settings({onClose,onAI,audio,game,initialSection='appearance'}:SettingsProps){
 const[section,setSection]=useState<SettingsSection>(initialSection),[leave,setLeave]=useState(false),[leaving,setLeaving]=useState(false),[leaveError,setLeaveError]=useState(''),[copied,setCopied]=useState(false),[copyMessage,setCopyMessage]=useState('');
 const{colorMode,setColorMode,accent,setAccent,motion,setMotion,viewMode,setViewMode}=useTheme();const id=useId(),tabs=useRef<Array<HTMLButtonElement|null>>([]),panel=useRef<HTMLElement>(null),copyTimer=useRef<ReturnType<typeof setTimeout>|null>(null),leavePending=useRef(false);
 const[openedAt,setOpenedAt]=useState(initialSection);
 if(openedAt!==initialSection){setOpenedAt(initialSection);setSection(initialSection);setLeave(false);}
 useEffect(()=>{panel.current?.scrollTo({top:0})},[section]);
 useEffect(()=>()=>{if(copyTimer.current)clearTimeout(copyTimer.current)},[]);
 function select(index:number){if(leavePending.current)return;setSection(SECTIONS[index][0]);setLeave(false);tabs.current[index]?.focus()}
 async function leaveParty(){
  if(leavePending.current||game?.busy||!game?.onLeave)return;
  leavePending.current=true;setLeaving(true);setLeaveError('');
  try{if(await game.onLeave())game.onGames();else setLeaveError('Could not leave the party. Try again.')}catch{setLeaveError('Could not leave the party. Try again.')}finally{leavePending.current=false;setLeaving(false)}
 }
 async function copySeed(){if(!game?.seed)return;try{await navigator.clipboard.writeText(game.seed);setCopied(true);setCopyMessage('');if(copyTimer.current)clearTimeout(copyTimer.current);copyTimer.current=setTimeout(()=>setCopied(false),2000)}catch{setCopyMessage('Copy unavailable. Select the seed text to copy it.')}}
 const accentIndex=ACCENT_NAMES.indexOf(accent);
 const gems=useRef<Array<HTMLButtonElement|null>>([]);
 function chooseAccent(next:number){
  const index=(next+ACCENT_NAMES.length)%ACCENT_NAMES.length;
  setAccent(ACCENT_NAMES[index]);gems.current[index]?.focus();
 }
 return <Modal title="Game settings" className="game-menu options-menu" escHint={game?'Back to the table':'Back'} onClose={onClose} wide dismissible={!leaving}><div className="settings-shell"><AIUsage/><nav className="settings-navigation" role="tablist" aria-label="Settings sections" aria-orientation="vertical">{SECTIONS.map(([key,label],index)=><button key={key} ref={el=>{tabs.current[index]=el}} id={`${id}-${key}-tab`} role="tab" disabled={leaving} aria-selected={section===key} aria-controls={`${id}-${key}-panel`} tabIndex={section===key?0:-1} onClick={()=>{setSection(key);setLeave(false)}} onKeyDown={event=>{let next:number|undefined;if(['ArrowDown','ArrowRight'].includes(event.key))next=(index+1)%SECTIONS.length;if(['ArrowUp','ArrowLeft'].includes(event.key))next=(index+SECTIONS.length-1)%SECTIONS.length;if(event.key==='Home')next=0;if(event.key==='End')next=SECTIONS.length-1;if(next!==undefined){event.preventDefault();select(next)}}}>{label}</button>)}</nav>
 <section key={section} ref={panel} className="settings-content" id={`${id}-${section}-panel`} role="tabpanel" aria-labelledby={`${id}-${section}-tab`} tabIndex={-1} onKeyDown={moveBetweenControls}>
 {section==='ai'?<><AIDiagrams/><AISettings generatedEffects={audio.preferences.generatedSfx} onGeneratedEffects={audio.setGeneratedSfx}/></>:null}
 {section==='appearance'?<>
 <MenuRow name="Board lighting" id={`${id}-time`} why="Choose the board’s brightness. The world’s time of day only changes the scenery and accents."><Chooser label="Board lighting" describedBy={`${id}-time`} options={[{value:'light',label:'Light'},{value:'dark',label:'Dark'},{value:'system',label:'Your device'}]} value={colorMode} onChange={setColorMode}/></MenuRow>
 <MenuRow name="View" id={`${id}-view`} why="The scene shows your party standing in the world. The tactical map shows the same board from above. Your view only."><Chooser label="View" describedBy={`${id}-view`} options={[{value:'2.5d',label:'Scene'},{value:'2d',label:'Tactical map'}]} value={viewMode} onChange={setViewMode}/></MenuRow>
 <MenuRow name="Banner colour" id={`${id}-banner`} why="The colour of your buttons, rings and markers."><div className="mk-gems" role="radiogroup" aria-label="Banner colour" aria-describedby={`${id}-banner`} onKeyDown={event=>{
   const next=event.key==='ArrowLeft'?accentIndex-1:event.key==='ArrowRight'?accentIndex+1:event.key==='Home'?0:event.key==='End'?ACCENT_NAMES.length-1:undefined;
   if(next!==undefined){event.preventDefault();chooseAccent(next)}
  }}>{ACCENT_NAMES.map((name,i)=><button key={name} ref={el=>{gems.current[i]=el}} type="button" role="radio" data-menu-control="" tabIndex={i===accentIndex?0:-1} className={`mk-gem${accent===name?' on':''}`} aria-label={name[0].toUpperCase()+name.slice(1)} aria-checked={accent===name} onClick={()=>setAccent(name)} style={{'--gem':ACCENT_PALETTES[name].dark.accent} as CSSProperties}/>)}<span className="mk-gem-name" aria-hidden="true">{accent}</span></div></MenuRow>
 <MenuRow name="Motion" id={`${id}-motion`} why="Figures walking, the camera and menu animations."><Chooser label="Motion" describedBy={`${id}-motion`} options={[{value:'system',label:'Your device'},{value:'full',label:'Full'},{value:'reduced',label:'Reduced'}]} value={motion} onChange={setMotion}/></MenuRow>
 <p className="mk-aside">Only you see these choices; the party keeps its own.</p>
 </>:null}
 {section==='audio'?<>
 <MenuRow name="Mute game sounds" why="Music, surroundings, effects and menu clicks. Voices are separate."><OnOff label="Mute game sounds" on={audio.muted} onChange={audio.toggleMute}/></MenuRow>
 <h3 className="mk-group">Music</h3>
 <MenuRow name="Music" why="A theme for each region, by day and after dusk, and for the Keepers."><OnOff label="Music" on={audio.music} onChange={()=>audio.toggleMusic()}/></MenuRow>
 <MenuRow name="Music volume"><Notches label="Music volume" disabled={!audio.music} value={audio.preferences.musicVolume} onChange={audio.setMusicVolume}/></MenuRow>
 <h3 className="mk-group">The world</h3>
 <MenuRow name="Sounds of play" why="Dice, steps, blows, spells, creatures, chests and the road."><OnOff label="Sounds of play" on={audio.effects} onChange={()=>audio.toggleEffects()}/></MenuRow>
 <MenuRow name="Effects volume"><Notches label="Effects volume" disabled={!audio.effects} value={audio.preferences.effectsVolume} onChange={audio.setEffectsVolume}/></MenuRow>
 <MenuRow name="Surroundings" why="Birds, wind, crickets, waves and the camp fire."><Notches label="Surroundings volume" disabled={!audio.effects} value={audio.preferences.ambienceVolume} onChange={audio.setAmbienceVolume}/></MenuRow>
 <h3 className="mk-group">The table</h3>
 <MenuRow name="Table sounds" why="Pages, switches and soft, tactile clicks."><OnOff label="Table sounds" on={audio.interfaceSounds} onChange={()=>audio.toggleInterfaceSounds()}/></MenuRow>
 <MenuRow name="Table volume"><Notches label="Table sounds volume" disabled={!audio.interfaceSounds} value={audio.preferences.interfaceVolume} onChange={audio.setInterfaceVolume}/><button type="button" className="mk-link" data-ui-sound="off" disabled={!audio.interfaceSounds||audio.preferences.interfaceVolume===0} onClick={audio.previewSound}>Try it</button></MenuRow>
 <MenuRow name="Pointing sounds" why="A click when you point at or move between choices."><OnOff label="Hover and keyboard focus sounds" disabled={!audio.interfaceSounds} on={audio.preferences.hoverSounds} onChange={audio.setHoverSounds}/></MenuRow>
 <h3 className="mk-group">The narrator</h3>
 <MenuRow name="Device narration" why={audio.available?'Your device’s voice reads the story aloud.':'Your browser has no voice to read the story.'}><OnOff label="Device narration" disabled={!audio.available} on={audio.voice} onChange={()=>audio.toggleVoice()}/></MenuRow>
 <MenuRow name="Game Master replies" why="Read new chat replies aloud on this device. Other players choose for themselves."><OnOff label="Read chat replies aloud" disabled={!audio.available} on={audio.available&&!audio.preferences.muteReplies} onChange={enabled=>audio.setMuteReplies(!enabled)}/></MenuRow>
 <MenuRow name="Voice volume"><Notches label="Narration volume" value={audio.preferences.voiceVolume} onChange={audio.setVoiceVolume}/></MenuRow>
 <MenuRow name="Voice speed"><Notches label="Narration speed" min={.5} max={1.5} value={audio.preferences.speechRate} format={v=>`${v.toFixed(1)}×`} onChange={audio.setSpeechRate}/><button type="button" className="mk-link" disabled={!audio.available} onClick={audio.previewVoice}>Hear a line</button></MenuRow>
 <MenuRow name="Narrator voice" why="Automatic picks the most natural voice on this device for each Game Master."><Chooser label="Narrator voice" disabled={!audio.available||!audio.voices.length} options={[{value:'',label:'Automatic'},...rankVoices(audio.voices,'any',7).map(v=>({value:v.name,label:voiceLabel(v)}))]} value={audio.voices.some(v=>v.name===audio.preferences.narratorVoice)?audio.preferences.narratorVoice:''} onChange={v=>{audio.setNarratorVoice(v);audio.previewVoice()}}/></MenuRow>

 </>:null}
 {section==='controls'?<ControlsSettings section="bindings"/>:null}
 {section==='game'?<><ControlsSettings section="interaction"/>{game?<button className="settings-link" disabled={leaving} onClick={onAI}><span>Ask your Game Master</span><Icon name="arrow" size={17}/></button>:null}{game?<div className="current-game-settings"><h3>{game.kind==='online'?`Party ${game.roomCode}`:'This adventure'}</h3>{game.seed?<div className="seed-setting"><div><span>Seed</span><code>{game.seed}</code></div><button className="mk-link" onClick={()=>void copySeed()}>{copied?'Copied':'Copy'}</button></div>:null}{copyMessage?<p className="settings-description" role="status">{copyMessage}</p>:null}<p className="settings-description">{game.kind==='solo'?'Solo play pauses when you leave.':'Other players can continue while you are away.'}</p><button className="button primary full-width" disabled={leaving} onClick={game.onGames}>Save &amp; return to adventures<Icon name="arrow" size={17}/></button>{game.onLeave?<><button className="mk-link danger leave-party" disabled={game.busy||leaving} onClick={()=>{setLeaveError('');setLeave(true)}}>Leave party</button>{leave?<div className="setting-confirm" role="group" aria-label="Leave party confirmation"><p>Give up your seat? A companion takes over your character.</p><button className="button paper compact" disabled={leaving} onClick={()=>{setLeaveError('');setLeave(false)}}>Cancel</button><button className="button danger compact" disabled={game.busy||leaving} onClick={()=>void leaveParty()}>{leaving?'Leaving…':'Leave party'}</button>{leaveError?<p className="settings-leave-error" role="alert">{leaveError}</p>:null}</div>:null}</>:null}</div>:null}</>:null}
 </section>
 <footer className="options-foot"><KeyHints hints={[[['↑','↓'],'Choose'],[['←','→'],'Change'],[['Esc'],game?'Back to the table':'Back']]}/><span className="options-kept">Kept on this device · changes apply at once</span></footer>
 </div></Modal>;
}
