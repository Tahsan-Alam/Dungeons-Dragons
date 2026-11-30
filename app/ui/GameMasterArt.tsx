import type {NarratorProfile} from '../../game/creation';
import {GAME_MASTER_ART,GAME_MASTER_TITLE,gameMasterDisposition,gameMasterName} from '../../game/game-master';
import {GAME_MASTERS,GAME_MASTER_ART_RATIO} from '../../game/presets';
import {Portrait} from './RealmKit';
import './game-master-setup.css';

/** Legacy presets still render in the adventures that already saved them. */
export function gameMasterArt(profile?: NarratorProfile|null){
 const legacy=gameMasterDisposition(profile)?undefined:GAME_MASTERS.find(g=>g.profile.name===profile?.name);
 return {art:legacy?.art??GAME_MASTER_ART,legacy};
}

export function GameMasterPortrait({profile,size=44}:{profile?:NarratorProfile|null;size?:number}){
 const {art,legacy}=gameMasterArt(profile);
 return legacy?<Portrait art={art} face={legacy.face} ratio={GAME_MASTER_ART_RATIO} width={size} height={size} scale={2.4} eye={0.4}/>
  :<img className="gm-setup-thumb" width={size} height={size} src={art} alt=""/>;
}

export function gameMasterLabel(profile?: NarratorProfile|null){
 const name=gameMasterName(profile);
 return gameMasterDisposition(profile)&&name!==GAME_MASTER_TITLE?`${name} · ${GAME_MASTER_TITLE}`:name;
}
