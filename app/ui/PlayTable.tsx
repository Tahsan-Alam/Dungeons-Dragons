'use client';
import {PresenceMark} from './Presence';
import {seatPresence} from '../../game/party';
import {trialOptions} from '../../game/trials';
import {useEffect,useId,useEffectEvent,useMemo,useRef,useState,useImperativeHandle,type Ref,type ReactNode} from 'react';
import {worldLight} from './world-light';
import './world-light.css';
import {ChevronDown,Menu} from 'lucide-react';
import type {Actor,Cell,GameAction,GameState,RoomView,Session} from '../../game/types';
import {TEMPER} from '../../game/temper';
import {discoveries,DiscoveryButton,DiscoveryDialog} from './Discoveries';
import PartyDecision from './PartyDecision';
import {chapterRound,dilemma} from '../../game/decisions';
import {CLASS_INFO,SUPPORT_ABILITY} from '../../game/types';
import {CLASS,areaTechniqueFoes,hasLineOfSight,canUsePassage,canUseTechnique,encounterCleared,getReachable,getQuestAction,getValidTargets,techniqueTargets} from '../../game/engine';
import {BOON,FOE_ROLE,TECHNIQUE} from '../../game/tactics';
import {COVER,FOLLOW_UP,coverFrom} from '../../game/teamwork';
import {goalStatus} from './GoalMarks';
import type {BoonId} from '../../game/types';
const BOON_ICON:Record<BoonId,string>={vigor:'heart',aim:'sword',bulwark:'shield',stride:'move',tonic:'potion',focus:'spark',light:'lantern'};
import {actorEffects,actorHint,guardText,intentWords,powerHint} from './actor-hints';
import {actorBoardName,allActors,playerBoard} from '../../game/travel';
import {boardKey,boardName,currentRoom,passagesFor,PREVIOUS_CHAPTER} from '../../game/structure-board';
import {currentNarration} from '../../game/ai';
import {storyGoal} from '../../game/campaign';
import {KEEPER_PROFILE,armorOf} from '../../game/keepers';
import Board,{type Tool,type BoardControls} from './Board';
import {Icon} from './Art';
import {CreaturePalette} from './ThemeCreature';
import {themeForStory} from '../../game/world-theme';
import {ActorPortrait} from './ActorArt';
import HeroDetails from './HeroDetails';
import {approachTarget,guidancePosition,suggestTurn} from '../../game/guidance';
import TurnAdvice,{type PreviewTurn} from './TurnAdvice';
import Modal from './Modal';
import PauseMenu from './PauseMenu';
import {gameMasterName} from '../../game/game-master';
import {GameMasterPortrait} from './GameMasterArt';
import ChapterMap from './ChapterMap';
import {routeView} from './route-map';
import JournalDrawer,{type JournalEntry,type JournalTab} from './JournalDrawer';
import {OwnRoll} from './RollCard';
import AttackDetails from './AttackDetails';
import {attackForecast,prepareAttackRoll,findAttackRollResult,type AttackRollRequest} from './attack-roll';
import {useControls} from './useControls';
import {actionForKey,bindingLabel,eventBinding,type ControlAction,type TurnSpeed} from './controls';
import {TURN_STEP_MS} from './turn-playback';
import TurnBanner from './TurnBanner';
import {turnGuidance} from './turn-guidance';
import {upcomingTurns} from './turn-order';
import {healthLevel} from './readability';
import type {Exchange} from './narrator-thread';
import SealedNote,{SealSigil,sealedOpened,markSealedOpened} from './SealedNote';
import {sealedNoteFor} from '../../game/secrets';
import './controls.css';
import './realm-kit.css';
import './play-hud.css';
import './play-layout.css';

const ROMAN=['I','II','III','IV','V'];
const tiles=(a:{x:number;y:number},b:{x:number;y:number})=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);

type Props={previewRef?:Ref<PreviewTurn>;game:GameState;room:RoomView|null;session:Session|null;busy:boolean;connection:string;onAction:(a:GameAction)=>Promise<boolean>;onMenu:()=>void;/** Back to the title screen (from the pause menu). */onTitle?:()=>void;onHelp:()=>void;onAI:(mode?:'idea')=>void;onSettings:()=>void;onTableDialogChange:(open:boolean)=>void;
 voice:boolean;voiceControls:ReactNode;music:boolean;onMusic:()=>void;onSkip:()=>void;rollsPending?:boolean;sharedRoll?:ReactNode;
 thread?:Exchange[];onListen?:(line:string)=>void;onNarrate?:()=>unknown;onSteer?:(text:string)=>Promise<unknown>;
 /** Opens the Journal on a tab from outside, for example Ask’s Dialogue Log. */
 journalRequest?:{tab:JournalTab;at:number}|null;
 /** A chapter scene is over the table: the sealed note waits until it closes. */
 sceneOpen?:boolean;
 /** Other characters' turns playing out step by step (usePlayback): the table follows them and waits for dice and walking. */
 playback?:{playing:boolean;step:string;advance:()=>void;skip:()=>void;speed:TurnSpeed}};

/** The play screen: the board fills the window and the controls float over the scene (design canvas, Play screen page). */
export default function PlayTable({game:table,previewRef,room,session,busy,connection,onAction,onMenu,onTitle,onHelp,onAI,onSettings,onTableDialogChange,voice,voiceControls,music,onMusic,onSkip,rollsPending=false,sharedRoll,thread=[],onListen,onNarrate,onSteer,journalRequest,sceneOpen=false,playback}:Props){
 const me=session?.playerId||'you';
 const game=useMemo(()=>playerBoard(table,me),[table,me]);
 const story=game.options.creation?.story,theme=useMemo(()=>themeForStory(story),[story]);
 const {preferences}=useControls();const board=useRef<BoardControls>(null),journalOpener=useRef<HTMLElement|null>(null),actionPending=useRef(false);
 const[briefing,setBriefing]=useState(false);
 const sideId=useId(),partyToggle=useRef<HTMLButtonElement>(null);
 function focusSide(tab:'party'|'foes'){
  setSideTab(tab);
  document.getElementById(`${sideId}-${tab}`)?.focus();
 }
 const[paused,setPaused]=useState(false),[confirmEnd,setConfirmEnd]=useState(false),[moving,setMoving]=useState(false),[tool,setTool]=useState<Tool>('move'),[pickedId,setSelectedId]=useState(''),[detailId,setDetailId]=useState<string|null>(null);
 const[ownRoll,setOwnRoll]=useState<{request:AttackRollRequest;label:string}|null>(null),[journal,setJournal]=useState<JournalTab|null>(null),[sideTab,setSideTab]=useState<'party'|'foes'>('party'),[soundOpen,setSoundOpen]=useState(false),[sideOpen,setSideOpen]=useState(false),[seen,setSeen]=useState(game.eventSequence),[rollShown,setRollShown]=useState(false);
 const detail=game.actors.find(a=>a.id===detailId);
 const actor=table.actors.find(a=>a.id===game.activeActorId),mine=game.actors.find(a=>a.playerId===me);
 // Until the player picks someone, their own hero is the one selected.
 const selectedId=pickedId||mine?.id||'';
 const note=sealedNoteFor(game,me),noteKey=`${game.options.seed}:${me}`;
 const[noteShown,setNoteShown]=useState(false),[noteOpened,setNoteOpened]=useState(()=>sealedOpened(noteKey)),noteAsked=useRef(false);
 // The quest begins: once chapter I's opening closes, the Game Master hands this player their sealed note.
 useEffect(()=>{if(note&&game.scene===0&&game.status==='playing'&&!sceneOpen&&!noteOpened&&!noteAsked.current){noteAsked.current=true;setNoteShown(true)}},[note,game.scene,game.status,sceneOpen,noteOpened]);
 function closeNote(opened:boolean){setNoteShown(false);if(opened){markSealedOpened(noteKey);setNoteOpened(true)}}
 const[roadOpen,setRoadOpen]=useState(false),roadOpener=useRef<HTMLElement|null>(null);
 const route=useMemo(()=>game.status==='playing'?routeView(game):null,[game]);
 const openRoad=()=>{roadOpener.current=document.activeElement as HTMLElement;setRoadOpen(true)};
 const [stoneOpen,setStoneOpen]=useState(false);
 const [decisionAt,setDecisionAt]=useState('');
 const offerNow=mine&&dilemma(game,mine);
 const deciding=!!offerNow&&decisionAt===guidancePosition(game);
 const items=mine?discoveries(game,mine):undefined;
 const tableDialogOpen=briefing||!!detail||confirmEnd||noteShown||roadOpen||(stoneOpen&&!!items)||paused||deciding;
 useEffect(()=>{onTableDialogChange(tableDialogOpen);return()=>onTableDialogChange(false)},[tableDialogOpen,onTableDialogChange]);
 const myTurn=!!actor&&!actor.bot&&actor.playerId===me&&game.status==='playing';
 const clear=encounterCleared(game),quest=getQuestAction(game,mine),target=game.actors.find(a=>a.id===selectedId);
 const passage=passagesFor(game).find(p=>canUsePassage(game,actor,p));
 // Lantern light is the tactics edition's limited revivals; Story difficulty has more than any fight needs and hides it.
 const goal=storyGoal(game);
 const chapter=`Chapter ${ROMAN[game.scene]??game.scene+1} of ${ROMAN[goal-1]??goal}`,rules=game.options.rules==='simple'?'Streamlined':'Classic';
 const light=game.tactics&&(game.lantern??0)<90?game.lantern??0:null;
 const returning=passage&&(passage.id===PREVIOUS_CHAPTER||currentRoom(game)?.parent===passage.id);
 const turnKey=`${game.activeActorId}|${game.round}|${boardKey(game)}`,[toolTurn,setToolTurn]=useState(turnKey);
 if(toolTurn!==turnKey){setToolTurn(turnKey);setTool('move');setStoneOpen(false);}
 // eslint-disable-next-line react-hooks/set-state-in-effect -- an outside request (Ask’s Dialogue Log) opens the drawer once
 useEffect(()=>{if(journalRequest)setJournal(journalRequest.tab)},[journalRequest]);
 const watching=!!playback?.playing;
 const locked=busy||moving||!!ownRoll||watching||rollsPending;
 const oddsButton=useRef<HTMLButtonElement>(null);
 function previewRoute(step:Cell,position=guidancePosition(game),targetId=''){
  setTool('move');setSelectedId(targetId);setBriefing(false);setStoneOpen(false);
  requestAnimationFrame(()=>board.current?.previewMove(step,position));
 }
 // Recheck the displayed turn when a player follows a tip. Previewing never dispatches an action.
 function previewTurn(position:string){
  if(position!==guidancePosition(game)||!myTurn||locked||actionPending.current)return;
  const tip=suggestTurn(game,me),action=tip?.action;
  if(!action)return;
  if(action.type==='move'){
   previewRoute(action,position,tip?.opening?.foeId);
  }else if('targetId' in action&&action.targetId&&game.actors.some(a=>a.id===action.targetId&&a.enemy)){
   setTool(action.type==='technique'?'technique':'move');setSelectedId(action.targetId);setBriefing(false);
   requestAnimationFrame(()=>oddsButton.current?.focus({preventScroll:true}));
  }
 }
 useImperativeHandle(previewRef,()=>previewTurn);
 function act(a:GameAction){
  if(locked||!myTurn||actionPending.current||board.current?.isInteracting()||board.current?.isMoving())return;
  actionPending.current=true;
  try{const result=onAction(a);if(a.type==='attack'||a.type==='ability')setTool('move');return Promise.resolve(result).then(value=>{actionPending.current=false;return value},()=>{actionPending.current=false})}catch(error){actionPending.current=false;throw error}
 }
 function step(dx:number,dy:number){
  if(!actor||!myTurn||busy||moving||actionPending.current||board.current?.isMoving())return;
  const x=actor.x+dx,y=actor.y+dy;
  if(getReachable(game,actor).some(tile=>tile.x===x&&tile.y===y)){setTool('move');act({type:'move',x,y})}
 }
 // The next step waits for the dice on screen and for the acting figure to finish walking.
 useEffect(()=>{
  if(!playback?.playing||ownRoll||rollsPending||moving)return;
  const timer=setTimeout(playback.advance,TURN_STEP_MS[playback.speed==='watch'?'watch':'fast']);
  return()=>clearTimeout(timer);
 },[playback?.playing,playback?.step,playback?.advance,playback?.speed,ownRoll,rollsPending,moving]);
 const spotlight=watching?allActors(table).find(a=>a.id===table.activeActorId&&!(a.playerId===me&&!a.bot)):undefined;
 const movesLeft=actor?.movement??0,tileUnit=movesLeft===1?'tile':'tiles';
 // The tactics edition's once-per-chapter technique: free, and aimed at a foe, an ally or nobody.
 const technique=game.tactics&&mine?TECHNIQUE[mine.heroClass]:null,techniqueReady=!!technique&&myTurn&&!locked&&!!actor&&canUseTechnique(game,actor);
 const nearby=mine&&techniqueReady?areaTechniqueFoes(game,mine):null;
 const techniqueTip=technique?`${technique.name}: ${technique.text} Once per chapter; it does not use your action.${mine?.techniqueUsed?' Used for this chapter.':!myTurn?' Wait for your turn.':nearby?.length===0?' Move closer to a foe first.':nearby?' Affects '+nearby.map(a=>a.name).join(', ')+'.':actor&&!canUseTechnique(game,actor)?' Only during a fight.':''}`:'';
 function startTechnique(){if(!technique||!techniqueReady||nearby?.length===0)return;if(technique.target==='none'){setTool('move');act({type:'technique'})}else setTool(tool==='technique'?'move':'technique')}
 // Gifts between chapters (tactics edition): offered on the hero's first turn of a chapter; free to take.
 const offer=myTurn&&!watching?mine?.boonOffer:undefined,[giftLater,setGiftLater]=useState<number|null>(null);
 const showGift=!!offer?.length&&giftLater!==game.scene&&!sceneOpen;   // after the chapter's opening scene, not beneath it
 const shortcut=(action:ControlAction)=>bindingLabel(preferences.bindings[action][0]||preferences.bindings[action][1]);
 function actionTip(action:'move'|'attack'|'ability'|'guard'|'potion'|'end'){
  const descriptions={move:'Choose a reachable tile, or use your movement keys.',attack:'Choose an enemy within range, then attack from its card.',ability:mine?powerHint(mine):'Use your class power.',guard:`Uses your action. ${guardText(game)}`,potion:`Uses your action. Recover ${mine?.boons?.includes('tonic')?'11–17':'8–14'} HP, up to full health.`,end:'Finish your turn and let the next character act.'};
  const reason=!myTurn?'Wait for your turn.':busy?'Saving your action.':moving?'Movement is in progress.':action!=='move'&&action!=='end'&&actor?.actionUsed?'You have used your action.':action==='potion'&&!actor?.potions?'No potions remaining.':action==='potion'&&actor&&actor.hp>=actor.maxHp?'Your health is full.':action==='ability'&&!actor?.abilityUses?'No power uses remaining.':'';
  return `${descriptions[action]}${reason?' '+reason:''}`;
 }
 function openJournal(tab:JournalTab='log'){if(journal===tab){closeJournal();return}if(!journal)journalOpener.current=document.activeElement as HTMLElement;setSeen(game.eventSequence);setJournal(tab)}
 function closeJournal(){setJournal(null);setSeen(game.eventSequence);requestAnimationFrame(()=>{if(journalOpener.current?.isConnected)journalOpener.current.focus()})}
 function endTurn(){if(!myTurn||locked||board.current?.isMoving())return;if(preferences.confirmEnd&&!actor?.actionUsed&&!clear)setConfirmEnd(true);else act({type:'end'})}
 /** Attacks and attacking powers roll straight away; healing and support powers act without a roll. */
 function targetWith(action:Extract<GameAction,{targetId:string}>){
  if(!actor||!myTurn||locked||actionPending.current||board.current?.isInteracting()||board.current?.isMoving())return;
  const request=prepareAttackRoll(game,actor,action);
  if(!request){act(action);return}
  const submitted=act(action);
  if(!submitted)return;
  setRollShown(false);setOwnRoll({request,label:`${request.title} · ${actor.name} → ${request.targetName}`});
  // A rejected or superseded command produces no die event. Leave the server error
  // visible and release only the pending card for this specific request.
  void submitted.then(accepted=>{
   if(!accepted)setOwnRoll(current=>current?.request===request?null:current);
  });
 }
 const onKey=useEffectEvent((e:KeyboardEvent)=>{
  if(board.current?.isInteracting()||e.defaultPrevented||e.isComposing||document.querySelector('dialog[open]'))return;const el=e.target as HTMLElement;if(el?.closest('input,textarea,select,[contenteditable=true]'))return;
  if(e.key==='Escape'&&(journal||soundOpen||sideOpen)){
   e.preventDefault();if(soundOpen)setSoundOpen(false);else if(journal)closeJournal();else{setSideOpen(false);partyToggle.current?.focus()}return;
  }
  if(el?.closest('[role=tablist]'))return;if((e.key==='Enter'||e.key===' ')&&el?.closest('button,a,[role=button]'))return;
  const action=actionForKey(preferences.bindings,eventBinding(e));if(!action)return;if(e.repeat&&!['moveUp','moveDown','moveLeft','moveRight','panUp','panDown','panLeft','panRight','zoomIn','zoomOut'].includes(action))return;
  const boardActions:Partial<Record<ControlAction,()=>void>>={fit:()=>board.current?.fit(),focus:()=>board.current?.focusActor(),zoomIn:()=>board.current?.zoomIn(),zoomOut:()=>board.current?.zoomOut(),grid:()=>board.current?.toggleGrid(),panUp:()=>board.current?.pan(0,50),panDown:()=>board.current?.pan(0,-50),panLeft:()=>board.current?.pan(50,0),panRight:()=>board.current?.pan(-50,0),
   party:()=>{
    if(document.querySelector<HTMLElement>('.ph-party-toggle')?.offsetWidth)setSideOpen(true);
    requestAnimationFrame(()=>document.querySelector<HTMLElement>('.ph-side [role=tab][aria-selected=true]')?.focus());
   },story:()=>openJournal('log'),settings:onSettings,menu:()=>setPaused(true)};
  if(boardActions[action]){e.preventDefault();boardActions[action]!();return}if(!myTurn||locked)return;
  const direction:Partial<Record<ControlAction,[number,number]>>={moveUp:[0,-1],moveDown:[0,1],moveLeft:[-1,0],moveRight:[1,0]};if(direction[action]){e.preventDefault();step(...direction[action]!);return;}
  if(action==='move'){e.preventDefault();setTool('move')}else if(action==='attack'&&!actor?.actionUsed){e.preventDefault();setTool('attack')}else if(action==='ability'&&!actor?.actionUsed&&actor?.abilityUses){e.preventDefault();setTool('ability')}else if(action==='end'){e.preventDefault();endTurn()}else if(action==='technique'){e.preventDefault();startTechnique()}else if(action==='guard'&&!actor?.actionUsed){e.preventDefault();act({type:'guard'})}else if(action==='potion'&&!actor?.actionUsed&&actor?.potions&&actor.hp<actor.maxHp){e.preventDefault();act({type:'potion'})}else if(action==='interact'){if(quest?.available){e.preventDefault();act({type:quest.type})}else if(passage){e.preventDefault();act({type:'passage',passageId:passage.id})}}
 });
 useEffect(()=>{const handler=(e:KeyboardEvent)=>onKey(e);window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler)},[]);
 /** Choosing a character selects it; with Attack or Power chosen, a valid target is used at once. */
 function clickActor(a:Actor){
  setSideOpen(false);setSelectedId(a.id);if(a.enemy)setSideTab('foes');
  if(myTurn&&tool==='technique'&&actor&&!locked&&techniqueTargets(game,actor).some(t=>t.id===a.id)){setTool('move');act({type:'technique',targetId:a.id});return}
  if(myTurn&&(tool==='attack'||tool==='ability')&&actor&&getValidTargets(game,actor,tool==='ability').some(t=>t.id===a.id)){targetWith({type:tool,targetId:a.id});return}
  if(!a.enemy)setDetailId(a.id);
 }
 const party=game.actors.filter(a=>!a.enemy),foes=game.actors.filter(a=>a.enemy&&!a.defeated&&a.hp>0);const turns=useMemo(()=>upcomingTurns(table),[table]);
 const entries=useMemo(()=>{const list:JournalEntry[]=[...game.events.slice(-45).map(event=>({key:`event-${event.id}`,at:event.id,event})),...(game.story?.narrations.slice(-10)??[]).map(narration=>({key:`narration-${narration.eventId}`,at:narration.eventId,narration}))];return list.sort((a,b)=>b.at-a.at||Number(!!b.narration)-Number(!!a.narration))},[game.events,game.story?.narrations]);
 const narrator=game.options.creation?.narrator,narratorName=gameMasterName(narrator)??'Storyteller';
 const opening=useMemo(()=>myTurn&&game.actors.some(a=>a.openedBy)?suggestTurn(game,me)?.opening:undefined,[game,me,myTurn]);
 const prompt=!locked&&tool==='move'&&opening?.foeId!==selectedId?opening:undefined;
 const question=!locked&&tool==='move'&&offerNow?offerNow.question:undefined;
 const incident=!locked&&myTurn&&mine&&tool==='move'&&!question?trialOptions(game,mine).find(p=>p.prompt):undefined;
 const cover=mine&&coverFrom(game,mine);
 const caption=currentNarration(game),host=!room||room.hostId===session?.playerId;
 const presence=(a:Actor)=>{
  const player=room?.players.find(p=>p.id===a.playerId);
  return player?seatPresence(player,connection==='reconnecting'?undefined:room?.checkedAt):a.bot&&!a.enemy?'Bot':undefined;
 };
 const turnRole=(a:Actor)=>a.enemy?'Enemy':a.bot?'Bot':[a.id===mine?.id?'You':'Player',presence(a)].filter(Boolean).join(' · ');
 const turnWhen=(index:number)=>index===0?'acting now':index===1?'up next':`in ${index} turns`;
 const currentStatus=actor?presence(actor):undefined;
 const waiting=actor&&!myTurn&&(currentStatus==='Away'||currentStatus==='Offline');
 const canSkip=!!room&&host&&waiting&&currentStatus==='Offline';
 const awayHint=waiting&&actor?actor.name+' is '+currentStatus.toLowerCase()+'. '+(canSkip?'You can skip this turn.':host?'You can skip after 45 seconds without a check-in.':'The host can skip after 45 seconds without a check-in.'):null;
 const hint=busy?'Saving your action…':moving?'Moving…':awayHint??turnGuidance(game,actor,myTurn,tool);
 const fresh=journal===null&&(entries.find(e=>e.narration||e.event?.kind==='story')?.at??0)>seen;
 const ownResult=ownRoll?findAttackRollResult(game,ownRoll.request):undefined;
 if(ownRoll&&!ownResult&&!busy&&game.eventSequence>ownRoll.request.eventSequence)setOwnRoll(null);
 // The selected foe's card: what an attack needs, and the action that uses it.
 const foe=target?.enemy&&!target.defeated?target:undefined,stats=mine?CLASS[mine.heroClass]:undefined;
 const inReach=!!(foe&&actor&&myTurn&&getValidTargets(game,actor).some(t=>t.id===foe.id));
 const powerReach=!!(foe&&actor&&myTurn&&!SUPPORT_ABILITY[actor.heroClass]&&actor.abilityUses>0&&getValidTargets(game,actor,true).some(t=>t.id===foe.id));
 const check=foe&&mine?attackForecast(game,mine,foe):null;
 const specialTarget=tool==='technique'&&actor&&foe&&techniqueReady&&techniqueTargets(game,actor).some(t=>t.id===foe.id);
 const approach=useMemo(()=>{
  if(!myTurn||!pickedId||inReach)return;
  const enemy=game.actors.find(a=>a.id===pickedId&&a.enemy);
  const active=game.actors.find(a=>a.id===game.activeActorId);
  return enemy&&active?approachTarget(game,active,enemy):undefined;
 },[game,pickedId,myTurn,inReach]);
 const range=foe&&mine&&stats?(tiles(mine,foe)>stats.range?'out of range':hasLineOfSight(game,mine,foe)?'in range':'sight blocked'):'';
 const lightPhase=worldLight(game);
 return <CreaturePalette.Provider value={theme}><main data-light={lightPhase} className={`play-screen ph realm${ownRoll||rollsPending?' rolling':''}${foe?' foe-open':''}`}>
  <div className="ph-board">
   <Board turnSpeed={preferences.turnSpeed} controlsRef={board} focusId={watching?table.activeActorId:mine?.id} game={game} actor={myTurn?actor:undefined} tool={tool} onTile={(x,y)=>{if(myTurn&&tool==='move')act({type:'move',x,y})}} onActor={clickActor} onPassage={id=>act({type:'passage',passageId:id})} selectedId={selectedId} myTurn={myTurn&&!locked} onMotionChange={setMoving} autoFrame holdFeedback={(!!ownRoll&&!rollShown)||rollsPending}/>
  </div>

   <TurnBanner game={game} spotlight={spotlight} skip={playback?.skip} hidden={!!ownRoll||rollsPending||!!sceneOpen||tableDialogOpen||!!journal||paused}/>
  <header className="ph-top ph-ui">
   <div className="ph-title">
    <span className="realm-eyebrow">{chapter} · Round {game.round}<span className="ph-hour"> · {lightPhase}</span><span className="ph-rules"> · {rules}</span></span>
    <h1><button type="button" aria-haspopup="dialog" aria-label={`Chapter details · ${boardName(game)}`} data-tooltip="Chapter details and objectives" onClick={()=>setBriefing(true)}><span>{boardName(game)}</span><ChevronDown aria-hidden="true" size={15}/></button></h1>
   </div>
   <p className="ph-objective"><Icon name="flag" size={15}/><span><strong>Objective · </strong>{game.objective}</span>{route?<button type="button" className="ph-shards" aria-haspopup="dialog" aria-label={`The road: ${game.relics} of ${goal} lantern shards`} data-tooltip={`${game.relics} of ${goal} lantern shards · see the road`} onClick={openRoad}>{Array.from({length:goal},(_,i)=><i key={i} className={i<game.relics?'on':''}/>)}</button>:<span className="ph-shards" aria-label={`${game.relics} of ${goal} lantern shards`}>{Array.from({length:goal},(_,i)=><i key={i} className={i<game.relics?'on':''}/>)}</span>}{goalStatus(game)?<span className={`ph-goal ${game.goal?.kind??''}${game.goal?.done?' done':game.goal?.failed?' lost':''}`}>{goalStatus(game)}</span>:null}{light!==null?<span className={`ph-light${light===0?' out':''}`} role="img" aria-label={`Lantern light: ${light} ${light===1?'revival':'revivals'} left`} data-tooltip={light?`Lantern light: ${light} left. Each revives a fallen hero when a fight is won.`:'The lantern is out of light: a fallen hero gets back up with 1 health.'}><Icon name="lantern" size={15}/>{light}</span>:null}</p>
   <div className="ph-tools" role="group" aria-label="Road, journal, sound and menu">
    <button ref={partyToggle} type="button" className="ph-tool ph-party-toggle" aria-controls={sideId} aria-label="Party and foes" data-tooltip="Party and foes" aria-expanded={sideOpen} onClick={()=>{setSideOpen(!sideOpen);if(!sideOpen)requestAnimationFrame(()=>focusSide(sideTab))}}><Icon name="people" size={17}/></button>
    {route?<button type="button" className="ph-tool wide ph-road" aria-haspopup="dialog" data-tooltip="The road so far, on the map of the Lantern Marches" onClick={openRoad}><Icon name="road" size={16}/>The road</button>:null}
    <button type="button" className="ph-tool wide" aria-expanded={!!journal} onClick={()=>openJournal('log')}><Icon name="book" size={16}/>Journal{fresh?<span className="ph-dot" aria-label="New entries"/>:null}</button>
    <div className="ph-sound"><button type="button" className="ph-tool" aria-label="Music and voice" data-tooltip="Music and voice" aria-expanded={soundOpen} onClick={()=>setSoundOpen(!soundOpen)}><Icon name={music||voice?'sound':'mute'} size={17}/></button>
     {soundOpen?<div className="ph-popover" role="group" aria-label="Sound"><label><input type="checkbox" checked={music} onChange={onMusic}/>Music</label>{voiceControls}</div>:null}</div>
    <button type="button" className="ph-tool wide" aria-haspopup="dialog" data-tooltip="Pause · how to play, settings and saves (Esc)" onClick={()=>setPaused(true)}><Menu aria-hidden="true" size={17}/>Menu</button>
   </div>
  </header>

  {turns.length>1?<ol className="ph-turns ph-ui" aria-label={`Turn order · round ${game.round}`}>{turns.map((slot,index)=><li key={slot.actor.id} className={slot.nextRound?'round-break':undefined}>{slot.nextRound?<span className="ph-round" title={`Round ${game.round+1}`}>R{game.round+1}</span>:null}
   <button type="button" className={`ph-turn ${slot.current?'now':''} ${slot.actor.enemy?'foe':'ally'}`} aria-current={slot.current?'true':undefined} aria-label={`${slot.actor.name}, ${turnRole(slot.actor)}, ${turnWhen(index)}`} data-tooltip={`${slot.actor.name} · ${turnRole(slot.actor)} · ${turnWhen(index)}`} onClick={()=>{setSideOpen(false);setSelectedId(slot.actor.id);if(slot.actor.enemy)setSideTab('foes')}}><ActorPortrait actor={slot.actor} biome={game.options.biome}/><PresenceMark status={presence(slot.actor)}/></button>
   {index===0?<span className="ph-turn-label">{waiting?currentStatus:'Now'}</span>:index===1?<span className="ph-turn-label">Next</span>:null}
   {slot.current&&canSkip?<button type="button" className="ph-skip" disabled={busy} onClick={onSkip}>Offline · Skip</button>:null}</li>)}</ol>:null}

  <section id={sideId} className={`ph-side ph-glass ph-ui${sideOpen?' open':''}`} aria-label="Party and foes">
   <div role="tablist" aria-label="Characters" className="ph-tabs small" onKeyDown={event=>{
    if(['ArrowRight','ArrowLeft','Home','End'].includes(event.key)){
     event.preventDefault();
     focusSide(event.key==='Home'?'party':event.key==='End'?'foes':sideTab==='party'?'foes':'party');
    }
   }}>
    {(['party','foes'] as const).map(tab=><button type="button" key={tab} id={`${sideId}-${tab}`} role="tab" aria-controls={`${sideId}-roster`} aria-selected={sideTab===tab} tabIndex={sideTab===tab?0:-1} onClick={()=>setSideTab(tab)}>{tab==='party'?'Party':`Foes · ${foes.length}`}</button>)}
   </div>
   <div role="tabpanel" id={`${sideId}-roster`} aria-labelledby={`${sideId}-${sideTab}`}><ul>{(sideTab==='party'?party:foes).map(a=>{
    const effects=actorEffects(game,a);
    return <li key={a.id}><button type="button" data-actor-hint="" data-tooltip={actorHint(game,a,effects)} className={`ph-member ${a.id===game.activeActorId?'active':''} ${a.id===selectedId?'selected':''} ${a.hp<=0?'fallen':''}`} onClick={()=>{setSelectedId(a.id);setSideOpen(false);if(!a.enemy)setDetailId(a.id)}}>
    <span className="ph-face"><ActorPortrait actor={a} biome={game.options.biome}/><PresenceMark status={presence(a)}/></span>
    <span className="ph-member-info"><span className="ph-member-name"><span>{a.name}{a.id===mine?.id?<i> · you</i>:null}</span><b>{a.hp}/{a.maxHp}</b></span>{!a.enemy&&presence(a)?<small className="party-presence" data-state={presence(a)}>{presence(a)}</small>:null}<span className={`ph-bar ${a.enemy?'foe':''} health-${healthLevel(a.hp,a.maxHp)}`}><span style={{width:`${Math.max(0,a.hp/a.maxHp)*100}%`}}/></span>{effects.length?<small className="ph-condition">{effects[0].label}{effects.length>1?` +${effects.length-1}`:''}</small>:null}{a.enemy&&intentWords(game,a)?<small className="ph-intent">{intentWords(game,a)}</small>:null}{!a.enemy&&actorBoardName(game,a)!==boardName(game)?<small>{actorBoardName(game,a)}</small>:null}</span>
   </button></li>})}{sideTab==='foes'&&!foes.length?<li className="ph-note">No foes stand.</li>:null}</ul></div>
  </section>

  <div className="ph-rail">
   <section className="ph-gm ph-glass ph-ui" aria-label={narratorName}>
    <GameMasterPortrait profile={narrator}/>
    <div><p>“{incident?.prompt??prompt?.prompt??question??caption}”</p><span className="ph-row">
     {prompt?<button type="button" className="ph-link ph-follow" aria-label={`${prompt.prompt} Preview follow-up`} onClick={()=>previewTurn(guidancePosition(game))}><span>{question||incident?'Follow-up':'Preview follow-up'}</span></button>
      :!question&&onListen?<button type="button" className="ph-link" onClick={()=>onListen(incident?.prompt??caption)}><Icon name="sound" size={13}/>Listen</button>:null}
     {question&&<button type="button" className="ph-link ph-decide" aria-haspopup="dialog" aria-label={`Party choice · ${question}`} onClick={()=>setDecisionAt(guidancePosition(game))}>Party choice</button>}
     <button type="button" className="ph-link ph-ask" aria-label={incident?`Respond to ${narratorName} · ${incident.label}`:`Ask ${narratorName}`} onClick={()=>onAI(incident?'idea':undefined)}><Icon name="book" size={13}/><span>{incident?'Respond':prompt||question?'Ask':`Ask ${narratorName}`}</span></button>
    </span></div>
   </section>

   {foe?<section className="ph-target ph-glass ph-ui" aria-label={`Selected: ${foe.name}`}>
    <div className="ph-target-head"><span className="ph-face big"><ActorPortrait actor={foe} biome={game.options.biome}/></span><span><span className="realm-eyebrow">Selected</span><strong>{foe.name}</strong></span><button type="button" className="ph-close" aria-label="Clear selection" onClick={()=>setSelectedId(mine?.id??'')}><Icon name="close" size={14}/></button></div>
    <div className="ph-target-hp"><span>HP</span><span className="ph-bar foe"><span style={{width:`${Math.max(0,foe.hp/foe.maxHp)*100}%`}}/></span><b>{foe.hp}/{foe.maxHp}</b>
     {foe.temper&&<button type="button" className="foe-temper" aria-haspopup="dialog" data-reacted={!!foe.reacted}
      data-tooltip={foe.reacted?'Reaction spent':`At half health · ${TEMPER[foe.temper].text}`} onClick={()=>setDetailId(foe.id)}>
      {TEMPER[foe.temper].name}{foe.reacted?' ✓':''}
     </button>}
    </div>
    <dl>{foe.keeper&&foe.plan?<div className="ph-fact threat"><dt>Next</dt><dd className="ph-threat">{KEEPER_PROFILE[foe.keeper].moveName}<span className="ph-fact-more"> · marked on the ground</span></dd></div>:null}{intentWords(game,foe)?<div className="ph-fact threat"><dt>Next</dt><dd className="ph-threat">{intentWords(game,foe)}</dd></div>:null}{foe.role?<div className="ph-fact role"><dt>Kind</dt><dd data-tooltip={FOE_ROLE[foe.role].text}>{FOE_ROLE[foe.role].name}<span className="ph-fact-more"> · {FOE_ROLE[foe.role].text}</span></dd></div>:null}<div className="ph-fact armour"><dt>Armour</dt><dd>AC {armorOf(foe)}{foe.exposed?' · exposed':''}</dd></div>{mine?<div className={`ph-fact ${range==='in range'?'near':'far'}`}><dt>Distance</dt><dd>{tiles(mine,foe)} {tiles(mine,foe)===1?'tile':'tiles'} · {range}</dd></div>:null}{check?<div className="ph-fact hit"><dt>To hit</dt><dd><button ref={oddsButton} className="ph-odds" type="button" aria-haspopup="dialog" aria-label={`Attack odds against ${foe.name}, ${check.hit}% before surprises`} onClick={()=>setDetailId(foe.id)} data-tooltip="Compare attacks and class powers">{check.minimum}+ · {check.hit}% <span aria-hidden="true">↗</span></button></dd></div>:null}{check?<div className="ph-fact damage"><dt>Damage</dt><dd>1d{check.die} + {check.plus}</dd></div>:null}</dl>
    {specialTarget&&technique?<div className="ph-target-actions">
     <button type="button" className="ph-secondary" disabled={locked} onClick={()=>clickActor(foe)} aria-label={`${technique.name} on ${foe.name}`}>{technique.name} · Free</button>
    </div>:inReach||powerReach||approach?<div className="ph-target-actions">
     {approach?<button type="button" className="ph-secondary ph-approach" disabled={locked}
      aria-label={`Preview route to ${foe.name}, ${approach.steps} ${approach.steps===1?'tile':'tiles'}`}
      data-tooltip={approach.reaches?'Preview a move into attack range':'Preview the first move toward this enemy'}
      onClick={()=>previewRoute(approach.step,guidancePosition(game),foe.id)}>
      <Icon name="move" size={15}/><span>Route</span><span>· {approach.steps} {approach.steps===1?'tile':'tiles'}</span>
     </button>:null}
     {inReach?<button type="button" className="ph-secondary" disabled={locked||!!actor?.actionUsed} aria-label={`Attack ${foe.name}`} data-tooltip="Attack" onClick={()=>targetWith({type:'attack',targetId:foe.id})}><Icon name="sword" size={15}/><span>Attack</span></button>:null}
     {powerReach?<button type="button" className="ph-secondary" disabled={locked||!!actor?.actionUsed} aria-label={`${CLASS_INFO[actor!.heroClass].ability} on ${foe.name}`} data-tooltip={CLASS_INFO[actor!.heroClass].ability} onClick={()=>targetWith({type:'ability',targetId:foe.id})}><Icon name="spark" size={15}/><span>{CLASS_INFO[actor!.heroClass].ability}</span></button>:null}
    </div>:null}
   </section>:null}
  </div>

  {!ownRoll&&!rollsPending?<p id="turn-guidance" className="ph-hint ph-glass" role="status" aria-live="polite">{myTurn&&!locked&&check?.assist&&!actor?.actionUsed&&(tool==='move'||tool==='attack')?
   `Follow-up with ${check.assist} · ${check.mode==='advantage'?'Advantage':'Guard cancels advantage'} · +${FOLLOW_UP} damage included. ${inReach?'Attack before their next turn.':'Move into reach first.'}`:hint}</p>:null}
  {ownRoll||sharedRoll?<div className="roll-dock ph-ui">{ownRoll?<OwnRoll key={ownRoll.request.eventSequence} label={ownRoll.label} result={ownResult} sure={ownRoll.request.sure} mode={ownRoll.request.mode} onShown={()=>setRollShown(true)} onDone={()=>setOwnRoll(null)}/>:sharedRoll}</div>:null}

  <footer className="ph-dock ph-ui">
   {mine?<div className="ph-hero"><button type="button" className="ph-hero-face" aria-label={`Inspect ${mine.name}`} data-actor-hint="" data-tooltip={actorHint(game,mine)} onClick={()=>setDetailId(mine.id)}><ActorPortrait actor={mine} biome={game.options.biome}/></button>
    <div className="ph-hero-info"><strong>{mine.name}</strong><span className="ph-hero-hp"><span>HP</span><span className={`ph-bar health-${healthLevel(mine.hp,mine.maxHp)}`}><span style={{width:`${Math.max(0,mine.hp/mine.maxHp)*100}%`}}/></span><b>{mine.hp}/{mine.maxHp}</b></span>
    <span className="ph-hero-stats">AC {mine.ac+(cover?COVER:0)}{cover?` (+${COVER})`:''}{myTurn?<> · <b>{movesLeft}</b> {tileUnit} · <b>{actor?.actionUsed?0:1}</b> {actor?.actionUsed?'actions':'action'}</>:<> · {actor?`${actor.name}’s turn`:'Waiting'}</>}</span></div></div>:null}
   <div className="ph-actions" role="group" aria-label="Actions">
    {passage?<button type="button" className={`ph-action passage${passage.id===PREVIOUS_CHAPTER?' quest':''}`} disabled={!myTurn||locked} aria-label={passage.label} data-tooltip={passage.label} onClick={()=>act({type:'passage',passageId:passage.id})}><Icon name={returning?'back':'passage'}/><span>{passage.id===PREVIOUS_CHAPTER?'Previous chapter':returning?'Return':'Enter'}</span></button>:null}
    <button type="button" className={`ph-action ${tool==='move'?'chosen':''}`} disabled={!myTurn||locked} onClick={()=>setTool('move')} aria-pressed={tool==='move'} data-tooltip={actionTip('move')}><kbd>{shortcut('move')}</kbd>{myTurn?<small className="tiles">{movesLeft} {tileUnit}</small>:null}<Icon name="move"/><span>Move</span></button>
    {items?<DiscoveryButton items={items} myTurn={myTurn} onClick={()=>setStoneOpen(true)}/>:null}
    <button type="button" className={`ph-action ${tool==='attack'?'chosen':''}`} disabled={!myTurn||locked||actor?.actionUsed} onClick={()=>setTool('attack')} aria-pressed={tool==='attack'} data-tooltip={actionTip('attack')}><kbd>{shortcut('attack')}</kbd><Icon name="sword"/><span>Attack</span></button>
    <button type="button" className={`ph-action ${tool==='ability'?'chosen':''}`} disabled={!myTurn||locked||actor?.actionUsed||!actor?.abilityUses} onClick={()=>setTool('ability')} aria-pressed={tool==='ability'} data-tooltip={actionTip('ability')}><kbd>{shortcut('ability')}</kbd><small>×{mine?.abilityUses??0}</small><Icon name="spark"/><span>{mine?CLASS_INFO[mine.heroClass].ability:'Power'}</span></button>
    {technique?<button type="button" className={`ph-action technique ${tool==='technique'?'chosen':''}`} disabled={!techniqueReady||nearby?.length===0} onClick={startTechnique} aria-pressed={technique.target==='none'?undefined:tool==='technique'} data-tooltip={techniqueTip}><kbd>{shortcut('technique')}</kbd><small>{mine?.techniqueUsed?'used':nearby?nearby.length+' '+(nearby.length===1?'foe':'foes'):'free'}</small><Icon name="technique"/><span>{technique.name}</span></button>:null}
    <button type="button" className="ph-action" disabled={!myTurn||locked||actor?.actionUsed} data-tooltip={actionTip('guard')} onClick={()=>act({type:'guard'})}><kbd>{shortcut('guard')}</kbd><Icon name="shield"/><span>Guard</span></button>
    <button type="button" className="ph-action" disabled={!myTurn||locked||actor?.actionUsed||!actor?.potions||actor.hp>=actor.maxHp} data-tooltip={actionTip('potion')} onClick={()=>act({type:'potion'})}><kbd>{shortcut('potion')}</kbd><small>×{mine?.potions??0}</small><Icon name="potion"/><span>Potion</span></button>
    {offer?.length&&!showGift?<button type="button" className="ph-action quest gift" onClick={()=>setGiftLater(null)} data-tooltip="Choose your gift for this chapter"><Icon name="lantern"/><span>Choose gift</span></button>:null}
    {quest?<button type="button" className="ph-action quest" disabled={!myTurn||locked||!quest.available} aria-describedby="turn-guidance" onClick={()=>act({type:quest.type})}><Icon name={quest.label==='Seal rift'||quest.label==='Free captive'?'spark':game.chest.opened?'flag':'chest'}/><span>{quest.label}</span></button>:null}
   </div>
   <button type="button" className="ph-end" disabled={!myTurn||locked} onClick={endTurn} data-tooltip={actionTip('end')}><span>{busy?'Saving…':'End turn'}</span><kbd>{shortcut('end')}</kbd></button>
  </footer>

  {roadOpen&&route?<ChapterMap look game={game} view={{...route,fresh:[]}} onClose={()=>{setRoadOpen(false);requestAnimationFrame(()=>roadOpener.current?.focus())}}/>:null}
  {journal?<JournalDrawer game={game} entries={entries} thread={thread} narratorName={narratorName} host={host} tab={journal} onTab={setJournal} onClose={closeJournal} onAsk={()=>onAI()} onNarrate={onNarrate} onSteer={onSteer} busy={busy}/>:null}
  <div className={`game-connection ${connection==='reconnecting'?'connection-warning':''}`} aria-live="polite">{connection==='reconnecting'?'Reconnecting… Your game is saved.':null}</div>

  {deciding&&mine&&offerNow&&<PartyDecision offer={offerNow} hero={mine} round={chapterRound(game)} narrator={narratorName}
   onClose={()=>setDecisionAt('')} onChoose={choice=>{setDecisionAt('');act({type:'decide',choice})}}/>}
  {stoneOpen&&mine&&items?<DiscoveryDialog game={game} hero={mine} items={items} canAct={myTurn&&!locked}
   onClose={()=>setStoneOpen(false)} onPreview={previewRoute} onAction={action=>{setStoneOpen(false);act(action)}}/>:null}
  {briefing?<Modal title={boardName(game)} onClose={()=>setBriefing(false)}>
   <div className="ph-briefing ph-ui">
    <p className="realm-eyebrow">{chapter} · Round {game.round} · {rules}</p>
    <p className="ph-quote">“{caption}”</p>
    <p><strong>Objective</strong> · {game.objective}</p>
    {goalStatus(game)?<p>{goalStatus(game)}</p>:null}
    <p>{game.relics} of {goal} lantern shards{light!==null?` · ${light} ${light===1?'revival':'revivals'} left`:''}</p>
    {myTurn&&!locked?<TurnAdvice game={game} playerId={me} onPreview={previewTurn}/>:null}
    <button type="button" className="ph-link" onClick={()=>{setBriefing(false);onAI()}}>Ask {narratorName}</button>
   </div>
  </Modal>:null}
  {paused?<PauseMenu session={session} heroName={mine?.name} title={boardName(game)||game.options.creation?.story.title||'The adventure'} onResume={()=>setPaused(false)} onSettings={onSettings} onHelp={onHelp} onAdventures={onMenu} onTitle={onTitle??onMenu}/>:null}
  {showGift?<Modal title="A gift from the lantern" onClose={()=>setGiftLater(game.scene)}><div className="gift-choice"><p>The road behind you glows. Choose one gift to carry into {game.sceneName}. It is free and lasts the whole adventure.</p><div className="gift-options">{offer!.map(id=><button key={id} type="button" className="gift-option" onClick={()=>{setGiftLater(null);act({type:'boon',boon:id})}}><Icon name={BOON_ICON[id]} size={26}/><strong>{BOON[id].name}</strong><span>{BOON[id].text}</span></button>)}</div></div></Modal>:null}
  {confirmEnd?<Modal title="End this turn?" onClose={()=>setConfirmEnd(false)}><div className="confirm-turn"><p>You still have an action available.</p><div><button className="button paper" onClick={()=>setConfirmEnd(false)}>Keep playing</button><button className="button primary" onClick={()=>{setConfirmEnd(false);act({type:'end'})}}>End turn</button></div></div></Modal>:null}
  {noteShown&&note?<SealedNote game={game} heroName={note.hero.name} gmId={note.gm.id} gmName={note.gm.title} gmRealName={note.gm.realName} gmArt={note.gm.art} secret={note.secret} opened={noteOpened} onClose={closeNote}/>:null}
  {detail?.enemy&&mine?<AttackDetails game={game} hero={mine} target={detail} onClose={()=>setDetailId(null)}/>
   :detail?<HeroDetails game={game} hero={detail} mine={detail.id===mine?.id} onClose={()=>setDetailId(null)}>
     {note&&detail.id===mine?.id?<div className={`hs-sealed ${noteOpened?'open':''}`}>
      <span className="hs-sealed-seal" aria-hidden="true"><SealSigil gm={note.gm.id}/></span>
      <div><p className="hs-sealed-kicker">Sealed note · only you see this</p>
       {noteOpened?<p className="hs-sealed-text"><strong>{note.gm.title} knows.</strong> {note.secret}</p>
       :<button type="button" className="hs-sealed-open" onClick={()=>{setDetailId(null);setNoteShown(true)}}>Break the seal</button>}</div>
     </div>:null}
   </HeroDetails>:null}
 </main></CreaturePalette.Provider>;
}
