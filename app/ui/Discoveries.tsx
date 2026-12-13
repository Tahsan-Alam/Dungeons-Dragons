import {useState} from 'react';
import {Compass, Droplets, Footprints, Gem, Mountain, Shirt, Sprout, Sun, BrickWall} from 'lucide-react';
import type {Actor, Cell, GameAction, GameState} from '../../game/types.ts';
import {distance} from '../../game/board-map.ts';
import {hasLandmarks} from '../../game/tactics.ts';
import {routeStep} from '../../game/movement.ts';
import {RIDGE_BONUS,THORN_DAMAGE} from '../../game/terrain.ts';
import {threatsAt} from '../../game/keepers.ts';
import {landmark, LANDMARK, siteSpent, siteTargets, type Site} from '../../game/landmarks.ts';
import {canEquip, GEAR, RELICS} from '../../game/relics.ts';
import {chapterRune, inRuneRange, waystone, waystoneRoute} from '../../game/waystones.ts';
import {RuneChoices} from './Waystone';
import Modal from './Modal';
import './discoveries.css';

const icons={brooch:Gem,mantle:Shirt,boots:Footprints,well:Droplets,prism:Sun,briars:Sprout};
type Page='Runes'|'Landmark'|'Gear'|'Field';

export function discoveries(game:GameState,hero:Actor) {
 const stone=waystone(game);
 if(!stone||hero.bot)return;
 const site=landmark(game);
 const gear=canEquip(game,hero);
 const rune=!chapterRune(game,hero);
 const available=site&&!siteSpent(game);
 const field=game.tiles.filter(t=>t.terrain).sort((a,b)=>distance(hero,a)-distance(hero,b));
 const adjacent=field.some(t=>t.terrain==='cracked'&&distance(t,hero)===1);
 if(!gear&&!rune&&!available&&!field.length)return;
 const near=available&&distance(site,hero)<=1;
 const first:Page=gear?'Gear':adjacent?'Field':near||(!rune&&available)?'Landmark':rune?'Runes':'Field';
 return {stone,site,gear,rune,field,first,ready:gear||!!near||inRuneRange(game,hero)||(adjacent&&!hero.actionUsed)};
}
type Discoveries=NonNullable<ReturnType<typeof discoveries>>;

export function DiscoveryButton({items,myTurn,onClick}:{items:Discoveries;myTurn:boolean;onClick:()=>void}){
 const label=items.gear?'Gear':items.site?'Sites':'Runes';
 const hint=items.gear?'Choose a relic':items.site?'Explore the waystone and landmark':'Choose a rune at the waystone';
 return <button type="button" className="ph-action ws-trigger" aria-label={label+' · '+hint} aria-haspopup="dialog"
  data-ready={myTurn&&items.ready} data-tooltip={hint} onClick={onClick}>
  {items.gear?<Gem size={22} aria-hidden="true"/>:<Compass size={22} aria-hidden="true"/>}<span>{label}</span>
 </button>;
}

export function WornRelic({hero}:{hero:Actor}){
 if(!hero.relic)return null;
 const Icon=icons[hero.relic],item=GEAR[hero.relic];
 return <div className="worn-relic"><Icon size={23} aria-hidden="true"/><span><strong>{item.name}</strong> · {item.text}</span></div>;
}

type Actions={game:GameState;hero:Actor;canAct:boolean;onAction:(action:GameAction)=>void;onPreview:(cell:Cell)=>void};
function GearChoices({hero,canAct,onAction,available}:Actions&{available:boolean}){
 const intro=!available?'Defeat a foe on the chapter map to unlock a relic choice.':
  !canAct?'Choose on your turn.':hero.relic?'Wear one relic at a time. A new pick replaces your current relic.':'Choose one relic to wear. It stays with you between chapters.';
 return <div className="ws-body">
  <p className="ws-hint"><Gem aria-hidden="true"/>{intro}</p>
  {RELICS.map(id=>{
   const Icon=icons[id],worn=id===hero.relic;
   return <button type="button" key={id} className="ws-option" data-relic={id}
    disabled={!canAct||!available||worn} onClick={()=>onAction({type:'equip',relic:id})}>
    <Icon size={26} aria-hidden="true"/><span><b>{GEAR[id].name}{worn?' · Worn':''}</b>{GEAR[id].text}</span>
   </button>;
  })}
  <p>Each hero gets one free choice per chapter. Close this panel to decide later.</p>
 </div>;
}

function LandmarkChoices({game,hero,site,canAct,onPreview,onAction}:Actions&{site:Site}){
 const spent=siteSpent(game),near=distance(hero,site)<=1;
 const step=!spent&&canAct&&!near?waystoneRoute(game,hero,site):undefined;
 const targets=siteTargets(game,site);
 const Icon=icons[site.landmark],info=LANDMARK[site.landmark];
 const hint=spent?'Your party has used this landmark.':!canAct?'Wait for your turn.':near?
  targets.length?'Ready. Using this costs no action.':'No eligible targets nearby. Save it for later.':
  !hero.movement?'Move beside it on your next turn.':!step?'No clear route this turn.':
  distance(step,site)>1?'This landmark is more than one move away.':'Move on or beside it to activate it.';
 return <div className="ws-body">
  <div className="site-emblem" data-site={site.landmark}><Icon size={38} aria-hidden="true"/><strong>{info.name}</strong></div>
  <p>{info.text} The whole party shares one use this chapter.</p>
  {!spent&&<div className="site-targets"><b>In range now</b>
   {targets.length?targets.map(a=><span key={a.id}>{a.name}{site.landmark==='well'?` +${Math.min(4,a.maxHp-a.hp)} HP`:''}</span>):<span>None</span>}
  </div>}
  <p className="ws-hint">{hint}</p>
  {step&&<button type="button" className="button primary" onClick={()=>onPreview(step)}>Preview route</button>}
  {near&&!spent&&<button type="button" className="button primary" disabled={!canAct||!targets.length} onClick={()=>onAction({type:'activate',site:site.landmark})}>{info.action}</button>}
 </div>;
}

function FieldChoices({game,hero,canAct,onAction,onPreview,items}:Actions&{items:Discoveries}){
 return <div className="ws-body">
  <p>Choose a route to preview it. Your hero stays put until you confirm the move.</p>
  {items.field.map(tile=>{
   const wall=tile.terrain==='cracked',ridge=tile.terrain==='ridge';
   const Icon=wall?BrickWall:ridge?Mountain:Sprout;
   const at=(c:Cell)=>distance(c,tile)===(wall?1:0);
   const step=canAct&&!at(hero)&&routeStep(game,hero,at,c=>!threatsAt(game,c).length);
   const breakable=wall&&at(hero)&&canAct&&!hero.actionUsed;
   const text=wall?'Spend an action beside it or push a creature into it to open a path.':
    ridge?`+${RIDGE_BONUS} to hit from two or more tiles away. Applies to foes too.`:
    `Costs 2 movement to enter. A push through it deals ${THORN_DAMAGE} damage.`;
   return <button className="ws-option" data-rune={wall?'ember':ridge?'gale':'bloom'} key={tile.x+','+tile.y} type="button"
    disabled={!step&&!breakable} onClick={()=>{if(breakable)onAction({type:'break'});else if(step)onPreview(step.step);}}>
    <Icon size={26} aria-hidden="true"/><span><b>{wall?'Cracked obstacle':ridge?'High ground':'Thorns'}</b>{text}
     <small>Column {tile.x+1} · Row {tile.y+1} · {breakable?'Break through · 1 action':at(hero)?wall?'Beside you':'Standing here':step?`Preview route · ${step.cost} movement${step.reaches?'':' this turn'}`:'No route this turn'}</small></span>
   </button>;
  })}
 </div>;
}

export function DiscoveryDialog(props:Actions&{items:Discoveries;onClose:()=>void}){
 const {game,hero,items,onAction,onClose}=props;
 const [page,setPage]=useState(items.first);
 const pages:Page[]=[];
 if(items.rune)pages.push('Runes');
 if(items.site)pages.push('Landmark');
 if(items.field.length)pages.push('Field');
 if(hasLandmarks(game)&&(items.gear||!hero.outfitted?.includes(game.scene)))pages.push('Gear');
 const current=pages.includes(page)?page:items.first;
 return <Modal title={current==='Gear'?'Relics':current==='Field'?'Battlefield':current==='Landmark'?'Landmark':'Waystone'} className="ws-dialog" onClose={onClose}>
  {pages.length>1&&<div className="discovery-pages" role="group" aria-label="Chapter discoveries">
   {pages.map(p=><button key={p} type="button" aria-pressed={current===p} onClick={()=>setPage(p)}>{p}</button>)}
  </div>}
  {current==='Field'?<FieldChoices {...props}/>:current==='Gear'?<GearChoices {...props} available={items.gear}/>:
   current==='Landmark'&&items.site?<LandmarkChoices {...props} site={items.site}/>:
   <RuneChoices {...props} stone={items.stone} onChoose={rune=>onAction({type:'attune',rune})}/>}
 </Modal>;
}
