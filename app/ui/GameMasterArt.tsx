import {isGuise} from '../../game/creator-rolls';
import {isPortraitId,type NarratorProfile} from '../../game/creation';
import {GAME_MASTER_ART,GAME_MASTER_TITLE,gameMasterDisposition,gameMasterName} from '../../game/game-master';
import {GAME_MASTERS,GAME_MASTER_ART_RATIO} from '../../game/presets';
import {Portrait} from './RealmKit';
import {useState} from 'react';
import './game-master-setup.css';

/** Legacy presets still render in the adventures that already saved them. */
export function gameMasterArt(profile?: NarratorProfile|null){
 const legacy=gameMasterDisposition(profile)?undefined:GAME_MASTERS.find(g=>g.profile.name===profile?.name);
 const fallback=isGuise(profile?.guise)?'/art/guides/'+profile.guise+'.webp':legacy?.art??GAME_MASTER_ART;
 const painted=isGuise(profile?.guise)&&isPortraitId(profile?.portrait);
 return {art:painted?'/api/ai/image/'+profile.portrait:fallback,legacy,fallback};
}

export function GuideImage({profile,showMissing,alt='',...props}:Omit<React.ComponentProps<'img'>,'src'|'onError'>&{profile?:NarratorProfile|null;showMissing?:boolean}){
 const {art,fallback}=gameMasterArt(profile);
 const [missing,setMissing]=useState('');
 if(showMissing&&missing===art)return <small className="gm-missing">Portrait unavailable</small>;
 return <img {...props} alt={alt} src={art} onError={event=>{
  if(showMissing&&art!==fallback){setMissing(art);return}
  if(event.currentTarget.getAttribute('src')!==fallback)event.currentTarget.src=fallback;
 }}/>;
}

export function GameMasterPortrait({profile,size=44}:{profile?:NarratorProfile|null;size?:number}){
 const {art,legacy}=gameMasterArt(profile);
 return legacy?<Portrait art={art} face={legacy.face} ratio={GAME_MASTER_ART_RATIO} width={size} height={size} scale={2.4} eye={0.4}/>
  :<GuideImage profile={profile} className="gm-setup-thumb" width={size} height={size} alt=""/>;
}

export function gameMasterLabel(profile?: NarratorProfile|null){
 const name=gameMasterName(profile);
 return gameMasterDisposition(profile)&&name!==GAME_MASTER_TITLE?`${name} · ${GAME_MASTER_TITLE}`:name;
}
