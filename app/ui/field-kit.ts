import {areaTechniqueFoes,canUseTechnique,getReachable,getValidTargets,techniqueTargets} from '../../game/engine.ts';
import {gameMasterPolicy} from '../../game/game-master.ts';
import {profileOf,tactical,TECHNIQUE} from '../../game/tactics.ts';
import {CLASS_INFO,SUPPORT_ABILITY,type Actor,type GameState} from '../../game/types.ts';
import {guardText} from './actor-hints.ts';
import {powerText} from './attack-roll.ts';

export type ActionId='move'|'attack'|'ability'|'technique'|'guard'|'potion';
export interface HeroAction {
 id:ActionId;
 name:string;
 icon:string;
 detail:string;
 cost:string;
 count?:string;
 reason?:string;
}
const reach=(range:number)=>`${range} ${range===1?'tile':'tiles'}`;
const uses=(count:number,total:number)=>`${count}/${total}`;

/** Legal targets and destinations come from the engine. A missing reason means the button can be offered. */
export function heroActions(game:GameState,hero:Actor):HeroAction[]{
 const cls=hero.heroClass,info=CLASS_INFO[cls];
 const active=game.activeActorId===hero.id&&!hero.bot;
 const wait=game.status!=='playing'?'Adventure over':hero.defeated?'Out for this fight':hero.hp<=0?'Down until healed':!active?'Wait for your turn':undefined;
 const spent=wait||(hero.actionUsed?'Action spent this turn':undefined);
 const capacity=2+(hero.boons?.filter(b=>b==='focus').length??0);
 const range=cls==='ranger'?info.range+2:cls==='cleric'?4:info.range;
 const allies=SUPPORT_ABILITY[cls];
 const noTarget=cls==='cleric'?'No injured ally in reach':allies?'No eligible ally in sight and range':'No foe in sight and range';
 const actions:HeroAction[]=[
  {id:'move',name:'Move',icon:'move',count:active?reach(hero.movement):undefined,
   cost:`${reach(hero.speed)} per turn`,detail:'Choose a reachable tile. You can split movement before and after your action.',
   reason:wait||(!hero.movement?'No movement left':!getReachable(game,hero).length?'No open path':undefined)},
  {id:'attack',name:'Attack',icon:'sword',cost:`1 action · ${reach(info.range)}`,
   detail:'Choose Attack, then a highlighted foe to strike. Tap a foe first to preview your odds.',
   reason:spent||(!getValidTargets(game,hero).length?'No foe in sight and range':undefined)},
  {id:'ability',name:info.ability,icon:'spark',cost:`1 action · ${reach(range)} · Refills each new chapter`,
   detail:powerText[cls],count:uses(hero.abilityUses,capacity),
   reason:!hero.abilityUses?'Spent until next chapter':spent||(!getValidTargets(game,hero,true).length?noTarget:undefined)},
 ];
 if(tactical(game)){
  const tech=TECHNIQUE[cls];
  const reason=hero.techniqueUsed?'Spent until next chapter':wait||(!canUseTechnique(game,hero)?'Only during combat':
   tech.target!=='none'&&!techniqueTargets(game,hero).length?`No ${tech.target==='ally'?'ally':'foe'} in reach`:
   (game.tactics??0)>=2&&areaTechniqueFoes(game,hero)?.length===0?'No foes in reach':undefined);
  actions.push({id:'technique',name:tech.name,icon:'technique',cost:`Free · ${reach(tech.range)} · Once per new chapter`,
   detail:tech.text,count:uses(hero.techniqueUsed?0:1,1),reason});
 }
 const minimum=gameMasterPolicy(game.options.creation?.narrator)?.minimumPotions??2;
 const topUp=!tactical(game)||profileOf(game).potionTopUp?minimum:Math.max(0,minimum-2);
 actions.push(
  {id:'guard',name:'Guard',icon:'shield',cost:'1 action · Self',
   detail:guardText(game)+(hero.relic==='mantle'?' Your Moss mantle restores up to 3 HP in combat.':''),reason:spent},
  {id:'potion',name:'Potion',icon:'potion',cost:'1 action · Self',count:uses(hero.potions,3),
   detail:`Recover ${hero.boons?.includes('tonic')?'11–17':'8–14'} HP, up to full health. ${topUp?`Start each new chapter with at least ${topUp}.`:'Find more on your journey.'}`,
   reason:!hero.potions?'No potions left':hero.hp>=hero.maxHp?'Health full':spent},
 );
 return actions;
}

export function recovery(game:GameState,hero:Actor){
 const classic=game.options.rules==='classic';
 const light=tactical(game)?game.lantern??0:Infinity;
 const rise=light===0?'Win this fight to return with 1 HP.':`Win this fight to return with ${Math.ceil(hero.maxHp/2)} HP${light<90?' if light remains, or 1 HP without it':''}.`;
 const status=hero.defeated?'Out of this fight':hero.hp>0?'If you fall':
  !classic?'Down · waiting for healing':hero.deathSuccesses>=3?'Stable · waiting for healing':
  `Down · ${hero.deathSuccesses} saves · ${hero.deathFailures} failures`;
 const rules=classic?'Death saves roll automatically. Three successes stabilize you, three failures put you out of this fight, and a natural 20 restores 1 HP.':'You skip turns until healed or the fight is won.';
 const help=tactical(game)?'Cleric healing or a bard’s Rally can revive you.':'A cleric can revive you.';
 const hint=hero.defeated?rise:`${help} ${rise}`;
 return {status,hint,detail:`${rules} Healing works until you’re out of the fight. ${rise} If everyone falls, the adventure ends.`};
}

/** Only report gains seen on this seat, never infer a potion from somebody else's story text. */
export function packSnapshot(game:GameState,hero:Actor){
 return {hero:hero.id,shards:game.relics,potions:hero.potions,scene:game.scene,sequence:game.eventSequence};
}
type Pack=ReturnType<typeof packSnapshot>;
export function chestReceipt(before:Pack,after:Pack){
 const shards=after.shards-before.shards;
 if(before.hero!==after.hero||shards<=0||after.sequence<=before.sequence)return;
 const gain=after.potions-before.potions;
 const supply=before.scene!==after.scene?`${after.potions}/3 potions`:
  gain>0?`+${gain} ${gain===1?'potion':'potions'} for you`:after.potions===3?'Potions full (3/3)':'No potion added';
 return `+${shards} lantern ${shards===1?'shard':'shards'} for the party · ${supply}`;
}

/** Doors and repeated busy/poll cycles must not start a second turn notification. */
export function readyTurn(game:GameState,hero:Actor|undefined,blocked:boolean){
 if(blocked||!hero||hero.bot||hero.hp<=0||hero.defeated||game.status!=='playing'||game.activeActorId!==hero.id)return;
 return `${hero.id}|${hero.reachedScene??game.scene}|${game.round}`;
}
