import {CLASS_INFO,type Actor,type GameState,type HeroClass} from '../../game/types.ts';
import {FOE_ROLE,TECHNIQUE,teamTactics} from '../../game/tactics.ts';
import {COVER,coverFrom} from '../../game/teamwork.ts';
import {EXPOSED_AC,KEEPER_PROFILE} from '../../game/keepers.ts';
import {locationOf} from '../../game/travel.ts';
import {powerText} from './attack-roll.ts';

export function guardText(game:GameState,enemy=false,owner='your'){
 return `Until ${owner} next turn, attackers keep the lower die of two. Advantage cancels this.`+
  (game.options.rules==='simple'?' Hits deal half damage.':'')+
  (!enemy&&teamTactics(game)?` Adjacent allies gain +${COVER} armour.`:'');
}

export function powerHint(hero:Actor){
 const uses=hero.abilityUses;
 return `${CLASS_INFO[hero.heroClass].ability} · ${uses} ${uses===1?'use':'uses'} left. ${powerText[hero.heroClass]}`;
}

export type ActorEffect={label:string;detail:string};
export function actorEffects(game:GameState,a:Actor):ActorEffect[]{
 if(a.defeated)return [{label:'Defeated',detail:'Out for the rest of this fight.'}];
 if(a.hp<=0){
  const saves=game.options.rules==='classic'?(a.deathSuccesses>=3?' Stable.':` Death saves so far: ${a.deathSuccesses} passed, ${a.deathFailures} failed.`):'';
  return [{label:'Down',detail:'Cannot act. Heal this hero or win the fight to get them back up.'+saves}];
 }
 const effects:ActorEffect[]=[];
 if(a.guarding)effects.push({label:'Guarding',detail:guardText(game,a.enemy,'their')});
 if(a.rooted)effects.push({label:'Rooted',detail:'Cannot move next turn, but can still act.'});
 if(a.exposed)effects.push({label:'Exposed',detail:`Armour is reduced by ${EXPOSED_AC} until the next turn.`});
 if(a.inspired)effects.push({label:'Inspired',detail:'The next attack uses the higher of two rolls, or cancels disadvantage.'});
 if(!a.enemy){
  const guard=a.guardedBy&&game.actors.find(b=>b.id===a.guardedBy&&b.hp>0&&!b.defeated&&locationOf(a)===locationOf(b)&&Math.abs(b.x-a.x)+Math.abs(b.y-a.y)<=1);
  if(guard)effects.push({label:'Protected',detail:`${guard.name} takes incoming attacks while beside this hero, until the guardian’s next turn.`});
  const cover=coverFrom(game,a);
  if(cover)effects.push({label:'Cover',detail:`+${COVER} armour while beside ${cover.name} as they guard.`});
 }
 return effects;
}

const techniqueSummary:Record<HeroClass,string>={
 knight:'Push a nearby foe back',ranger:'Stop a foe from moving',mage:'Push nearby foes away',rogue:'Lower a foe’s armour',
 cleric:'Heal an ally and divert threats',guardian:'Draw attacks and guard',bard:'Heal the nearby party',druid:'Root nearby foes',
};

/** Each line becomes one row. Keep longer stacks and the full technique text on the sheet. */
export function actorHint(game:GameState,a:Actor,effects=actorEffects(game,a),action?:string){
 const role=a.enemy?a.role?FOE_ROLE[a.role].name:'Foe':CLASS_INFO[a.heroClass].name;
 const lines=[`${a.name} · ${role} · ${a.hp}/${a.maxHp} HP`];
 for(const effect of effects.slice(0,2))lines.push(`${effect.label} · ${effect.detail}`);
 if(effects.length>2)lines.push(effects.slice(2).map(s=>s.label).join(' · '));
 if(a.hp>0&&!a.defeated){
  if(a.enemy){
   const next=a.keeper&&a.plan?KEEPER_PROFILE[a.keeper].moveName:intentWords(game,a);
   if(next)lines.push('Next · '+next);
   if(a.role)lines.push(FOE_ROLE[a.role].text);
  }else{
   lines.push(powerHint(a));
   if(game.tactics&&effects.length<2)lines.push(`${TECHNIQUE[a.heroClass].name} · ${a.techniqueUsed?'Used this chapter':techniqueSummary[a.heroClass]+' for free once per chapter.'}`);
  }
 }
 if(action)lines.push(action);
 return lines.join('\n');
}

export function intentWords(game:GameState,foe:Actor):string|null{
 const intent=foe.intent;if(!game.tactics||!intent)return null;
 if(intent.kind==='call')return 'Calls a helper';
 const target=game.actors.find(a=>a.id===intent.targetId);if(!target)return null;
 return intent.kind==='mend'?`Mends ${target.id===foe.id?'itself':target.name}`:`Strikes ${target.name}`;
}
