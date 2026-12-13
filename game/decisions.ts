import {distance} from './board-map.ts';
import {EXPOSED_AC} from './keepers.ts';
import {currentRoom} from './structure-board.ts';
import {fieldTactics} from './tactics.ts';
import {localActors} from './travel.ts';
import type {Actor,Decision,GameState} from './types.ts';

export const DECISION_COST=2;
export const chapterRound=(game:GameState)=>game.round-(game.chapterStart?.[game.scene]??1)+1;
const echoes:Record<Decision,string>={
  escort:'The scout you saved is waiting by the gateway, waving you home.',
  pursue:'The scout slipped away in the confusion. A single footprint points toward the gateway.',
  shelter:'The last embers of your shelter drift up to join the shard.',
  rally:'The gateway hums with the tune you taught the lantern.',
};
export const isDecision=(value:unknown):value is Decision=>typeof value==='string'&&Object.hasOwn(echoes,value);
export function decisionEcho(game:GameState){
  const record=game.decisions?.find(d=>d.scene===game.scene);
  return record?' '+echoes[record.choice]:'';
}

type Option={choice:Decision;label:string;effect:string;targets:Actor[]};
/** One optional decision per party, bound to the active board and current turn. */
export function dilemma(game:GameState,hero:Actor){
  const round=chapterRound(game);
  if(!fieldTactics(game)||game.status!=='playing'||hero.id!==game.activeActorId||hero.bot||hero.enemy||
    hero.hp<=0||hero.defeated||currentRoom(game)||round<2||round>3||
    game.decisions?.some(d=>d.scene===game.scene))return;
  const standing=localActors(game).filter(a=>a.hp>0&&!a.defeated);
  const foes=standing.filter(a=>a.enemy).sort((a,b)=>distance(hero,a)-distance(hero,b));
  if(!foes.length||!standing.some(a=>a.id===hero.id))return;
  const party=standing.filter(a=>!a.enemy).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp);
  const options:Option[]=[];
  if(game.scene%2===0){
    const recipient=party.find(a=>a.potions<3);
    const foe=foes.find(a=>!a.keeper&&!a.rooted)??foes[0];
    options.push({choice:'escort',label:'Escort the scout',targets:recipient?[recipient]:[],
      effect:recipient?`The scout gives ${recipient.name} a potion for later.`:'Everyone is carrying three potions.'},
      {choice:'pursue',label:'Follow the tracks',targets:[foe],
       effect:`${foe.name} loses ${EXPOSED_AC} AC until its next turn.${foe.keeper?'':' Roots stop its next move.'}`});
    return {question:'A scout is calling for help. Follow the tracks or bring the scout to safety?',options};
  }
  const hurt=party.filter(a=>distance(hero,a)<=1&&a.hp<a.maxHp);
  const ready=party.filter(a=>!a.inspired).slice(0,2);
  options.push({choice:'shelter',label:'Raise a shelter',targets:hurt,
    effect:hurt.length?'Restore up to 4 HP to yourself and each adjacent ally.':'No wounded heroes here. Move beside one first.'},
    {choice:'rally',label:'Sing a rallying song',targets:ready,
      effect:ready.length?'Inspire up to two heroes anywhere on this board. They gain advantage on their next attack.':'Everyone is already inspired.'});
  return {question:'The lantern has one spark left. Shelter the wounded or rally the party?',options};
}

export function resolveDecision(game:GameState,hero:Actor,choice:Decision){
  const option=dilemma(game,hero)?.options.find(o=>o.choice===choice);
  if(!option?.targets.length||hero.movement<DECISION_COST)throw new Error('That choice is unavailable. Check the round, movement and targets.');
  hero.movement-=DECISION_COST;
  (game.decisions??=[]).push({scene:game.scene,choice,heroId:hero.id});
  const results=option.targets.map(a=>{
    if(choice==='escort'){a.potions++;return `${a.name} receives a potion`;}
    if(choice==='pursue'){a.exposed=true;if(!a.keeper)a.rooted=true;return option.effect;}
    if(choice==='rally'){a.inspired=true;return `${a.name} is inspired`;}
    const hp=Math.min(4,a.maxHp-a.hp);
    a.hp+=hp;
    return `${a.name} +${hp} HP`;
  });
  return `${hero.name} chooses “${option.label}”. ${results.join(', ')}`.replace(/([^.!?])$/,'$1.');
}
