'use client';
import {PresenceMark} from './Presence';
import {useEffect,useRef,useState,type KeyboardEvent} from 'react';
import {SlidersHorizontal,ChevronRight} from 'lucide-react';
import type {SavedAdventure,SavedHero} from '../../game/library';
import {rosterHero} from '../../game/party';
import {HEROES,HERO_ART_RATIO} from '../../game/presets';
import {Portrait} from './RealmKit';
import {CUSTOM_FACE,customHeroArt} from './hero-figure';
import {usePaintedFigure} from './painted-portrait';
import {Icon} from './Art';
import './landing.css';

type Props={onNew:(mode:'solo'|'online')=>void;onQuick:()=>void;onJoin:()=>void;onGames:()=>void;onHelp:()=>void;onSettings:()=>void;onResume:(id:string)=>void;games:SavedAdventure[];muted:boolean;onMute:()=>void;onSound:()=>void;disabled:boolean};
type View='main'|'quest'|'friends';
/** `detail` stays visible under the label; `tip` appears in the shared tooltip layer. */
type Item={id:string;label:string;icon:string;run:()=>void;detail?:string;tip?:string;locked?:boolean;opens?:boolean;back?:boolean};
const HEADINGS:Record<View,string>={main:'Main menu',quest:'New quest',friends:'Play with friends'};

/** Camp is the game's title menu. Every entry calls an existing action; nothing here writes a save. */
export default function Landing({onNew,onQuick,onJoin,onGames,onHelp,onSettings,onResume,games,muted,onMute,onSound,disabled}:Props){
 const[{view,moved},setMenu]=useState<{view:View;moved:boolean}>({view:'main',moved:false});
 const list=useRef<HTMLUListElement>(null);
 function open(next:View){setMenu({view:next,moved:true})}
 const back:Item={id:'back',label:'Back',icon:'back',run:()=>open('main'),tip:'Return to the main menu.',back:true};
 const menus:Record<View,Item[]>={
  main:[
   {id:'quest',label:'New quest',tip:'Start a solo adventure with scripted companions.',icon:'dice',run:()=>open('quest'),opens:true},
   {id:'friends',label:'Play with friends',tip:'Host a party or join one with a code. Up to ten heroes.',icon:'people',run:()=>open('friends'),opens:true},
   {id:'adventures',label:'Saved adventures',tip:'Saved quests and replays.',icon:'flag',run:onGames},
   {id:'guide',label:'Adventurer’s guide',tip:'Rules, controls and quest objectives.',icon:'book',run:onHelp},
   {id:'settings',label:'Game settings',tip:'Appearance, sound, key bindings and play preferences.',icon:'gear',run:onSettings},
  ],
  quest:[
   {id:'quick',label:'Quick start',detail:'No live AI. Roll a hero and story with built-in art. Reroll or play.',icon:'bolt',run:onQuick,locked:disabled},
   {id:'create',label:'Create your own',detail:'Choose a Game Master, shape your world and make a hero. AI optional.',icon:'spark',run:()=>onNew('solo'),locked:disabled},
   back,
  ],
  friends:[
   {id:'host',label:'Gather party',detail:'Create an adventure, then invite friends to your camp.',icon:'people',run:()=>onNew('online'),locked:disabled},
   {id:'join',label:'Join party',detail:'Enter a six-letter party code.',icon:'link',run:onJoin,locked:disabled},
   back,
  ],
 };
 const items=menus[view];
 const recent=games.filter(g=>!g.archived&&(g.status==='playing'||g.status==='lobby')).sort((a,b)=>b.updatedAt-a.updatedAt).slice(0,3);
 // Moving between menus is the player's action, so focus follows it; the first visit leaves focus alone.
 useEffect(()=>{if(moved)list.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()},[view,moved]);
 function keys(event:KeyboardEvent<HTMLUListElement>){
  if(event.key==='Escape'&&view!=='main'){event.preventDefault();open('main');return}
  const buttons=[...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];if(!buttons.length)return;
  let index=buttons.indexOf(document.activeElement as HTMLButtonElement);
  if(event.key==='ArrowDown')index=(index+1)%buttons.length;else if(event.key==='ArrowUp')index=(index-1+buttons.length)%buttons.length;else if(event.key==='Home')index=0;else if(event.key==='End')index=buttons.length-1;else return;
  event.preventDefault();buttons[index]?.focus();
 }
 return <main className="title-screen">
  <div className="title-art" aria-hidden="true"><img src="/art/title/painted-realms-title.webp" alt="" width={1678} height={937} decoding="async" draggable={false}/></div>
  <div className="title-audio" role="group" aria-label="Quick sound controls" data-ui-sound="off">
   <button type="button" data-quiet-start={muted?undefined:''} aria-label={muted?'Unmute game sounds':'Mute game sounds'} data-tooltip={muted?'Restore your sound mix':'Mute music, effects and menu sounds'} onClick={onMute}><Icon name={muted?'mute':'sound'} size={20}/>{muted?'Unmute':'Mute'}</button>
   <button type="button" data-quiet-start="" aria-label="Sound settings" data-tooltip="Adjust music, effects and voices" aria-haspopup="dialog" onClick={onSound}><SlidersHorizontal size={18} aria-hidden="true"/></button>
  </div>
  <section className="title-panel" aria-labelledby="title-heading">
   <h1 id="title-heading" className="sr-only">Painted Realms</h1>
   <nav className="title-nav" aria-label={HEADINGS[view]}>{view!=='main'?<p className="title-crumb" aria-hidden="true">{HEADINGS[view]}</p>:null}<ul className="title-menu" ref={list} onKeyDown={keys}>{items.map(item=><li key={item.id} className={item.id==='guide'?'title-secondary':undefined}><button type="button" className={`title-item ${item.back?'title-back':''}`} disabled={item.locked} data-tooltip={item.tip} aria-describedby={item.detail?`title-detail-${item.id}`:undefined} onClick={item.run}><Icon name={item.icon} size={19}/><span className="title-item-label">{item.label}{item.detail?<small id={`title-detail-${item.id}`} aria-hidden="true">{item.detail}</small>:null}</span>{item.opens?<ChevronRight aria-hidden="true" size={16}/>:null}</button></li>)}</ul></nav>
  </section>
  {view==='main'&&recent.length?<aside className="recent-quests" aria-labelledby="recent-heading">
   <header><h2 id="recent-heading">Recent quests</h2><button type="button" onClick={onGames}>View all <ChevronRight size={14} aria-hidden="true"/></button></header>
   {recent.map(g=><RecentQuest key={g.id} game={g} disabled={disabled} onResume={onResume}/>)}
  </aside>:null}
 </main>;
}

function SavedFace({member}:{member:SavedHero}){
 const painting=usePaintedFigure(member.portrait);
 const preset=member.custom?undefined:member.heroId?HEROES.find(h=>h.id===member.heroId):rosterHero(member);
 const figure=painting??preset;
 return <span className="recent-face" title={member.name+' · '+(member.bot?'Bot':member.presence??'Player')}>
  <Portrait art={figure?.art??customHeroArt(member)} face={figure?.face??CUSTOM_FACE} ratio={HERO_ART_RATIO} width={34} height={34} scale={1.6}/><PresenceMark status={member.bot?'Bot':member.presence}/>
 </span>;
}

function RecentQuest({game:g,disabled,onResume}:{game:SavedAdventure;disabled:boolean;onResume:Props['onResume']}){
 const party=g.party??[],bots=party.filter(p=>p.bot).length,people=party.length-bots;
 const faces=[...party].sort((a,b)=>Number(!!b.you)-Number(!!a.you)||Number(a.bot)-Number(b.bot));
 const online=party.filter(p=>p.presence==='Online').length;
 const live=party.some(p=>!p.bot&&p.presence&&p.presence!=='Unknown');
 const title=g.taleTitle&&g.title.startsWith(g.heroName+' · ')?g.taleTitle:g.title;
 const status=g.status==='lobby'?'Party camp':g.kind==='solo'?'Chapter '+(g.scene+1):g.yourTurn?'Your turn':g.turnOf?g.turnOf+'’s turn':'In progress';
 return <button type="button" className="recent-card" disabled={disabled} onClick={()=>onResume(g.id)}>
  <span className="sr-only">Continue quest </span>
  <span className="recent-info"><span>{g.kind==='solo'?'Solo':'Multiplayer'} · {status}</span>
   <strong>{title}</strong><small>{g.heroName}{party.length?' · '+people+(people===1?' player':' players')+(bots?' · '+bots+(bots===1?' bot':' bots'):''):''}</small>
   {g.kind==='online'?<small>{live?online+' online at last check':'Saved party'}</small>:null}
  </span>
  <span className="recent-party" aria-hidden="true">{faces.slice(0,3).map((member,i)=><SavedFace key={i} member={member}/>)}{party.length>3?<span>+{party.length-3}</span>:null}</span>
  <ChevronRight aria-hidden="true" size={18}/>
 </button>;
}
