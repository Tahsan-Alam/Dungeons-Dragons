'use client';
import type {GameState} from '../../game/types';
import {storyGoal} from '../../game/campaign';
import {settingLine} from '../../game/lore';
import {gameMasterLabel} from './GameMasterArt';
import GameMasterScene from './GameMasterScene';
import {lower} from './route-map';
import {Icon} from './Art';

const ROMAN=['I','II','III','IV','V'];

/** The Game Master opens the chapter in its place. After the route map in the built-in tales; on its own in custom tales. */
export default function ChapterOpening({game,caption,talking=false,onReplay,onClose}:{game:GameState;caption:string;talking?:boolean;onReplay?:(line:string)=>void;onClose:()=>void}){
 const narrator=gameMasterLabel(game.options.creation?.narrator)??'The storyteller',goal=storyGoal(game);
 const chapter=`Chapter ${ROMAN[game.scene]??game.scene+1}${goal>1?` of ${ROMAN[goal-1]??goal}`:''}`;
 const setting=game.options.creation?settingLine(game.options.creation.story):undefined;
 return <GameMasterScene game={game} label={`${chapter}: ${game.sceneName}`} eyebrow={chapter} title={game.sceneName} talking={talking} onClose={onClose} className="gm-opening" action={game.sceneName.length<=24?`Enter ${lower(game.sceneName)}`:'Enter chapter'}>
  <span className="gm-speaker">{narrator}{setting?<span> · {setting}</span>:null}</span>
  <p className="gm-line">“{caption}”</p>
  {onReplay?<button type="button" className="gm-link" onClick={()=>onReplay(caption)}><Icon name="sound" size={16}/>Replay narration</button>:null}
  <p className="gm-objective"><Icon name="flag" size={16}/><span><strong>Objective</strong> · {game.objective}</span></p>
 </GameMasterScene>;
}
