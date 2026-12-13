import {distance,hasLineOfSight} from './board-map.ts';
import {favors} from './deeds.ts';
import {EXPOSED_AC} from './keepers.ts';
import {currentRoom} from './structure-board.ts';
import {hasTrials} from './tactics.ts';
import {offerOpening} from './teamwork.ts';
import {localActors} from './travel.ts';
import type {Actor,GameState,HeroClass,Skill,TrialAction,TrialRecord} from './types.ts';

const checks:Record<Skill,{label:string;check:string;dc:number;specialists:HeroClass[];intent:RegExp}>={
 disrupt:{label:'Disrupt the Keeper',check:'Arcana',dc:15,specialists:['mage','druid'],intent:/\b(disrupt|counter(spell)?|interrupt|dispel|break the spell|cancel)\b/i},
 protect:{label:'Protect a hero',check:'Medicine',dc:12,specialists:['cleric','guardian'],intent:/\b(protect|bandage|shield|rescue|first aid|patch up|tend|heal)\b/i},
 parley:{label:'Offer terms',check:'Persuasion',dc:14,specialists:['bard','knight'],intent:/\b(parley|negotiate|mercy|spare|truce|surrender|yield|talk down|persuade|peace|intimidate)\b/i},
 divert:{label:'Create a diversion',check:'Deception',dc:13,specialists:['rogue','bard'],intent:/\b(distract|diversion|divert|trick|mislead|feint|lure|bluff|decoy|throw (a |my )?(stone|rock|pebble)|make (a )?noise)\b/i},
 search:{label:'Find supplies',check:'Investigation',dc:12,specialists:['ranger','rogue'],intent:/\b(scavenge|supplies|forage|rummage|search|look for (a )?(potion|cache)|find (a )?potion)\b/i},
};
export const isSkill=(value:unknown):value is Skill=>typeof value==='string'&&Object.hasOwn(checks,value);
export function ideaSkill(text:string){
 if(/\b(no|not|never|don['’]t|avoid|without|instead of)\b/i.test(text))return;
 const skills=Object.keys(checks).filter(isSkill).filter(skill=>checks[skill].intent.test(text));
 if(skills.length===1)return skills[0];
}
export function matchIdea<T extends {action:{type:string;skill?:Skill};target?:string}>(text:string,choices:T[]){
 const skill=ideaSkill(text);
 if(!skill)return;
 const options=choices.filter(c=>c.action.type==='trial'&&c.action.skill===skill);
 return options.find(c=>c.target&&text.toLowerCase().includes(c.target.toLowerCase()))??options[0];
}
export interface TrialPlan {
 action:TrialAction;label:string;target:string;check:string;dc:number;bonus:number;chance:number;
 success:string;failure:string;prompt?:string;favor:string;
}

/** Only live, local opportunities. Preview and resolution share this exact list. */
export function trialOptions(game:GameState,hero:Actor):TrialPlan[]{
 if(!hasTrials(game)||game.status!=='playing'||currentRoom(game)||hero.id!==game.activeActorId||
    hero.bot||hero.enemy||hero.actionUsed||hero.defeated||hero.hp<=0)return [];
 const standing=localActors(game).filter(a=>a.hp>0&&!a.defeated);
 const foes=standing.filter(a=>a.enemy).sort((a,b)=>distance(hero,a)-distance(hero,b));
 if(!foes.length||!standing.some(a=>a.id===hero.id))return [];
 const party=standing.filter(a=>!a.enemy);
 const visible=foes.filter(a=>distance(hero,a)<=5&&hasLineOfSight(game,hero,a));
 const plans:TrialPlan[]=[],gifts=favors(game);
 function add(skill:Skill,target:Actor,success:string,failure:string,prompt?:string){
  if(game.trials?.some(t=>t.scene===game.scene&&t.skill===skill))return;
  const {label,check,dc,specialists}=checks[skill];
  const benefits=gifts.filter(f=>f.skill===skill);
  const bonus=(specialists.includes(hero.heroClass)?5:2)+2*benefits.length;
  plans.push({action:{type:'trial',skill,subjectId:target.id},label,target:target.name,check,dc,bonus,
   chance:(21+bonus-dc)*5,success,failure,prompt,favor:benefits.map(f=>f.gift).join(' ')});
 }
 for(const foe of visible)if(foe.keeper&&foe.plan)
  add('disrupt',foe,`${foe.name} loses the announced move but can still act normally.`,`${foe.name} keeps the announced move.`,
   `${foe.name} is winding up. Can you break the spell before it lands?`);
 for(const ally of party)if(distance(hero,ally)<=1&&ally.hp*2<=ally.maxHp)
  add('protect',ally,`${ally.name} recovers ${Math.min(4,ally.maxHp-ally.hp)} HP and guards until their turn.`,`${ally.name} gains no healing or protection.`,
   `${ally.name} is badly hurt. Can you get a bandage in place?`);
 for(const foe of visible)if(!foe.keeper&&foe.role!=='minion'&&foe.hp*2<=foe.maxHp)
  add('parley',foe,`${foe.name} yields and leaves alive. Future chapters grant +2 to parley.`,`${foe.name} refuses and fights on.`,
   `${foe.name} hesitates. “Promise me safe passage and I’ll lay down my arms.”`);
 for(const foe of visible)if(!foe.exposed)
  add('divert',foe,`${foe.name} loses Guard and ${EXPOSED_AC} AC until its turn.${party.length>1?' An ally can follow up.':''}`,`${foe.name} sees through the ruse.`);
 if(hero.potions<3)add('search',hero,`${hero.name} finds a potion.`,`${hero.name} finds an empty cache.`);
 return plans;
}

export function resolveTrial(game:GameState,hero:Actor,action:TrialAction,rollDie:()=>number){
 const plan=trialOptions(game,hero).find(p=>p.action.skill===action.skill&&p.action.subjectId===action.subjectId);
 if(!plan)throw new Error('That opportunity is no longer available.');
 const target=game.actors.find(a=>a.id===action.subjectId)!;
 hero.actionUsed=true;
 const roll=rollDie(),{dc,bonus}=plan,success=roll+bonus>=dc;
 if(success)switch(action.skill){
  case 'search':hero.potions++;break;
  case 'divert':target.guarding=false;target.exposed=true;offerOpening(game,hero,target);break;
  case 'parley':
   target.defeated=true;target.hp=0;delete target.intent;delete target.openedBy;break;
  case 'protect':target.hp=Math.min(target.maxHp,target.hp+4);target.guarding=true;break;
  case 'disrupt':delete target.plan;target.keeperRest=true;break;
 }
 const effect=success?plan.success:plan.failure;
 const outcome=`${hero.name} ${success?'passes':'fails'} ${plan.check}. ${effect}`;
 const record:TrialRecord={scene:game.scene,heroId:hero.id,skill:action.skill,targetId:target.id,roll,bonus,dc,success,outcome};
 (game.trials??=[]).push(record);
 return {...record,check:{name:plan.check,bonus,dc,success,effect}};
}
