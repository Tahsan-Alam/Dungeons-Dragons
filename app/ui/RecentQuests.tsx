import {ChevronRight, Play} from 'lucide-react';
import type {SavedAdventure,SavedHero} from '../../game/library';
import type {GameState} from '../../game/types';
import {rosterHero} from '../../game/party';
import {HEROES,HERO_ART_RATIO} from '../../game/presets';
import {PresenceMark} from './Presence';
import {Portrait} from './RealmKit';
import {CUSTOM_FACE,customHeroArt} from './hero-figure';
import {usePaintedFigure} from './painted-portrait';
import {useWorldScene} from './world-art-view';
import {WorldImage} from './WorldInk';
import Modal from './Modal';

export function questName(g:SavedAdventure){
 return g.taleTitle&&g.title.startsWith(g.heroName+' · ')?g.taleTitle:g.title;
}

function status(g:SavedAdventure,full=false){
 if(g.status==='lobby')return 'Party camp';
 if(g.kind==='solo')return 'Solo';
 if(g.yourTurn)return 'Your turn';
 if(!g.turnOf)return 'Multiplayer';
 return full?g.turnOf+'’s turn':'Waiting';
}

function progress(g:SavedAdventure){
 return g.status==='lobby'?'Gathering players':'Chapter '+(g.scene+1)+(g.chapters?' of '+g.chapters:'');
}

function partySummary(g:SavedAdventure){
 const party=g.party??[];
 const bots=party.filter(p=>p.bot).length,players=party.length-bots;
 const count=players+(players===1?' player':' players')+(bots?' · '+bots+(bots===1?' bot':' bots'):'');
 const humans=party.filter(p=>!p.bot&&!p.you);
 const known=humans.some(p=>p.presence&&p.presence!=='Unknown');
 return {count:party.length?count:'',online:known?humans.filter(p=>p.presence==='Online').length+' online at last check':''};
}

// The saved painting and palette take precedence over the three local landscapes.
// Reading a save never starts a new painting or connects to a room.
export function QuestScene({game,board}:{game?:SavedAdventure;board?:GameState}){
 const biome=game?.biome??board?.options.biome??'ruins';
 const story=board?.options.creation?.story;
 const art=useWorldScene(story,biome,'backdrop');
 const src=art.painted?art.src:'/art/title/'+(biome==='ruins'?'castle':biome)+'.webp';
 return <WorldImage className="quest-scene" src={src} story={story} painted={art.painted} alt="" draggable={false}/>;
}

function SavedFace({member}:{member:SavedHero}){
 const painting=usePaintedFigure(member.portrait);
 const preset=member.custom?undefined:member.heroId?HEROES.find(h=>h.id===member.heroId):rosterHero(member);
 const figure=painting??preset;
 return <span className="recent-face" title={member.name+' · '+(member.you?'You':member.bot?'Bot':member.presence??'Player')}>
  <Portrait art={figure?.art??customHeroArt(member)} face={figure?.face??CUSTOM_FACE} ratio={HERO_ART_RATIO} width={32} height={32} scale={1.6}/>
  <PresenceMark status={member.bot?'Bot':member.presence}/>
 </span>;
}

function ordered(g:SavedAdventure){
 return [...g.party??[]].sort((a,b)=>Number(!!b.you)-Number(!!a.you)||Number(a.bot)-Number(b.bot));
}

export function Spotlight({game:g,onDetails}:{game:SavedAdventure;onDetails:()=>void}){
 const stage=progress(g)+(g.status==='playing'&&g.round?' · Round '+g.round:'');
 return <div className="quest-spotlight" aria-live="polite" aria-atomic="true">
  <button type="button" onClick={onDetails} aria-haspopup="dialog" aria-label={['Quest details for '+questName(g),status(g,true),stage].join('. ')}>
   <span>{status(g)}</span><span>{stage}</span><ChevronRight size={16}/>
  </button>
  <p>{g.lastLine||[g.heroName,g.sceneName].filter(Boolean).join(' · ')}</p>
 </div>;
}

interface ShelfProps {
 games:SavedAdventure[];boards:ReadonlyMap<string,GameState>;selected:SavedAdventure;disabled:boolean;
 onSelect:(id:string)=>void;onDetails:(id:string)=>void;onGames:()=>void;
}
export function RecentQuests({games,boards,selected,disabled,onSelect,onDetails,onGames}:ShelfProps){
 return <aside className="recent-quests" aria-labelledby="recent-heading">
  <header><h2 id="recent-heading">Recent quests</h2><button type="button" onClick={onGames}>View all <ChevronRight size={16}/></button></header>
  <div className="quest-shelf">
   {games.map(g=>{
    const members=ordered(g),{count,online}=partySummary(g),name=questName(g),active=g.id===selected.id;
    const date=new Date(g.updatedAt),today=date.toDateString()===new Date().toDateString();
    return <div className="quest-tile" key={g.id} data-selected={active}>
     <button type="button" className="recent-card" disabled={disabled} aria-pressed={active}
      aria-haspopup={active?'dialog':undefined} onClick={()=>active?onDetails(g.id):onSelect(g.id)}>
      <span className="recent-land"><QuestScene game={g} board={boards.get(g.id)}/></span>
      <span className="recent-status" data-turn={g.kind==='online'&&g.yourTurn}>{status(g)}</span>
      <time dateTime={date.toISOString()}>{today?date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}):date.toLocaleDateString(undefined,{month:'short',day:'numeric'})}</time>
      <span className="recent-info"><strong>{name}</strong><span>{g.heroName} · {progress(g)}</span></span>
     </button>
     <button type="button" className="recent-more" disabled={disabled} onClick={()=>onDetails(g.id)} aria-haspopup="dialog" aria-label={['Party and details for '+name,count,online].filter(Boolean).join('. ')}>
      {members.length?<span className="recent-party">{members.slice(0,3).map((member,i)=><SavedFace key={i} member={member}/>)}{members.length>3?<span>+{members.length-3}</span>:null}</span>:null}
      <span>{online||count||'Quest details'}</span><ChevronRight size={15}/>
     </button>
    </div>;
   })}
  </div>
 </aside>;
}

export function QuestDetails({game:g,board,disabled,onClose,onResume}:{game:SavedAdventure;board?:GameState;disabled:boolean;onClose:()=>void;onResume:(id:string)=>void}){
 const {count,online}=partySummary(g);
 return <Modal title={questName(g)} className="game-menu quest-details" onClose={onClose}>
  <div className="quest-summary">
   <QuestScene game={g} board={board}/>
   <strong>{[status(g,true),progress(g),g.round?'Round '+g.round:''].filter(Boolean).join(' · ')}</strong>
   <h3>{g.sceneName}</h3>
   {g.lastLine?<p>{g.lastLine}</p>:null}
   <small>{[count,online].filter(Boolean).join(' · ')}</small>
   {ordered(g).map((member,i)=><div className="quest-member" key={i}>
    <SavedFace member={member}/><span>{member.name}</span>
    <span>{member.you?'You':member.bot?'Bot':member.presence&&member.presence!=='Unknown'?member.presence:'Player'}</span>
   </div>)}
   <button type="button" className="camp-gold" disabled={disabled} onClick={()=>{onClose();onResume(g.id);}}><Play size={16}/>Continue quest</button>
  </div>
 </Modal>;
}
