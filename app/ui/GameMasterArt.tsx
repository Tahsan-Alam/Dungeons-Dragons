import type {NarratorProfile} from '../../game/creation';
import {NUKVAH_ART,NUKVAH_NAME,NUKVAH_TITLE} from '../../game/nukvah';
import {GAME_MASTERS,GAME_MASTER_ART_RATIO} from '../../game/presets';
import {Portrait} from './RealmKit';
import './nukvah.css';

/** Legacy presets still render in the adventures that already saved them. */
export function gameMasterArt(profile?: NarratorProfile|null){
 const legacy=GAME_MASTERS.find(g=>g.profile.name===profile?.name);
 return {art:legacy?.art??NUKVAH_ART,legacy};
}

export function GameMasterPortrait({profile,size=44}:{profile?:NarratorProfile|null;size?:number}){
 const {art,legacy}=gameMasterArt(profile);
 return legacy?<Portrait art={art} face={legacy.face} ratio={GAME_MASTER_ART_RATIO} width={size} height={size} scale={2.4} eye={0.4}/>
  :<img className="nukvah-thumb" width={size} height={size} src={art} alt=""/>;
}

export function gameMasterLabel(profile?: NarratorProfile|null){
 return profile?.name===NUKVAH_NAME?NUKVAH_NAME+' · '+NUKVAH_TITLE:profile?.name;
}
