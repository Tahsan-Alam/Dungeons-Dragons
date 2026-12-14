'use client';
import type {Actor,GameState} from '../../game/types';
import {CLASS_INFO,NO_ROLL_ABILITY} from '../../game/types';
import {CLASS,getValidTargets,hasLineOfSight} from '../../game/engine';
import {fieldTactics,FOE_ROLE,TECHNIQUE} from '../../game/tactics';
import {KEEPER_PROFILE} from '../../game/keepers';
import {emberBonus} from '../../game/waystones';
import {relicDamage} from '../../game/relics';
import {FOLLOW_UP} from '../../game/teamwork';
import {burstDamage,burstTargets,pushPath,ridgeBonus,THORN_DAMAGE} from '../../game/terrain';
import {TEMPER} from '../../game/temper';
import {attackForecast,powerText} from './attack-roll';
import {ActorPortrait} from './ActorArt';
import {actorEffects,intentWords} from './actor-hints';
import Modal from './Modal';
import './attack-details.css';

type Props={game:GameState;hero:Actor;target:Actor;onClose:()=>void};

/** A read-only comparison. Players still choose their action on the board. */
export default function AttackDetails({game,hero,target,onClose}:Props){
 const kind=hero.heroClass,power=CLASS_INFO[kind].ability,technique=TECHNIQUE[kind];
 const distance=Math.abs(hero.x-target.x)+Math.abs(hero.y-target.y);
 const basic=attackForecast(game,hero,target),intent=intentWords(game,target);
 const ember=emberBonus(game,hero);
 function availability(ability:boolean){
  if(game.activeActorId!==hero.id)return 'Wait for your turn';
  if(hero.hp<=0||hero.defeated)return 'Hero is down';
  if(hero.actionUsed)return 'Action spent';
  if(ability&&!hero.abilityUses)return 'No uses left';
  if(distance>CLASS[kind].range+(ability&&kind==='ranger'?2:0))return 'Out of range';
  if(!hasLineOfSight(game,hero,target))return 'Line of sight blocked';
  return getValidTargets(game,hero,ability).some(actor=>actor.id===target.id)?'':'Unavailable';
 }
 function forecast(ability:boolean){
  const burst=ability?burstTargets(game,hero,target):[];
  const stats=ability?attackForecast(game,hero,target,true):basic;
  const reason=availability(ability);
  const die=stats.mode==='advantage'?'Roll twice, keep the higher die':stats.mode==='disadvantage'?'Roll twice, keep the lower die':'Roll one d20';
  return <section className="od-option">
   <h3>{ability?power:'Attack'}</h3>
   <p className={reason?'od-wait':'od-ready'}>{reason||(ability?`${hero.abilityUses} ${hero.abilityUses===1?'use':'uses'} left`:'Ready')}</p>
   <p className="od-rate"><strong>{stats.hit}%</strong> to hit</p>
   <p>{die}. You need <strong>{stats.minimum}+</strong>.</p>
   <p>Damage <b>1d{stats.die} + {stats.plus}</b>{stats.half?', then halved (round down)':''}.</p>
   <p>Critical hit <b>{stats.crit}%</b> · one extra d{stats.die}.</p>
   {ember>0&&<p className="od-note">Includes +{ember} from Ember. A miss keeps the rune charged.</p>}
   {relicDamage(hero,target)>0&&<p className="od-note">Includes +2 from the Foxfire brooch against a foe at full health.</p>}
   {hero.relic==='boots'&&<p className="od-note">A hit grants 2 extra tiles of movement.</p>}
   {ability&&kind==='rogue'?<p className="od-note">{stats.sneak?(fieldTactics(game)&&target.rooted?'Roots enable Sneak attack (+7 damage).':'An adjacent ally enables Sneak attack (+7 damage).'):`Sneak attack adds 2 damage. An adjacent ally${fieldTactics(game)?' or roots on the target':''} raises it to 7.`}</p>:null}
   {burst.length>0&&<p className="od-note">On a hit, the burst jumps to {burst.map(a=>`${a.name} (${burstDamage(a)} damage)`).join(' and ')}.</p>}
   {ability&&kind==='ranger'?<p className="od-note">Aimed shot grants advantage and reaches two tiles farther.</p>:null}
  </section>;
 }
 const high=ridgeBonus(game,hero,target);
 const shove=fieldTactics(game)&&!hero.techniqueUsed&&kind==='knight'&&distance===1?pushPath(game,target,hero,2):undefined;
 return <Modal title="Attack odds" wide onClose={onClose} className="attack-details">
  <div className="od-body">
   <div className="od-target">
    <span className="ph-face big" aria-hidden="true"><ActorPortrait actor={target} biome={game.options.biome}/></span>
    <div><h3>{target.name}</h3><p>{target.hp}/{target.maxHp} HP · AC {basic.ac} · {distance} {distance===1?'tile':'tiles'} away</p>
     {target.keeper&&target.plan?<p>Next move · {KEEPER_PROFILE[target.keeper].moveName}. Watch the marked tiles.</p>:intent?<p>{intent}</p>:null}</div>
   </div>
   {actorEffects(game,target).map(effect=><p key={effect.label} className="od-note"><strong>{effect.label}</strong> · {effect.detail}</p>)}
   {target.role?<p><strong>{FOE_ROLE[target.role].name}</strong> · {FOE_ROLE[target.role].text}</p>:null}
   {target.temper&&<p className="od-tip"><strong>{TEMPER[target.temper].name}</strong> · {target.reacted?'Reaction spent.':`Once at ${Math.floor(target.maxHp/2)} HP or less. ${TEMPER[target.temper].text}`}</p>}
   <p className="od-formula">{hero.name} {basic.sure?'hits on anything but a natural 1.':<>rolls <strong>d20 + {basic.bonus}</strong> against <strong>AC {basic.ac}</strong>. A natural 1 misses and a natural 20 always hits.</>}</p>
   {basic.assist?<p className="od-note">Follow-up with {basic.assist} grants advantage and +{FOLLOW_UP} damage, included below. Hit or miss, this uses the opening.</p>:null}
   {!!high&&!basic.sure&&<p className="od-note">Ridge · +{high} to hit included.</p>}
   {shove&&<p className="od-note">Shove · {shove.slammed?'Collision for 1d6 damage.':'Two tiles back.'} {shove.wall?'Breaks the obstacle. ':''}{shove.thorns?`Thorns deal ${THORN_DAMAGE} damage.`:''}</p>}
   {hero.inspired||target.guarding?<p className="od-note">{hero.inspired?'Inspiration grants advantage on your next attack. ':''}{target.guarding?'Guard imposes disadvantage. ':''}{target.guarding&&(basic.assist||hero.inspired||kind==='ranger')?'Advantage and disadvantage cancel.':''}</p>:null}
   <div className="od-options">
    {forecast(false)}
    {!NO_ROLL_ABILITY[kind]?forecast(true):<section className="od-option">
     <h3>{power}</h3>
     <p>{powerText[kind]}</p>
     <p>No attack roll · {hero.abilityUses} {hero.abilityUses===1?'use':'uses'} left.</p>
    </section>}
   </div>
   {basic.surprise?<p className="od-note">These odds exclude any lucky break from the Mischievous Game Master.</p>:null}
   {game.tactics?<p className="od-tip"><strong>{technique.name}</strong> · {hero.techniqueUsed?'Used this chapter.':'Free once per chapter.'} {technique.text}</p>:null}
  </div>
 </Modal>;
}
