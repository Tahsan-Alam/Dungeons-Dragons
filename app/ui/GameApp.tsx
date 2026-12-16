'use client';
import {DEFAULT_OPTIONS} from '../../game/types';
import type {HeroProfile} from '../../game/creation';
import {useCallback,useEffect,useEffectEvent,useRef,useState} from 'react';
import type {GameOptions,HeroClass,ReplayArchive} from '../../game/types';
import {gameMasterDisposition,gameMasterName} from '../../game/game-master';
import {masterVoice} from '../../game/master-voice';
import {useSession} from './useSession';
import {useAudio} from './useAudio';
import {Setup,Lobby} from './Menu';
import Landing from './Landing';
import AppHeader from './AppHeader';
import Settings from './Settings';
import TooltipLayer from './TooltipLayer';
import {useControls} from './useControls';
import {bindingLabel,type ControlAction} from './controls';
import PlayTable from './PlayTable';
import Storyteller from './Storyteller';
import {SharedRollCard,bigMoment} from './RollCard';
import {usePlayback} from './usePlayback';
import {useRollFeed} from './useRollFeed';
import type {StoryBlueprint} from '../../game/creation';
import Replay from './Replay';
import GuideBook from './GuideBook';
import Modal from './Modal';
import Toast from './Toast';
import {RealmToolsContext} from './RealmKit';
import {playerBoard} from '../../game/travel';
import {currentRoom} from '../../game/structure-board';
import {currentNarration} from '../../game/ai';
import {nextNarrationCue} from './narration-cue';
import ChapterMap from './ChapterMap';
import {useNarration} from './NarrationControls';
import ChapterOpening from './ChapterOpening';
import {useGeneratedSounds} from './sound/useGeneratedSounds';
import {useSoundDirector} from './sound/useSoundDirector';
import AskScene from './AskScene';
import type {PreviewTurn} from './TurnAdvice';
import AdventureEnd from './AdventureEnd';
import {routeView} from './route-map';
import {adventureRecap} from './recap';
import {saveDialogue} from './narrator-thread';
import {useDialogue} from './useDialogue';
import './settings.css';

type Screen='home'|'games'|'solo'|'online'|'join'|'play'|'replay';
// Only the creator mode belongs in browser history. Tab changes stay inside the device draft.
function draftMode():'solo'|'online'|undefined{
 const mode=history.state?.questDraft;
 return mode==='solo'||mode==='online'?mode:undefined;
}
export default function GameApp(){
 const state=useSession(),audio=useAudio();const{preferences}=useControls();
 const[screen,setScreen]=useState<Screen>('home'),[modal,setModal]=useState<'help'|'ai'|'idea'|'settings'|null>(null),[settingsTab,setSettingsTab]=useState<'appearance'|'controls'|'ai'|'audio'>('appearance'),[chapter,setChapter]=useState(false),[chapterStep,setChapterStep]=useState<'map'|'opening'>('map'),[journalAsk,setJournalAsk]=useState<{tab:'dialogue';at:number}|null>(null),[code,setCode]=useState(''),[replay,setReplay]=useState<{archive:ReplayArchive;title:string;eventId?:number}|null>(null);
 const[tableDialogOpen,setTableDialogOpen]=useState(false),[includeOpeningRolls,setIncludeOpeningRolls]=useState(false),[sharedRollPaused,setSharedRollPaused]=useState(false);
 const[setupBlocked,setSetupBlocked]=useState(false),[quick,setQuick]=useState(false);
 const previewTurn=useRef<PreviewTurn>(null);
 const [starter,setStarter]=useState<StoryBlueprint>();
 const [libraryFocus,setLibraryFocus]=useState<string|null>(null);
 const setupLock=useRef(false),setupUrl=useRef('');
 const setSetupNavigationBlock=useCallback((blocked:boolean)=>{setupLock.current=blocked;if(blocked)setupUrl.current=location.href;setSetupBlocked(blocked);},[]);
 useEffect(()=>{if(!setupBlocked)return;const guard=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};window.addEventListener('beforeunload',guard);return()=>window.removeEventListener('beforeunload',guard);},[setupBlocked]);
 const navigationEpoch=useRef(0),inviteRecovered=useRef(false),lastChapter=useRef(''),lastNarration=useRef('');const playback=usePlayback({id:screen==='play'?state.activeId:null,table:screen==='play'?state.game:null,solo:state.soloSteps,archive:state.archive,playerId:state.session?.playerId??'you',speed:preferences.turnSpeed});
 // While other turns play out the table draws each step; it always ends on the session's state.
 const table=screen==='play'&&playback.shown?playback.shown:state.game,game=table?playerBoard(table,state.session?.playerId??'you'):null;
 const rolls=useRollFeed(screen==='play'?state.activeId:null,screen==='play'?table:null,state.session?.playerId??'you',includeOpeningRolls,preferences.turnSpeed==='skip');
 function skipPresentation(){
  if(state.game)rolls.skipThrough(state.game);
  setSharedRollPaused(false);
  playback.skip();
 }
 // eslint-disable-next-line react-hooks/set-state-in-effect -- the invite link is read after hydration; the server renders the title screen
 useEffect(()=>{const url=new URL(location.href),c=url.searchParams.get('room'),draft=draftMode();if(c&&/^[A-Z]{6}$/i.test(c)){setCode(c.toUpperCase());setScreen('join')}else if(draft)setScreen(draft);else if(url.hash==='#games')setScreen('games')},[]);
 const recoverInvite=useEffectEvent(()=>{
  const invite=new URL(location.href).searchParams.get('room')?.toUpperCase();
  if(!invite||!state.libraryReady||inviteRecovered.current)return;
  inviteRecovered.current=true;
  const saved=state.library.find(g=>g.roomCode===invite&&g.status!=='unavailable');
  if(saved)void open(saved.id);
 });
 useEffect(()=>{recoverInvite()},[state.libraryReady]);
 const openChapter=useEffectEvent(()=>{if(screen==='play'&&game&&game.status==='playing'){const id=state.activeId,front=lastChapter.current;const key=`${id}-${game.scene}`;if(!front.startsWith(`${id}-`)||game.scene>Number(front.slice(front.lastIndexOf('-')+1))){lastChapter.current=key;setChapterStep('map');setChapter(preferences.showChapterScenes&&!currentRoom(game))}}});
 useEffect(()=>{openChapter()},[screen,game?.scene,state.activeId,game?.status,preferences.showChapterScenes]);
 const narrateNext=useEffectEvent(()=>{if(!game||screen!=='play')return;const cue=nextNarrationCue(game,state.activeId,lastNarration.current);if(cue){lastNarration.current=cue.key;const guide=game.options.creation?.narrator;audio.speak(cue.caption,masterVoice(guide,game.options.narratorPrompt)??gameMasterDisposition(guide)??null)}});
 useEffect(()=>{narrateNext()},[game?.eventSequence,game?.story?.narrations.length,audio.voice,screen,state.activeId]);
 async function start(name:string,cls:HeroClass,options:GameOptions,joinCode:string,heroId?:string,customHero?:HeroProfile){const epoch=++navigationEpoch.current;const ok=screen==='solo'?await state.startSolo(name,cls,options,heroId):screen==='online'?await state.createRoom(name,cls,options,heroId):await state.joinRoom(joinCode,name,cls,heroId,customHero);if(epoch!==navigationEpoch.current){if(ok)state.backToLibrary();return}if(!ok)return false;if(ok){if((screen==='solo'||screen==='online')&&!quick){if(draftMode())history.replaceState(null,'');try{localStorage.removeItem('painted-realms-creator-v2-'+screen);localStorage.removeItem('painted-realms-setup-v1-'+screen);localStorage.removeItem('painted-realms-setup-v2-'+screen);}catch{}}setIncludeOpeningRolls(screen!=='join');lastChapter.current='';lastNarration.current='';setScreen('play')}}
 async function receiveSeat(data:unknown){
  const epoch=++navigationEpoch.current;
  const entry=await state.receiveSeat(data);
  if(epoch!==navigationEpoch.current){state.backToLibrary();return;}
  lastChapter.current=entry.status==='lobby'?'':`${entry.id}-${entry.scene}`;
  lastNarration.current='';
  setIncludeOpeningRolls(false);
  setScreen('play');
 }
 function silence(){audio.stopSpeech()}
 function navigate(destination:'home'|'games',record=true){if(setupLock.current){if(!record&&setupUrl.current&&location.href!==setupUrl.current)history.pushState(null,'',setupUrl.current);return;}navigationEpoch.current++;setIncludeOpeningRolls(false);setSharedRollPaused(false);silence();setChapter(false);setModal(null);setLibraryFocus(destination==='games'?(screen==='replay'?libraryFocus:state.activeId):null);setReplay(null);state.backToLibrary();setScreen(destination);const url=new URL(location.href);url.searchParams.delete('room');url.hash=destination==='games'?'games':'';if(record&&draftMode())history.replaceState(null,'',url);else if(record&&url.href!==location.href)history.pushState(null,'',url)}
 async function openCamp(){
  const epoch=++navigationEpoch.current;
  const ok=await state.createRoom('Host','ranger',{...DEFAULT_OPTIONS,companions:0,aiEnabled:false},undefined,true);
  if(epoch!==navigationEpoch.current){if(ok)state.backToLibrary();return;}
  if(ok){
   lastChapter.current='';lastNarration.current='';setQuick(false);setIncludeOpeningRolls(true);setScreen('play');
   const url=new URL(location.href);url.hash='';url.searchParams.delete('room');history.pushState(null,'',url);
  }
 }
 function newQuest(mode:'solo'|'online'){
  if(mode==='online'){void openCamp();return;}
  const url=new URL(location.href);url.hash='';url.searchParams.delete('room');
  history.pushState({questDraft:mode},'',url);
  setQuick(false);setScreen(mode);
 }
 function quickQuest(tale?:StoryBlueprint){setStarter(tale);setQuick(true);setScreen('solo')}
 function menu(){navigate('games')}
 function home(){navigate('home')}
 function leaveSetup(){
  if(draftMode()&&history.length>1)history.back();
  else home();
 }
 // The creator is a single history entry regardless of the number of tabs visited.
 const restoreFromHistory=useEffectEvent(()=>{
  const draft=draftMode();
  if(draft&&!setupLock.current){setQuick(false);setScreen(draft);}
  else navigate(location.hash==='#games'?'games':'home',false);
 });
 useEffect(()=>{const restore=()=>restoreFromHistory();window.addEventListener('popstate',restore);return()=>window.removeEventListener('popstate',restore)},[]);
 async function open(id:string){
  setIncludeOpeningRolls(false);
  const epoch=++navigationEpoch.current;
  const ok=await state.openSaved(id);
  if(epoch!==navigationEpoch.current){if(ok)state.backToLibrary();return;}
  if(ok){
   const entry=state.library.find(g=>g.id===id);
   lastChapter.current=entry?.status==='lobby'?'':`${id}-${entry?.scene??0}`;
   lastNarration.current='';
   setScreen('play');
  }
 }
 async function watch(id:string,eventId?:number){const epoch=++navigationEpoch.current;silence();const archive=await state.replayFor(id);if(epoch!==navigationEpoch.current)return;if(!archive){state.setError('There is no recorded play for this game yet.');return;}setChapter(false);setModal(null);const entry=state.library.find(g=>g.id===id);setLibraryFocus(id);setReplay({archive,eventId,title:entry?.taleTitle&&entry.title.startsWith(`${entry.heroName} · `)?entry.taleTitle:entry?.title||'Game replay'});state.backToLibrary();setScreen('replay')}
 function settings(){setSettingsTab('appearance');setModal('settings')}
 const tools={onHelp:()=>setModal('help'),onSettings:settings};
 const caption=game?currentNarration(game):'';
 const route=game?routeView(game):null;
 // Play the confirmed transition with the departing board's clips before switching packs.
 useSoundDirector({screen,game:game??null,speed:preferences.turnSpeed,adventureId:state.activeId??null,playerId:state.session?.playerId??'you',road:!!(chapter&&chapterStep==='map'&&route&&game?.status==='playing')});
 useGeneratedSounds({game:screen==='play'?game??null:null,adventureId:state.activeId??null,room:state.room,session:state.session,enabled:!game?.options.builtInOnly&&audio.preferences.generatedSfx&&audio.effects&&audio.preferences.effectsVolume>0});
 const narration=useNarration({game:screen==='play'?game:null,room:state.room,session:state.session,audio});
 const {readingControls:reading,listen}=narration;
 const chatOpen=modal==='ai'||modal==='idea';
 const {thread,recordExchange,notice}=useDialogue({id:state.activeId,game:screen==='play'?game:null,room:state.room,open:chatOpen,readReplies:narration.readReplies});
 async function deleteSaved(id:string){
  const removed=await state.deleteSaved(id);
  if(removed)saveDialogue(id,null);
  return removed;
 }
 const sharedRoll=rolls.queue[0];
 const rollCard=screen==='play'&&game&&sharedRoll&&(!modal||chatOpen)&&!(chapter&&game.status==='playing')&&!tableDialogOpen?
  <SharedRollCard key={sharedRoll.event.id} speed={preferences.turnSpeed} onSkip={playback.playing||rolls.queue.length>1?skipPresentation:undefined}
   roll={sharedRoll} remaining={rolls.queue.length} paused={sharedRollPaused} big={bigMoment(sharedRoll.event,game)}
   onPausedChange={setSharedRollPaused} onDone={()=>rolls.dismiss(sharedRoll.event.id)}/>:null;
 const recap=screen==='play'&&game&&game.status!=='playing'?adventureRecap(game):null;
 const keys=(actions:ControlAction[])=>actions.map(action=>preferences.bindings[action].find(Boolean)).filter(Boolean).map(key=>bindingLabel(key!)).join(' / ');
 return <><div data-screen={screen} className={`app-root ${screen==='play'||screen==='replay'||screen==='solo'||screen==='online'||screen==='join'?'immersive':''}`}>{screen==='play'||screen==='games'||screen==='replay'?null:<AppHeader inert={setupBlocked} active={screen==='home'?'home':null} onHome={home} onGames={menu} onHelp={()=>setModal('help')} onSettings={settings}/>}<div className="app-content">
 {screen==='home'||screen==='games'?<Landing
  games={state.library} boards={state.libraryBoards} ready={state.libraryReady} disabled={state.busy||!state.libraryReady}
  libraryOpen={screen==='games'} initialId={libraryFocus} onHome={home} onReplay={watch} onUpdate={state.updateSaved} onDelete={deleteSaved}
  muted={audio.muted} onMute={audio.toggleMute} onSound={()=>{setSettingsTab('audio');setModal('settings')}}
  onNew={newQuest} onQuick={quickQuest} onJoin={()=>setScreen('join')} onHelp={()=>setModal('help')} onSettings={settings} onResume={open}/>
 :screen==='replay'&&replay?<Replay key={replay.title} eventId={replay.eventId} archive={replay.archive} title={replay.title} onBack={menu} onSettings={settings} onHelp={()=>setModal('help')} suspended={!!modal}/>:screen==='solo'||screen==='online'||screen==='join'?<RealmToolsContext.Provider value={tools}><Setup sampleAudio={audio} join={{library:state.library,onResume:open,onReceive:receiveSeat}} key={quick?'quick':'custom'} mode={screen} quick={quick&&screen==='solo'} starter={quick&&screen==='solo'?starter:undefined} onBack={leaveSetup} onStart={start} busy={state.busy||!state.libraryReady} initialCode={code} onAISettings={()=>{setSettingsTab('ai');setModal('settings')}} onNavigationBlockChange={setSetupNavigationBlock}/></RealmToolsContext.Provider>:state.room&&!state.room.game&&state.session?<RealmToolsContext.Provider value={tools}><Lobby sampleAudio={audio} join={{library:state.library,onResume:open,onReceive:receiveSeat}} onAISettings={()=>{setSettingsTab('ai');setModal('settings')}} room={state.room} session={state.session} busy={state.busy} command={state.command} onMenu={menu} reconnecting={state.connection==='reconnecting'}/></RealmToolsContext.Provider>:table?<PlayTable command={state.command} talking={narration.speaking} previewRef={previewTurn} key={state.activeId??'table'} playback={{...playback,speed:preferences.turnSpeed,skip:skipPresentation}} game={table} room={state.room} session={state.session} busy={state.busy} connection={state.connection} onAction={state.action} onMenu={menu} onTitle={home} onHelp={()=>setModal('help')} onAI={mode=>setModal(mode??'ai')} onSettings={settings} onTableDialogChange={setTableDialogOpen} sceneOpen={chapter} voice={narration.enabled} voiceControls={narration.controls} music={audio.music} onMusic={audio.toggleMusic} onSkip={()=>state.command({type:'skip'})} rollsPending={rolls.queue.length>0} sharedRoll={rollCard} thread={thread} onListen={listen} journalRequest={journalAsk} onNarrate={state.narrate} onSteer={state.steer}/>:<div className="loading-screen"><p>{state.connection==='moved'?'Your hero moved to another device. Continue playing there.':'Game disconnected. Your saved games are still available.'}</p><button className="button paper" onClick={menu}>Adventures</button></div>}
 </div> </div>
 {state.error?<Toast message={state.error} onDismiss={()=>state.setError('')}/>:null}
 {chapter&&screen==='play'&&game?.status==='playing'&&route&&chapterStep==='map'?<ChapterMap key={`map-${state.activeId}-${game.scene}`} game={game} view={route} onClose={()=>setChapterStep('opening')}/>:null}
 {chapter&&screen==='play'&&game?.status==='playing'&&(!route||chapterStep==='opening')?<ChapterOpening key={`open-${state.activeId}-${game.scene}`} game={game} caption={caption} talking={narration.speaking} reading={reading} onClose={()=>setChapter(false)}/>:null}
 {screen==='play'&&game&&recap&&!rolls.queue.length?<AdventureEnd key={`end-${state.activeId}`} game={game} caption={caption} reading={reading} onReplay={state.activeId?eventId=>void watch(state.activeId!,eventId):undefined} onAdventures={menu} onTitle={home}/>:null}
 {modal==='help'?<GuideBook onClose={()=>setModal(null)} onCustomize={()=>{setSettingsTab('controls');setModal('settings')}} moveKeys={keys(['moveUp','moveDown','moveLeft','moveRight'])} panKeys={keys(['panUp','panDown','panLeft','panRight'])}/>:null}
 {notice&&!modal&&screen==='play'&&game?<div className="gm-notice gm-scene" role="status">
   <button type="button" onClick={()=>setModal('ai')}><strong>{gameMasterName(game.options.creation?.narrator)??'Game Master'}{notice.name?' replied to '+notice.name:''}</strong><span>{notice.answer}</span></button>
 </div>:null}
 {chatOpen&&screen==='play'&&game?<AskScene key={state.activeId} command={state.command} busy={state.busy} chatControls={narration.chatControls} paused={narration.paused} startIdea={modal==='idea'} onTrial={state.busy||playback.playing||rolls.queue.length?undefined:state.action} onPreview={state.busy||playback.playing||rolls.queue.length?undefined:position=>{setModal(null);previewTurn.current?.(position)}} reading={reading} game={game} room={state.room} session={state.session} thread={thread} talking={narration.speaking} onExchange={recordExchange} onListen={audio.available?narration.device:undefined} onDialogue={()=>{setModal(null);setJournalAsk({tab:'dialogue',at:Date.now()})}} onClose={()=>setModal(null)}/>:null}
 {modal==='ai'&&!(screen==='play'&&game)?<Modal title={`Ask ${gameMasterName(game?.options.creation?.narrator)??'Pip'}`}  onClose={()=>setModal(null)} wide><Storyteller game={game} room={state.room} session={state.session} narrate={state.narrate} steer={state.steer} busy={state.busy} preferences={audio.preferences} automaticSpeaking={audio.speaking} thread={thread} onExchange={recordExchange}/></Modal>:null}

 {modal==='settings'?<Settings onClose={()=>setModal(null)} initialSection={settingsTab} audio={{...audio,toggleVoice:narration.toggleDevice,previewVoice:narration.preview}} onAI={()=>setModal('ai')} game={screen==='play'?{kind:state.room?'online':'solo',roomCode:state.room?.code,seed:game?.options.seed||state.room?.options.seed,onGames:menu,onLeave:state.room?async()=>!!(await state.command({type:'leave'})):undefined,busy:state.busy}:undefined}/>:null}

 <TooltipLayer/>
 </>
}
