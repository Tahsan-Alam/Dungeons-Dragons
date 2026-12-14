import type {Actor,GameAction,GameState,HeroClass} from '../../game/types';
import {attackCheck,attackMode,attackPower,CLASS,getValidTargets,strikeSetup} from '../../game/engine.ts';
import {gameMasterDisposition} from '../../game/game-master.ts';
import {CLASS_INFO,NO_ROLL_ABILITY} from '../../game/types.ts';

export const powerText:Record<HeroClass,string>={
 knight:'Strike an adjacent foe for 5 extra damage on a hit.',
 ranger:'Attack up to 7 tiles away with advantage (take the higher roll) and deal 4 extra damage on a hit.',
 mage:'Burst for 4 extra damage on a hit.',
 rogue:'Deal 2 extra damage on a hit, or 7 if an ally is beside the target.',
 cleric:'Restore 1d8 + 7 HP to yourself or an injured ally within 4 tiles.',
 guardian:'Take blows for an adjacent ally until your next turn while you stay beside them.',
 bard:'An ally within 4 tiles rolls twice on their next attack and takes the higher die, or cancels disadvantage.',
 druid:'Hold a foe within 4 tiles in place on its next turn.',
};

export type AttackAction=Extract<GameAction,{targetId:string}>;
export interface AttackRollRequest {
 action:AttackAction;
 actorId:string;
 targetName:string;
 title:string;
 eventSequence:number;
 rollId:number;
 mode:ReturnType<typeof attackMode>;
 sure:boolean;
 round:number;
 scene:number;
}

/** Threat and damage preview, before any surprise from a Mischievous Game Master.
    Count d20 faces, including the automatic miss on 1 and hit on 20. No RNG reads. */
export function attackForecast(game:GameState,actor:Actor,target:Actor,ability=false){
 const {sneak,extra,assist}=attackPower(game,actor,target,ability);
 const check=attackCheck(game,actor,target),mode=attackMode(actor,target,ability,!!assist);
 const chance=(minimum:number)=>{
  const hits=21-minimum;
  return mode==='normal'?5*hits:mode==='advantage'?(400-(20-hits)**2)/4:hits**2/4;
 };
 const die=CLASS[actor.heroClass].die;
 return {...check,mode,die,plus:3+extra,sneak,assist:assist?.name,hit:chance(check.minimum),crit:chance(20),
  half:game.options.rules==='simple'&&target.guarding,
  surprise:gameMasterDisposition(game.options.creation?.narrator)==='mischievous'};
}

/** Selecting a target never advances the random generator or submits a command. */
export function prepareAttackRoll(game:GameState,actor:Actor,action:AttackAction):AttackRollRequest|null {
 if(actor.bot||game.activeActorId!==actor.id||(action.type==='ability'&&!!NO_ROLL_ABILITY[actor.heroClass]))return null;
 const target=getValidTargets(game,actor,action.type==='ability').find(a=>a.id===action.targetId);
 if(!target)return null;
 const {inspired,lucky}=strikeSetup(game,actor),ability=action.type==='ability';
 return {action:{...action},actorId:actor.id,targetName:target.name,title:ability?CLASS_INFO[actor.heroClass].ability:'Attack',
  eventSequence:game.eventSequence,rollId:game.eventSequence+1+Number(inspired)+Number(lucky),
  mode:attackMode(actor,target,ability,lucky||!!attackPower(game,actor,target,ability).assist),sure:attackCheck(game,actor,target).sure,round:game.round,scene:game.scene};
}

export function canStartAttackRoll(game:GameState,request:AttackRollRequest):boolean {
 if(game.activeActorId!==request.actorId||game.eventSequence!==request.eventSequence||game.round!==request.round||game.scene!==request.scene)return false;
 const actor=game.actors.find(a=>a.id===request.actorId);
 return !!actor&&!!prepareAttackRoll(game,actor,request.action);
}

/** Inspiration and luck are logged before the die. Match only the predicted roll in this command. */
export function findAttackRollResult(game:GameState,request:AttackRollRequest) {
 for(let id=request.eventSequence+1;id<request.rollId;id++){
  if(!game.events.some(event=>event.id===id&&event.kind==='action'&&event.actorId===request.actorId))return undefined;
 }
 return game.events.find(e=>e.id===request.rollId&&e.kind==='roll'&&e.actorId===request.actorId&&e.roll!==undefined&&e.attack?.targetId===request.action.targetId&&e.attack.action===request.action.type);
}
