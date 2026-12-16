'use client';
import {PLAYER_PROMPT_LIMIT,promptLength} from '../../game/player-prompt.ts';
import {WorldImage} from './WorldInk';
import type {VoiceSample} from './useAudio';
import {isMasterVoice} from '../../game/master-voice';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import type {SavedAdventure} from '../../game/library';
import {DEFAULT_OPTIONS} from '../../game/types';
import type {Difficulty,GameOptions,HeroClass} from '../../game/types';
import {HEROES,HERO_ART_RATIO,SCENE_FOR_BIOME,TALES,tale,type TaleId,type HeroPreset,type Role} from '../../game/presets';
import {settingLine} from '../../game/lore';
import {questPlan} from '../../game/quest-plan';
import {narratorTone,parseHero,parseStory,WORLD_PROMPT_LIMIT,type HeroProfile,type StoryBlueprint} from '../../game/creation';
import {masterDescription,DEFAULT_GAME_MASTER_PERSONALITY,isGameMasterPersonality,GAME_MASTER_PERSONALITIES,normalizeGameMasterName} from '../../game/game-master';
import {useAIAvailability,useAIPreference} from './ai-preferences';
import {RealmButton,RealmTools,QuestSteps,QUEST_STEPS,Portrait,Diamond,CheckBadge} from './RealmKit';
import WorldCreation,{restoreWorldDraft,type WorldDraft} from './WorldCreation';
import {curatedSceneOf,useWorldScene} from './world-art-view';
import {CURATED_SCENES} from '../../game/world-art';
import {suggestName} from '../../game/character-names';
import {isTemperament,isGuise,nextRoll,pickGuise,INSPIRATIONS} from '../../game/creator-rolls';
import HeroGenerator from './HeroGenerator';
import QuickGuide from './QuickGuide';
import QuestDraftTools from './QuestDraftTools';
import GameMasterStep,{masterName,masterProfile,type MasterDraft} from './GameMasterStep';
import HeroIdeas from './HeroIdeas';
import {Icon} from './Art';
import {GameMasterPortrait,gameMasterLabel} from './GameMasterArt';
import RequestedStructures from './RequestedStructures';
import {usePaintedFigure} from './painted-portrait';
import SavedHeroes,{useHeroLibrary} from './SavedHeroes';
import OwnHeroBench,{ownHeroPreset,stagePlacement} from './OwnHeroBuilder';
import {OWN_HERO_DEFAULT,freshOwnHero,ownHero,editableHero,parseOwnHeroInput,type OwnHeroInput} from '../../game/own-hero';
import {ownPortrait,parsePaintings} from '../../game/own-paintings';
import {playSound} from './sound/engine';
import './quest-setup.css';

type Props={camp?:{code:string;count:number;options:GameOptions;heroId?:string;taken:Record<string,string>};sampleAudio:VoiceSample;library:SavedAdventure[];mode:'solo'|'online';onBack:()=>void;onStart:(name:string,heroClass:HeroClass,options:GameOptions,room:string,heroId?:string)=>unknown;busy:boolean;quick?:boolean;starter?:TaleId;onAISettings?:()=>void};
type Saved=MasterDraft&{heroRoll?:number;v:2;step:number;bench:Bench|null;ideas:HeroProfile[]|null;ideaNote:string;role:'All'|Role;advanced:boolean;useBuiltIn:boolean;worldDraft:WorldDraft;heroChosen:boolean;world:StoryBlueprint|null;brief:string;hero:string;ownHero:OwnHeroInput;storyHero?:OwnHeroInput;length:'short'|'standard'|'long';rules:'simple'|'classic';difficulty:Difficulty;seed:string;companions:number};
type Bench={kind:'own'|'story';draft:OwnHeroInput;suggested?:string;generatedStory?:string};
const ROLES:('All'|Role)[]=['All','Tank','Damage','Support','Control'];
const LENGTHS=[
 ['short','Short','1 chapter · Face the Keeper in your first encounter.'],
 ['standard','Standard','3 chapters · Choose gifts along the way to the Keeper.'],
 ['long','Long','5 chapters · Follow a longer road with four chances to choose gifts.']
] as const;
const RULES=[['simple','Streamlined','Guard to halve damage. A fallen hero waits for help.'],['classic','Classic','Adds advantage, disadvantage and death saves for fallen heroes.']] as const;
const DIFFICULTY_CHOICES=[['story','Story','Your party acts first. Fallen allies revive after a win.'],['adventurer','Adventurer','Heroes and foes take turns by initiative. Lantern light is limited.'],['heroic','Heroic','Tougher, more numerous foes and little light to spare.']] as const;
function companionCount(n:number){return n===0?'No companions':n===1?'1 companion':`${n} companions`;}
const Arrow=()=><svg width="9" height="14" viewBox="0 0 9 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M2 1l6 6-6 6"/></svg>;
const BackArrow=()=><svg width="9" height="14" viewBox="0 0 9 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M7 1L1 7l6 6"/></svg>;
// Each tab owns its complete set of fields, including optional results from earlier rolls.
const blankMaster=():MasterDraft=>({
 masterReady:false,masterPaintings:[],masterPrompt:'',guise:'wizard',gameMasterName:suggestName(),prefilledName:true,temperament:undefined,autoStyle:undefined,personality:DEFAULT_GAME_MASTER_PERSONALITY,
 masterPortrait:undefined,suggestedName:undefined,sample:undefined,chosenMood:undefined,masterRoll:undefined,masterVoice:undefined
});
const blankWorld=()=>({world:null,brief:'',worldDraft:{message:''}});
const blankHero=()=>({
 heroChosen:false,heroRoll:undefined,hero:'corin',ownHero:OWN_HERO_DEFAULT,storyHero:undefined,
 bench:null,ideas:null,ideaNote:'',role:'All' as const
});
const blankOptions=()=>({
 length:'standard' as const,rules:'simple' as const,difficulty:'adventurer' as const,seed:'quest-'+crypto.randomUUID().slice(0,8),
 companions:DEFAULT_OPTIONS.companions,advanced:false,useBuiltIn:false
});
const fresh=():Saved=>({v:2,step:0,...blankMaster(),...blankWorld(),...blankHero(),...blankOptions()});

function restoreDraft(raw: unknown, defaults: Saved): Saved {
 if(!raw||typeof raw!=='object')return defaults;
 const record=raw as Record<string,unknown>;
 if(record.v!==1&&record.v!==2)return defaults;
 const world=record.v===2?parseStory(record.world):parseStory(record.custom)??(record.step?TALES.find(tale=>tale.id===record.tale)?.story:undefined)??null;
 const validStep=typeof record.step==='number'&&Number.isInteger(record.step)&&record.step>=0&&record.step<=3;
 const ownHeroDraft=parseOwnHeroInput(record.ownHero);
 if(!ownHeroDraft.name&&!ownHeroDraft.paintDescription&&typeof record.heroPrompt==='string')
  ownHeroDraft.paintDescription=record.heroPrompt.slice(0,PLAYER_PROMPT_LIMIT);
 const useOwn=record.v===2&&record.hero==='own'&&!!ownHero(ownHeroDraft);
 const restoredIdea=parseOwnHeroInput(record.storyHero);
 const storyHero=record.v===2&&ownHero(restoredIdea)?restoredIdea:undefined;
 const masterPaintings=parsePaintings(record.masterPaintings);
 const masterReady=record.masterReady===true||(record.masterReady===undefined&&!!record.step);
 const heroChosen=record.heroChosen===true||(record.heroChosen===undefined&&record.step===3);
 const worldDraft=restoreWorldDraft(record.worldDraft,!!world);
 const validRoll=(value:unknown)=>typeof value==='number'&&Number.isInteger(value)&&INSPIRATIONS[value]?value:undefined;
 const step=record.v===2&&validStep&&(record.step!==3||world&&!worldDraft.proposal&&masterReady&&heroChosen)?record.step as number:0;
 const length=LENGTHS.find(([value])=>value===record.length)?.[0]??defaults.length;
 const rules=RULES.find(([value])=>value===record.rules)?.[0]??defaults.rules;
 const difficulty=DIFFICULTY_CHOICES.find(([value])=>value===record.difficulty)?.[0]??defaults.difficulty;
 const editing=step!==3&&record.bench&&typeof record.bench==='object'?record.bench as Partial<Bench>:null;
 const editDraft=parseOwnHeroInput(editing?.draft??ownHeroDraft);
 const bench:Bench|null=editing?.kind==='own'||editing?.kind==='story'?{kind:editing.kind,draft:editDraft,
  suggested:editing.suggested===editDraft.name?editing.suggested:undefined,
  generatedStory:editing.generatedStory===editDraft.who?editing.generatedStory:undefined}:null;
 const ideas=Array.isArray(record.ideas)&&record.ideas.length===3?record.ideas.map(idea=>parseHero(idea)):[];
 return {...defaults,step,world,length,rules,difficulty,worldDraft,heroChosen,masterReady,bench,
  role:ROLES.find(value=>value===record.role)??'All',advanced:record.advanced===true,useBuiltIn:record.useBuiltIn===true,
  ideaNote:typeof record.ideaNote==='string'?record.ideaNote.slice(0,PLAYER_PROMPT_LIMIT):'',
  ideas:ideas.length===3&&ideas.every((hero):hero is HeroProfile=>!!hero&&!hero.portrait)&&new Set(ideas.map(hero=>hero.name.toLowerCase())).size===3?ideas:null,
  temperament:isTemperament(record.temperament)?record.temperament:undefined,
  autoStyle:isGameMasterPersonality(record.autoStyle)?record.autoStyle:undefined,
  masterVoice:isMasterVoice(record.masterVoice)?record.masterVoice:undefined,
  masterPrompt:typeof record.masterPrompt==='string'?record.masterPrompt:'',
  masterPaintings,masterPortrait:masterPaintings.find(id=>id===record.masterPortrait),
  suggestedName:normalizeGameMasterName(record.suggestedName),chosenMood:record.chosenMood===true,
  guise:isGuise(record.guise)?record.guise:defaults.guise,
  sample:typeof record.sample==='string'?record.sample.slice(0,180):undefined,
  masterRoll:validRoll(record.masterRoll),heroRoll:validRoll(record.heroRoll),
  prefilledName:record.prefilledName===true,
  gameMasterName:normalizeGameMasterName(record.gameMasterName)??(masterReady||record.masterPrompt?'':defaults.gameMasterName),
  personality:isGameMasterPersonality(record.personality)?record.personality:defaults.personality,
  brief:typeof record.brief==='string'?record.brief.slice(0,WORLD_PROMPT_LIMIT):'',
  hero:useOwn?'own':record.hero==='story'&&storyHero?'story':HEROES.find(hero=>hero.id===record.hero)?.id??defaults.hero,
  ownHero:ownHeroDraft,storyHero,
  seed:typeof record.seed==='string'?record.seed.slice(0,48):defaults.seed,
  companions:typeof record.companions==='number'&&[0,1,2,3].includes(record.companions)?record.companions:defaults.companions};
}

/** Roll only from authored content. A reroll always changes both the story and hero. */
function rollQuest(recent:SavedAdventure[],previous?:Saved){
 const pick=<T,>(choices:readonly T[])=>choices[Math.floor(Math.random()*choices.length)];
 const personality=pick(Object.keys(GAME_MASTER_PERSONALITIES).filter(isGameMasterPersonality).filter(p=>p!==previous?.personality));
 const exclude=[previous?.world?.title,...recent.map(g=>g.taleTitle)].filter(Boolean).slice(0,TALES.length-1);
 return {world:pick(TALES.filter(t=>!exclude.includes(t.title))).story,
  hero:pick(HEROES.filter(h=>h.id!==previous?.hero&&!recent.some(g=>g.heroName===h.profile.name))).id,
  personality,guise:pickGuise(personality,nextRoll()),masterReady:true,
  seed:'quest-'+crypto.randomUUID().slice(0,8)};
}

export default function QuestSetup({camp,sampleAudio,library,mode,onBack,onStart,busy,quick=false,starter,onAISettings}:Props){
 // A poll during editing must never replace work in progress.
 const [entry]=useState(camp);
 const inCamp=!!entry;
 const preset=quick&&mode==='solo'&&starter?tale(starter):undefined;
 const key='painted-realms-setup-v2-'+mode+(camp?'-'+camp.code:'');
 // Freeze the last two choices so background party updates never reroll the review screen.
 const [recent]=useState(()=>library.filter(g=>g.kind==='solo'&&g.taleTitle).sort((a,b)=>b.createdAt-a.createdAt).slice(0,2));
 const [s,setS]=useState<Saved>(fresh),[ready,setReady]=useState(false);
 const {role,advanced,useBuiltIn}=s;
 const bench=s.step===2?s.bench:null;
 const [sheet,setSheet]=useState(false),[revision,setRevision]=useState(0),[saveFailed,setSaveFailed]=useState(false);
 const [summoning,setSummoning]=useState(false);
 const [showIdeas,setShowIdeas]=useState(false);
 const [savedAI]=useAIPreference();
 // Keep an existing guide in the draft while browsing other tabs. Only an
 // explicit replacement or reset may discard that guide.
 const [resumeStep,setResumeStep]=useState<number|null>(null);
 const [newMaster]=useState(blankMaster);
 const master=resumeStep===null?s:newMaster;
 const access=useAIAvailability(!quick);
 const aiEnabled=!quick&&savedAI&&!useBuiltIn;
 const aiBlocked=aiEnabled&&(!access?.configured?.adventures||!access.unlocked);
 const storyteller=useRef<HTMLDivElement>(null);
 // Keep one creator spending scope across world edits and repeated visits to the hero picker.
 const [creationScope]=useState(()=>crypto.randomUUID());
 const heroLibrary=useHeroLibrary();
 const heading=useRef<HTMLHeadingElement>(null);
 const update=(patch:Partial<Saved>)=>setS(current=>({...current,...patch}));
 function updateMaster(patch:Partial<MasterDraft>){
  update(resumeStep===null?patch:{...newMaster,...patch});
  setResumeStep(null);
 }
 const setBench=(bench:Bench|null)=>update({bench});

 useEffect(()=>{
  let next=fresh();
  // A Camp tale uses the full authored route and keeps the player's custom draft separate.
  if(preset)next={...next,gameMasterName:'',step:2,masterReady:true,world:preset.story};
  else if(quick)next={...next,gameMasterName:'',step:3,length:'short',...rollQuest(recent)};
  else try{next=restoreDraft(JSON.parse(localStorage.getItem(key)??(inCamp?null:localStorage.getItem('painted-realms-setup-v1-'+mode))??'null'),next);}catch{/* Setup works without storage. */}
  if(entry?.options.creation){
   const {story,narrator,hero}=entry.options.creation;
   // Resume an already configured camp even after moving to a different device.
   if(!next.masterReady&&!next.world&&!next.heroChosen&&!next.bench){
    const options=entry.options;
    next={...next,world:story,step:3,seed:options.seed,length:options.duration??'standard',rules:options.rules,
     difficulty:options.difficulty??'adventurer',useBuiltIn:!options.aiEnabled,masterReady:true,heroChosen:true,
     personality:narrator.disposition??DEFAULT_GAME_MASTER_PERSONALITY,guise:narrator.guise??'wizard',
     masterPrompt:masterDescription(options.narratorPrompt??''),gameMasterName:narrator.displayName??'',temperament:narrator.temperament,masterVoice:narrator.voiceStyle,masterPortrait:narrator.portrait,
     masterPaintings:narrator.portrait?[narrator.portrait]:[]};
   }
   if(next.heroChosen&&!next.bench){
    const local=next.hero==='story'?next.storyHero:next.hero==='own'?next.ownHero:undefined;
    if(entry.heroId)next.hero=entry.heroId;
    else if(!local||JSON.stringify(ownHero(local))!==JSON.stringify(hero)){
     next.hero='own';next.ownHero=editableHero(hero);
    }
   }
  }
  // A new visit starts in the ether. Reloading the same history entry restores the editor in place.
  const entering=!inCamp&&!history.state?.editingQuest;
  if(entering&&!quick&&!next.masterReady&&next.prefilledName&&!next.masterPrompt)
   next.gameMasterName=suggestName(next.gameMasterName);
  const savedStep=inCamp?null:entering?next.step:history.state?.resumeStep;
  const resume=!quick&&next.masterReady&&[0,1,2,3].includes(savedStep);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  setResumeStep(resume?savedStep:null);
  setS(resume&&entering?{...next,step:0}:next);setReady(true);
 },[key,mode,quick,preset,recent,inCamp,entry]);
 useEffect(()=>{
  if(!ready||quick)return;
  if(!inCamp&&(!history.state?.editingQuest||history.state.resumeStep!==resumeStep))
   history.replaceState({...history.state,editingQuest:true,resumeStep},'');
  let failed=false;
  try{localStorage.setItem(key,JSON.stringify(s));}catch{failed=true;}
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reflect storage errors only when a write fails or recovers
  setSaveFailed(failed);
 },[ready,quick,key,s,resumeStep,inCamp]);
 useEffect(()=>{
  heading.current?.closest('.qs-scroll')?.scrollTo(0,0);
  heading.current?.focus({preventScroll:true});
 },[s.step,sheet,bench?.kind,revision]);

 const ownDraft=bench?.kind==='own'?bench.draft:s.ownHero;
 const handmade=ownHero(ownDraft),handmadeArt=usePaintedFigure(ownPortrait(ownDraft));
 const ideaDraft=bench?.kind==='story'?bench.draft:s.storyHero;
 const inspired=ideaDraft?ownHero(ideaDraft):null,ideaArt=usePaintedFigure(ideaDraft?ownPortrait(ideaDraft):undefined);
 const selected=bench?.kind??s.hero,editingStory=selected==='story'&&!!ideaDraft;
 const draft=editingStory?ideaDraft:ownDraft;
 const ownHeroProfile=editingStory?inspired:handmade;
 const paintedHero=editingStory?ideaArt:handmadeArt;
 const savedIdea=ideaDraft&&inspired?storyHeroPreset(ideaDraft,inspired,ideaArt):null;
 const hero=editingStory?storyHeroPreset(draft,ownHeroProfile,paintedHero):selected==='own'?ownHeroPreset(draft,ownHeroProfile,paintedHero):HEROES.find(h=>h.id===selected)??HEROES[0];
 const heroDone=!!ownHeroProfile&&(draft.mode!=='paint'||!!paintedHero);
 const heroReady=!camp?.taken[hero.id]&&(selected!=='own'&&selected!=='story'||heroDone);
 const story=s.world??TALES[0].story;
 // The approved world's scene (a checked painting, or curated art); the thumbnail is the same picture when painted.
 const sceneView=useWorldScene(story,story.biome,'preview'),curated=SCENE_FOR_BIOME[CURATED_SCENES[curatedSceneOf(story,story.biome)].biome];
 const art={scene:sceneView.src,thumb:sceneView.painted?sceneView.src:curated.thumb};
 const length=s.length,plan=questPlan(story,length);
 const nameValid=!master.gameMasterName.trim()||!!normalizeGameMasterName(master.gameMasterName);
 const narrator=masterProfile(master);
 const done=[master.masterReady&&nameValid&&promptLength(master.masterPrompt)<=PLAYER_PROMPT_LIMIT,!!s.world&&!s.worldDraft.proposal,!s.bench&&s.heroChosen&&heroReady];
 const complete=quick||done.every(Boolean);
 function visit(step:number){
  setSheet(false);update({step});
 }
 function go(step:number){if(step===s.step&&bench)return;if(step!==3||complete)visit(step);}
 function reset(all:boolean){
  setSheet(false);setShowIdeas(false);
  if(all||s.step===0)setResumeStep(null);
  if(all)setS(fresh());
  else update([blankMaster,blankWorld,blankHero,blankOptions][s.step]());
  // Drop child editor state (including errors and in-flight work) along with the cleared fields.
  setRevision(value=>value+1);
 }
 const draftControls={access,enabled:savedAI&&!(s.step===3&&useBuiltIn),onAISettings,step:s.step,disabled:busy||!ready||summoning,saveFailed,onReset:reset};
 const hints=[
  !nameValid?'Fix the name':promptLength(master.masterPrompt)>PLAYER_PROMPT_LIMIT?'Shorten the description':'Choose or generate a guide',
  s.worldDraft.editing?'Finish your edits':s.worldDraft.proposal?'Accept your world':'Create or pick a world',
  s.bench&&!bench?'Finish your hero':bench?heroDone?editingStory?'Save story hero':'Press Done to save':!draft.name.trim()?'Name your hero':'Choose a portrait':heroReady?'Play as '+hero.short+' or choose another':'Choose a hero',
 ];
 const navigation={current:s.step,done,camp:camp?.code,hints,
  choices:[done[0]?masterName(master):'',done[1]?story.title:'',done[2]?hero.short:''],onGo:go,busy:busy||summoning};
 const next=[1,2].map(offset=>(s.step+offset)%3).find(index=>!done[index])??3;
 const nextLabel=next===3?'Review quest':'Continue to '+(next===0?'Game Master':QUEST_STEPS[next].toLowerCase());
 function confirmStep(){
  if(s.step===0&&!done[0])return;
  if(s.step===2)update({heroChosen:true});
  visit(next);
 }

 function begin(){
  if(busy||!complete||!s.world||!heroReady)return;
  if(aiBlocked){storyteller.current?.focus({preventScroll:true});storyteller.current?.scrollIntoView({block:'center'});return;}
  const options:GameOptions={...DEFAULT_OPTIONS,rules:s.rules,difficulty:s.difficulty,seed:s.seed.trim()||fresh().seed,duration:length,companions:s.companions,aiEnabled,...(quick?{builtInOnly:true}:{}),
   narrator:narratorTone(narrator),biome:story.biome,narratorPrompt:[GAME_MASTER_PERSONALITIES[s.personality].direction,s.masterPrompt.trim()].filter(Boolean).join(' '),
   creation:{narrator,story:plan.story,hero:hero.profile}};
  playSound('ui-confirm');
  void onStart(hero.profile.name,hero.profile.heroClass,options,'',hero.id==='own'||hero.id==='story'?undefined:hero.id);
 }

 if(ready&&s.step===1)return <WorldCreation key={revision} controls={draftControls} scope={creationScope} profile={narrator} personality={master.personality} navigation={navigation} nextLabel={nextLabel}
  draft={s.worldDraft} update={patch=>setS(current=>({...current,worldDraft:{...current.worldDraft,...patch}}))} initialBrief={s.brief} approved={s.world}
  onApprove={(world,brief)=>update({world,brief,ideas:null})} onBack={onBack} onContinue={confirmStep}/>;

 const heroTitle=preset?`Choose a hero for ${preset.title}`:'Who will you be?';
 const title=bench?(editingStory?'Edit story hero':'Make your hero'):['Shape your Game Master','Create your world',sheet?hero.name:heroTitle,'Ready to set out?'][s.step];
 function openBench(create=false){
  setSheet(false);
  const isNew=create||!s.ownHero.name;
  const draft=isNew?{...freshOwnHero(s.ownHero.name),paintDescription:!s.ownHero.name?s.ownHero.paintDescription:undefined}:s.ownHero;
  setBench({kind:'own',draft,suggested:isNew?draft.name:undefined});
 }
 function editDraft(next:OwnHeroInput){
  if(!bench)return;
  setBench({...bench,draft:next,suggested:next.name===draft.name?bench.suggested:undefined});
 }
 const editIdea=(draft:OwnHeroInput)=>{setSheet(false);setShowIdeas(false);setBench({kind:'story',draft})};
 const saveHero=()=>{
  if(!bench||!heroDone)return;
  heroLibrary.remember(draft);
  update({heroChosen:true,...(bench.kind==='story'?{hero:'story',storyHero:bench.draft}:{hero:'own',ownHero:draft})});
  setBench(null);
 };
 const back=()=>{if(bench)setBench(null);else if(sheet)setSheet(false);else if(preset&&s.step===3)visit(2);else onBack();};
 const wait=camp?.taken[hero.id]?'Choose a free hero':ownHeroProfile?draft.paintings?.length?'Pick a painting':'Portrait needed':draft.name.trim()?'Choose another name':'Name them first';
 const storyOptions=preset?<div className="qs-storyteller">
  <div><strong>Starter tale · No live AI</strong><span className="qs-note">{plan.story.synopsis}</span></div>
 </div>:quick?<div className="qs-storyteller">
  <div role="status"><strong>Quick start · No live AI</strong>
   <span className="qs-note">{hero.short} in {story.title}. Built-in story and artwork. Saves on this device.</span></div>
  <div className="qs-story-actions">
   <button type="button" className="qs-link" disabled={busy} onClick={()=>update(rollQuest(recent,s))}><Icon name="dice" size={17}/> Roll again</button>
   <button type="button" className="qs-link" disabled={busy} onClick={()=>update({hero:'corin',world:TALES[0].story,personality:DEFAULT_GAME_MASTER_PERSONALITY,guise:'wizard',seed:fresh().seed})}>Use starter quest</button>
  </div>
 </div>:<div className="qs-storyteller" ref={storyteller} tabIndex={-1}>
  <div role="status">
   <strong>{!aiEnabled?'Built-in storyteller':aiBlocked?'AI connection unconfirmed':'Live storyteller'}</strong>
   <span className="qs-note">{!aiEnabled?mode==='solo'?'Saves on this device.':'Shared party room.':
    aiBlocked?'Check the connection or switch to built-in. Your world and hero stay the same.':
    'Uses a server room and the shared AI budget for narration and advice.'}</span>
  </div>
  <div className="qs-story-actions">
   {savedAI?<button type="button" className="qs-link" onClick={()=>update({useBuiltIn:!useBuiltIn})}>{useBuiltIn?'Use live storyteller':'Use built-in storyteller'}</button>:null}
  </div>
 </div>;
 const forward=bench?<RealmButton data-quest-action="" variant="primary" minWidth={190} disabled={!heroDone||summoning} onClick={saveHero}>{heroDone?(editingStory?'Save story hero':'Done'):wait}<Arrow/></RealmButton>
  :s.step===0?<RealmButton variant="primary" minWidth={190} disabled={!ready||!done[0]||summoning} onClick={confirmStep}>{nextLabel}<Arrow/></RealmButton>
  :s.step===2?<RealmButton data-quest-action="" variant="primary" minWidth={220} disabled={!heroReady||summoning} onClick={confirmStep}>{heroReady?<>Play as {hero.short}</>:wait}<Arrow/></RealmButton>
  :<RealmButton variant="primary" minWidth={240} disabled={busy||!complete||!s.world||!heroReady} onClick={begin}>{busy?'Preparing…':aiBlocked?'Review storyteller':<>{camp?'Save quest to camp':mode==='online'?'Gather the Party':'Begin Adventure'}</>}<Arrow/></RealmButton>;

 return <main key={revision} className="realm qs" aria-labelledby="qs-title">
  <div className="qs-scroll">
   <header className="qs-top"><h1 id="qs-title" ref={heading} tabIndex={-1}>{title}</h1>{quick?<RealmTools/>:<QuestDraftTools {...draftControls}/>}{quick?null:<QuestSteps {...navigation}/>}</header>
   {!ready?null:bench?<OwnHeroBench hero={hero} own={draft} builtInOnly={quick} setOwn={editDraft}
    generating={summoning} generator={!quick&&bench.kind==='own'?<HeroGenerator scope={creationScope} access={access} story={s.world} narrator={narrator}
     previous={draft} heroRoll={s.heroRoll} keepName={bench.suggested!==draft.name} keepStory={!!draft.who.trim()&&bench.generatedStory!==draft.who} setBusy={setSummoning}
     onHero={(generated,heroRoll)=>{
      heroLibrary.remember(generated);
      update({heroRoll,bench:{kind:'own',draft:generated,suggested:bench.suggested===draft.name?generated.name:undefined,
       generatedStory:generated.who===draft.who?bench.generatedStory:generated.who}});
     }}/> :null}
    replaces={editingStory&&s.storyHero?s.storyHero.name:undefined}/>
    :s.step===0?<GameMasterStep sampleAudio={sampleAudio} summoning={summoning} setSummoning={setSummoning} draft={master} update={updateMaster} scope={creationScope} access={access}
     resume={resumeStep===null?undefined:{name:masterName(s),run:()=>{
      setResumeStep(null);
      if(resumeStep!==3||done[1]&&done[2])visit(resumeStep);
     }}}/>
    :s.step===2?<HeroStep previewOnly={!done[2]} taken={camp?.taken} generating={summoning} hero={hero} role={role} setRole={role=>update({role})} pick={id=>update({hero:id,heroChosen:true})} sheet={sheet} openSheet={()=>setSheet(true)} sealed={false}
     own={{library:heroLibrary,recall:draft=>setBench({kind:'own',draft}),create:()=>openBench(true),open:()=>openBench(),story:savedIdea,
      editStory:()=>{if(s.storyHero)editIdea(s.storyHero)},ideas:!quick&&s.world?()=>setShowIdeas(true):undefined}}/>
    :<SetOutStep onEdit={!quick||preset?go:undefined} narrator={narrator} quickGuide={quick?<QuickGuide guise={s.guise} personality={s.personality} disabled={busy}
     onPick={(guise,personality)=>update({guise,personality})}/>:null} s={s} plan={plan} storyOptions={storyOptions} hero={hero} art={art.scene} thumb={art.thumb} painted={sceneView.painted} update={update} advanced={advanced} setAdvanced={advanced=>update({advanced})} mode={mode}/>}
  </div>
  <footer className="qs-footer"><RealmButton disabled={summoning||busy} onClick={back}><BackArrow/><span>{bench||sheet?'Heroes':camp?'Camp':'Back'}</span></RealmButton>{quick||sheet?null:bench?<span className="creator-progress">Saved heroes stay on this device</span>
   :s.step===2&&!done[2]&&heroReady?<span className="creator-progress">Choose a hero or confirm {hero.short} →</span>
   :<span className="creator-progress">{camp?`${camp.code} · ${camp.count} at camp`:complete?'Ready to set out':`Next · ${QUEST_STEPS[next]}`} · {done.filter(Boolean).length} / 3</span>}{forward}</footer>
  {showIdeas?<HeroIdeas scope={creationScope} story={story} narrator={narrator} generated={s.ideas} note={s.ideaNote} setNote={ideaNote=>update({ideaNote})} onGenerate={ideas=>update({ideas})} onEdit={editIdea} onClose={()=>setShowIdeas(false)}/>:null}
 </main>;
}

function storyHeroPreset(...args:Parameters<typeof ownHeroPreset>):HeroPreset{
 const hero=ownHeroPreset(...args);
 return {...hero,id:'story',subclass:'Story hero',epithet:hero.profile.personality.join(' · ')};
}

export function HeroStep({previewOnly=false,hero,role,setRole,pick,sheet,openSheet,taken={},sealed=true,own,generating=false}:{previewOnly?:boolean;generating?:boolean;hero:HeroPreset;role:'All'|Role;setRole:(r:'All'|Role)=>void;pick:(id:string)=>void;sheet:boolean;openSheet:()=>void;taken?:Record<string,string>;sealed?:boolean;
 /** Hosts and guests share the same local collection and editor. */
 own?:{library:ReturnType<typeof useHeroLibrary>;recall:(hero:OwnHeroInput)=>void;create:()=>void;open:()=>void;story:HeroPreset|null;editStory?:()=>void;ideas?:()=>void}}){
 const mine=hero.id==='own',inspired=hero.id==='story';
 const wide=hero.id==='mira';
 const stage=<div className="qs-stage" aria-label={`${hero.name}, ${hero.className} ${hero.subclass}`} role="img">
  <img className="realm-fade qs-stage-set" src="/art/scenes/hero-stage.svg" alt="" style={{opacity:wide?0:1}}/>
  <img className="realm-fade qs-stage-set" src="/art/scenes/hero-stage-wide.svg" alt="" style={{opacity:wide?1:0}}/>
  {HEROES.map(h=><span key={h.id} className="realm-fade qs-stage-figure" style={{...stagePlacement(h),opacity:h.id===hero.id?1:0}} aria-hidden="true">
   <span className="qs-stage-shadow" style={h.id==='mira'?{left:'14%',width:'26%'}:undefined}/>{h.id==='mira'?<span className="qs-stage-shadow" style={{left:'48%',width:'34%'}}/>:null}
   <img src={h.art} alt=""/></span>)}
  {mine||inspired?<span className="realm-fade qs-stage-figure" style={stagePlacement(hero)} aria-hidden="true"><span className="qs-stage-shadow"/><img src={hero.art} alt=""/></span>:null}
 </div>;
 if(sheet)return <div className="qs-hero qs-sheet">
  {stage}
  <section className="qs-sheet-page" aria-label={`${hero.name}'s story`}>
   <p className="realm-eyebrow">{hero.className} · {hero.subclass} · {hero.role}</p>
   <p className="qs-epithet">{hero.epithet}</p>
   <div className="qs-sheet-body">
    <div className="qs-parchment"><p>{hero.story}</p></div>
    <dl className="qs-facts realm-panel">
     <div><dt className="realm-eyebrow">Class</dt><dd>{hero.className}</dd></div>
     <div><dt className="realm-eyebrow">Subclass</dt><dd>{hero.subclass}</dd></div>
     <div><dt className="realm-eyebrow">Role</dt><dd>{hero.role}</dd></div>
     <div><dt className="realm-eyebrow">Manner</dt><dd>{hero.profile.personality.join(', ')}</dd></div>
    </dl>
   </div>
   {sealed?<div className="qs-sealed"><p className="qs-sealed-kicker">Sealed note</p><p className="qs-sealed-title">Your secret with the Game Master</p><p>Only you see it, once the quest begins.</p><span className="qs-seal" aria-hidden="true"/></div>:null}
  </section>
 </div>;
 const shown=HEROES.filter(h=>role==='All'||h.role===role);
 return <div className="qs-hero">
  <div className="qs-roster">
   {own?<button type="button" data-quest-action={taken[hero.id]?'':undefined} className="realm-choice qs-ideas qs-create-hero" disabled={generating} onClick={own.create}>
    <Icon name="spark" size={22}/><span><strong>Create your own hero</strong><span>Describe a hero or build one by hand</span></span><Arrow/>
   </button>:null}
   {own?<SavedHeroes library={own.library} disabled={generating} choose={own.recall}/>:null}
   {own?.ideas?<button type="button" className="realm-choice qs-ideas" disabled={generating} aria-haspopup="dialog" onClick={own.ideas}>
    <Icon name="spark" size={20}/><span><strong>Heroes from this world</strong><span>Explore three backstories tied to your quest</span></span><Arrow/>
   </button>:null}
   {own?.story&&!inspired?<button type="button" className="realm-choice qs-ideas" onClick={()=>pick('story')}>
    <span><strong>{own.story.name}</strong><span>Choose this story hero</span></span><Arrow/>
   </button>:null}
   <h2 className="realm-eyebrow hero-presets">Hero presets · {shown.length}</h2>
   <div className="qs-filters" role="group" aria-label="Filter by role">
    {ROLES.map(r=><button key={r} type="button" aria-pressed={role===r} className={`qs-filter${role===r?' on':''}`} onClick={()=>setRole(r)}>{r}</button>)}
    <span>Two heroes can share a class</span>
   </div>
   <div className="qs-grid realm-panel" inert={generating} role="radiogroup" aria-label="Heroes">
    {shown.map(h=>{const by=taken[h.id];return <button key={h.id} type="button" role="radio" aria-checked={!previewOnly&&h.id===hero.id} aria-disabled={by?true:undefined} aria-label={by?`${h.name}, ${h.subclass}, taken by ${by}`:`${h.name}, ${h.subclass}`} className={`realm-choice qs-tile${by?' taken':''}`} onClick={()=>{if(!by)pick(h.id);}}>
     <Portrait art={h.art} face={h.face} ratio={HERO_ART_RATIO} width={120} height={58} scale={1.33} eye={0.42}/>
     <span className={`qs-tile-name${!previewOnly&&h.id===hero.id?' realm-tint':''}`}><strong>{h.name}</strong><span>{by?`Taken · ${by}`:h.subclass}</span></span>
     {!previewOnly&&h.id===hero.id?<Diamond/>:null}
    </button>;})}
   </div>
  </div>
  <section className="qs-hero-stage" inert={generating} aria-live="polite">
   {stage}
   <div className="qs-hero-info">
    {previewOnly&&!taken[hero.id]?<span className="hero-preview-note">Preview · Choose a hero or press Play as {hero.short}</span>:null}
    <h2>{hero.name}</h2><p className="realm-eyebrow">{hero.className} · {hero.subclass} · {hero.role}</p>
    <p className="qs-epithet">{hero.epithet}</p>{hero.intro?<p className="qs-intro">{hero.intro}</p>:null}
    {(mine||inspired)&&own?<RealmButton small onClick={inspired?own.editStory:own.open}>Change them</RealmButton>:<RealmButton small onClick={openSheet}>Read their story</RealmButton>}
   </div>
  </section>
 </div>;
}

type SetOutProps={onEdit?:(step:number)=>void;s:Saved;quickGuide:ReactNode;narrator:ReturnType<typeof masterProfile>;plan:ReturnType<typeof questPlan>;storyOptions:ReactNode;hero:HeroPreset;art:string;thumb:string;painted:boolean;update:(p:Partial<Saved>)=>void;advanced:boolean;setAdvanced:(v:boolean)=>void;mode:'solo'|'online'};
function SetOutStep({s,narrator,onEdit,quickGuide,plan,storyOptions,hero,art,thumb,painted,update,advanced,setAdvanced,mode}:SetOutProps){
 const {story,summary}=plan;
 const personality=GAME_MASTER_PERSONALITIES[s.personality];
 const label=gameMasterLabel(narrator);
 const edit=(step:number)=>onEdit?<button type="button" className="qs-link review-edit" aria-label={`Edit ${QUEST_STEPS[step]}`} onClick={()=>onEdit(step)}>Edit</button>:null;
 const seg=<T extends string>(label:string,value:T,items:readonly (readonly [T,string,string])[],set:(v:T)=>void)=><div className="qs-field">
  <span className="realm-eyebrow">{label}</span>
  <div className="qs-seg" role="radiogroup" aria-label={label}>{items.map(([id,name])=><button key={id} type="button" role="radio" aria-checked={value===id} className="realm-choice qs-seg-option" onClick={()=>set(id)}>{value===id?<CheckBadge/>:null}{name}</button>)}</div>
  <span className="qs-note">{items.find(i=>i[0]===value)?.[2]}</span></div>;
 return <div className="qs-setout">
  <div className="qs-setout-scene-wrap">
   <section className="qs-setout-scene" aria-label={`${hero.name} at the start of ${story.title}`}>
    <WorldImage story={story} painted={painted} className="qs-setout-bg" src={art} alt=""/>
    <span className="qs-setout-shadow" style={{left:'68%'}} aria-hidden="true"/>
    <img className="qs-setout-hero" src={hero.art} alt=""/>
   </section>
   {quickGuide??<div className="qs-line realm-panel"><GameMasterPortrait profile={narrator}/><p><span className="realm-eyebrow">Game Master · {s.temperament??personality.label}</span><strong>{label}</strong>“{personality.opening}”</p>{edit(0)}</div>}
   {storyOptions}
  </div>
  <section className="qs-summary realm-panel" aria-label="Your quest">
   <div className="qs-summary-rows">
    <div className="qs-summary-row"><WorldImage story={story} painted={painted} src={thumb} alt="" className="qs-summary-thumb"/><div><span className="realm-eyebrow">World</span><strong>{story.title}</strong><span>{settingLine(story)}</span></div>{quickGuide?null:edit(1)}</div>
    <div className="qs-summary-row"><Portrait art={hero.art} face={hero.face} ratio={HERO_ART_RATIO} width={44} height={44} scale={1.6}/><div><span className="realm-eyebrow">Hero</span><strong>{hero.name}</strong><span>{hero.className} · {hero.subclass}</span></div>{edit(2)}</div>
   </div>
   {seg('Length',s.length,LENGTHS,v=>update({length:v}))}
   {summary?<p role="status" className="qs-note qs-fold">{summary}</p>:null}
   <RequestedStructures structures={story.structures}/>
   {summary?<details className="qs-plan"><summary>Review the shorter route</summary>
    <ol>{plan.route.map(({place,chapter},i)=><li key={i}><strong>{place}</strong>
      {chapter?.enemies.length?<p>{chapter.enemies.map(enemy=>enemy.name).join(' · ')}</p>:null}
      {chapter?.event?<p>{chapter.event.name}</p>:null}
    </li>)}</ol>
   </details>:null}
   {seg('Difficulty',s.difficulty,DIFFICULTY_CHOICES,v=>update({difficulty:v}))}
   {seg('Rules',s.rules,RULES,v=>update({rules:v}))}
   <div className="qs-party-options">
    <button type="button" className="qs-link" aria-expanded={advanced} onClick={()=>setAdvanced(!advanced)}>Advanced options</button>
    {mode==='solo'?<span className="qs-note">{companionCount(s.companions)}</span>:null}
   </div>
   {mode==='solo'&&s.companions===0?<p className="qs-note qs-alone" role="status">You’re heading out alone. If you fall, the quest ends. Add companions in Advanced options for backup.</p>:null}
   {advanced?<div className="qs-advanced">
    <label>World seed<input value={s.seed} maxLength={48} onChange={e=>update({seed:e.target.value})}/></label>
    {mode==='solo'?<label>Companions<select value={s.companions} onChange={e=>update({companions:Number(e.target.value)})}>{[0,1,2,3].map(n=><option key={n} value={n}>{companionCount(n)}</option>)}</select></label>:null}
   </div>:null}
  </section>
 </div>;
}
