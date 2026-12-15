'use client';
import type {VoiceSample} from './useAudio';
import type {HeroProfile} from '../../game/creation';
import {useState,type ReactNode} from 'react';
import type {GameOptions,HeroClass,RoomView,Session} from '../../game/types';
import {Icon} from './Art';
import './realm-kit.css';
import './setup-flow.css';
import QuestSetup from './QuestSetup';
import JoinParty,{type JoinOptions} from './JoinParty';
import PartyCamp from './PartyCamp';

export function Brand({onClick}:{onClick?:()=>void}) {
 const contents=<><span className="brand-die"><Icon name="dice" size={29}/></span><span>Painted<span className="brand-realms">Realms</span></span></>;
 return onClick?<button className="brand" onClick={onClick} aria-label="Painted Realms camp">{contents}</button>:<div className="brand" aria-label="Painted Realms">{contents}</div>;
}

/** The Adventures screen's frame: full screen, no app header, like Camp. */
export function Menu({children}:{children?:ReactNode}) {
 return <main className="menu-screen realm game-menu journal-page">{children}</main>;
}

type SetupProps={sampleAudio:VoiceSample;mode:'solo'|'online'|'join';onBack:()=>void;onStart:(name:string,cls:HeroClass,options:GameOptions,code:string,heroId?:string,customHero?:HeroProfile)=>unknown;busy:boolean;initialCode?:string;onNavigationBlockChange?:(blocked:boolean)=>void;onAISettings?:()=>void;quick?:boolean};
export function Setup({quick,join,...props}:SetupProps & {join:JoinOptions}){
 return props.mode==='join'?<JoinParty {...join} onBack={props.onBack} onStart={props.onStart} busy={props.busy} initialCode={props.initialCode}/>:<QuestSetup sampleAudio={props.sampleAudio} library={join.library} mode={props.mode} onBack={props.onBack} onStart={props.onStart} busy={props.busy} quick={quick} onAISettings={props.onAISettings}/>;
}
export function Lobby({sampleAudio,join,onAISettings,...props}:{sampleAudio:VoiceSample;join:JoinOptions;onAISettings:()=>void;room:RoomView;session:Session;busy:boolean;command:(c:unknown)=>unknown;onMenu:()=>void;reconnecting:boolean}) {
 const {room,session,busy,command}=props;
 const [editor,setEditor]=useState<'quest'|'hero'|null>(null);
 const seat=room.players.find(p=>p.id===session.playerId);
 const taken=Object.fromEntries(room.players.filter(p=>p!==seat&&p.heroId).map(p=>[p.heroId!,p.name]));
 async function save(change:unknown){
  if(!await command(change))return false;
  setEditor(null);return true;
 }
 const cancel=()=>void save({type:'editing',editing:false});
 if(editor==='quest'&&room.hostId===session.playerId)return <QuestSetup sampleAudio={sampleAudio} library={join.library} mode="online" camp={{code:room.code,count:room.players.length,options:room.options,heroId:seat?.heroId,taken}} onBack={cancel} busy={busy} onAISettings={onAISettings}
  onStart={(_name,_cls,options,_code,heroId)=>save({type:'configure',options:{...options,companions:room.players.filter(p=>p.bot).length},heroId})}/>;
 if(editor==='hero'&&seat)return <JoinParty {...join} edit={{room,seat}} initialCode={room.code} onBack={cancel} busy={busy}
  onStart={(_name,_cls,_options,_code,heroId,customHero)=>save({type:'hero',heroId,customHero})}/>;
 return <PartyCamp {...props} onEdit={async kind=>{if(await command({type:'editing',editing:true}))setEditor(kind)}}/>;
}
