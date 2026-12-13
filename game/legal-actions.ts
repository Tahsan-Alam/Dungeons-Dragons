import {applyAction,canUsePassage,getReachable} from './engine.ts';
import type {GameAction,GameState} from './types.ts';
import {classifyFixtureIntent} from './ai.ts';
import {matchIdea,trialOptions} from './trials.ts';
import {passagesFor} from './structure-board.ts';
export interface LegalChoice {id:string;label:string;action:GameAction;target?:string;}
/** The pure engine validates candidates on copies; the real RNG/state is untouched. */
export function legalChoices(game:GameState,playerId:string):LegalChoice[]{
 const actor=game.actors.find(a=>a.id===game.activeActorId);
 if(!actor||actor.playerId!==playerId||actor.bot||game.status!=='playing')return [];
 const passages=passagesFor(game).filter(p=>canUsePassage(game,actor,p));
 const candidates:GameAction[]=[{type:'guard'},{type:'potion'},{type:'interact'},{type:'advance'},{type:'end'},
  ...passages.map(p=>({type:'passage' as const,passageId:p.id})),
  ...game.actors.flatMap(a=>[{type:'attack' as const,targetId:a.id},{type:'ability' as const,targetId:a.id}]),
  ...getReachable(game,actor).map(p=>({type:'move' as const,...p}))];
 return candidates.filter(a=>{try{applyAction(game,playerId,a);return true;}catch{return false;}}).map((a,i)=>({id:`${game.eventSequence}:${i}`,action:a,
  label:a.type==='passage'?passages.find(p=>p.id===a.passageId)!.label:a.type==='move'?`Move to ${a.x}, ${a.y}`:'targetId' in a?`${a.type}: ${game.actors.find(t=>t.id===a.targetId)?.name}`:a.type}));
}
export function trialChoices(game:GameState,playerId:string):LegalChoice[]{
 const hero=game.actors.find(a=>a.playerId===playerId);
 return hero?trialOptions(game,hero).map((p,i)=>({id:`trial:${game.eventSequence}:${i}`,action:p.action,
  target:p.target,label:`${p.label} · ${p.check} · ${p.target}`})):[];
}
export function fixtureChoice(text:string,choices:LegalChoice[]):string|null {
 if(choices[0]?.action.type==='trial')return matchIdea(text,choices)?.id??null;
 const result=classifyFixtureIntent({text,allowed:choices.map(c=>c.action.type).filter(t=>t!=='trial'&&t!=='technique'&&t!=='boon'&&t!=='attune'&&t!=='activate'&&t!=='equip'&&t!=='decide'&&t!=='break')});
 const matches=choices.filter(c=>c.action.type===result.decision);
 return matches.length===1?matches[0].id:null;
}
