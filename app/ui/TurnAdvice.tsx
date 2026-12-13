'use client';
import type {GameState} from '../../game/types';
import {guidancePosition,suggestTurn} from '../../game/guidance';

export type PreviewTurn=(position:string)=>void;

/** Only the rules can suggest a destination or a target. Never parse a generated reply as a move. */
export default function TurnAdvice({game,playerId,onPreview,compact=false}:{game:GameState;playerId:string;onPreview:PreviewTurn;compact?:boolean}){
 const suggestion=suggestTurn(game,playerId);
 if(!suggestion)return null;
 const {action,advice}=suggestion;
 const foe=action.type==='attack'||action.type==='ability'?game.actors.find(a=>a.id===action.targetId&&a.enemy):undefined;
 const label=action.type==='move'?'Preview route':foe?`Inspect ${foe.name}`:null;
 const button=label?<button type="button" className={compact?'gm-secondary small':'ph-secondary'} onClick={()=>onPreview(guidancePosition(game))}>{label}</button>:null;
 return compact?button:<div className="ph-turn-advice">
  <p><strong>Turn tip</strong> · {advice}</p>
  {button}
 </div>;
}
