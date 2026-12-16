import {Backpack,BookOpen} from 'lucide-react';
import {useEffect,useState,type ReactNode} from 'react';
import {storyGoal} from '../../game/campaign';
import {BOON,TECHNIQUE} from '../../game/tactics';
import {CLASS_INFO,type Actor,type GameState} from '../../game/types';
import {Icon} from './Art';
import {WornRelic} from './Discoveries';
import {RuneHistory} from './Waystone';
import Modal from './Modal';
import {chestReceipt,packSnapshot,recovery,type HeroAction,type ActionId} from './field-kit';

const pages={Abilities:BookOpen,Pack:Backpack};
export type KitPage=keyof typeof pages;

export function KitButtons({open}:{open:(page:KitPage)=>void}){
 return <div className="ph-kit-buttons">
  {(Object.keys(pages) as KitPage[]).map(page=>{
   const Glyph=pages[page];
   return <button type="button" key={page} aria-haspopup="dialog" onClick={()=>open(page)}
    data-tooltip={page==='Pack'?'Inventory, lantern shards and recovery':'All actions, uses and recharge times'}>
    <Glyph size={19} aria-hidden="true"/>{page}
   </button>;
  })}
 </div>;
}

type Props={
 game:GameState;hero:Actor;actions:HeroAction[];page:KitPage;onPage:(page:KitPage|null)=>void;
 locked:boolean;choose:(id:ActionId)=>void;discover?:()=>void;receipt?:string;children?:ReactNode;
};

export function FieldKit({game,hero,actions,page,onPage,choose,locked,discover,receipt,children}:Props){
 const down=recovery(game,hero);
 const potion=actions.find(action=>action.id==='potion')!;
 const light=game.tactics&&(game.lantern??0)<90?game.lantern??0:null;
 const abilities=page==='Abilities';
 return <Modal className="field-kit" title={hero.name+' · '+CLASS_INFO[hero.heroClass].name} onClose={()=>onPage(null)}>
  <div className="kit-body">
   <div className="kit-switch" role="group" aria-label="Hero reference">
    <button type="button" aria-pressed={abilities} onClick={()=>onPage('Abilities')}><BookOpen size={18} aria-hidden="true"/>Abilities</button>
    <button type="button" aria-pressed={!abilities} onClick={()=>onPage('Pack')}><Backpack size={18} aria-hidden="true"/>Pack</button>
   </div>
   {abilities?<section aria-label="Abilities">
    <p className="kit-intro">Move and take one action per turn. {game.tactics?'Free techniques don’t spend that action.':''}</p>
    {actions.map(action=>{
     const reason=action.reason||(locked?'Resolving turn':null);
     const instant=action.id==='guard'||action.id==='potion'||(action.id==='technique'&&TECHNIQUE[hero.heroClass].target==='none');
     return <div className="kit-row" key={action.id}>
      <Icon name={action.icon} size={22}/>
      <div><strong>{action.name}{action.count&&<b>{action.count}</b>}</strong>
       <small>{action.cost}</small><p>{action.detail}</p>
      </div>
      {reason?<span className="kit-reason">{reason}</span>:
       <button type="button" className="kit-use" aria-label={`${instant?'Use':'Select'} ${action.name}`} onClick={()=>choose(action.id)}>{instant?'Use':'Select'}</button>}
     </div>;
    })}
   </section>:<section aria-label="Inventory">
    {receipt&&<p className="kit-receipt">Last chest · {receipt}</p>}
    <div className="kit-row">
     <Icon name="potion" size={23}/><div><strong>Healing potions <b>{potion.count}</b></strong><p>{potion.detail} Costs one action.</p></div>
     {potion.reason||locked?<span className="kit-reason">{potion.reason||'Resolving turn'}</span>:
      <button type="button" className="kit-use" onClick={()=>choose('potion')}>Drink</button>}
    </div>
    <div className="kit-row"><Icon name="lantern" size={23}/><div><strong>Party shards <b>{game.relics}/{storyGoal(game)}</b></strong>
     <p>Shared by the party. Open a chapter’s chest to light its gateway.</p>
     {light!==null&&<small>Lantern light · {light} left</small>}
    </div></div>
    <div className="kit-row"><Icon name="heart" size={23}/><div><strong>{down.status}</strong><p>{down.detail}</p></div></div>
    <div className="kit-gear">
     <h3>Gear and gifts</h3>
     <WornRelic hero={hero}/><RuneHistory game={game} hero={hero}/>
     {hero.boons?.map((id,i)=><p key={i}><strong>{BOON[id].name}</strong> · {BOON[id].text}</p>)}
     {!hero.relic&&!hero.runes?.length&&!hero.boons?.length&&<p>No relics, runes or gifts yet.</p>}
     {discover&&<button type="button" className="kit-use" onClick={discover}>Explore discoveries</button>}
    </div>
    {children}
   </section>}
  </div>
 </Modal>;
}

/** Remember the last personal receipt in Pack after its transient announcement expires. */
export function useChestLoot(game:GameState,hero:Actor|undefined,hidden:boolean){
 const snapshot=hero&&packSnapshot(game,hero);
 const [previous,setPrevious]=useState(snapshot);
 const [last,setLast]=useState<string>();
 const [visible,setVisible]=useState<string>();
 if(previous?.sequence!==snapshot?.sequence||previous?.hero!==snapshot?.hero){
  setPrevious(snapshot);
  const receipt=previous&&snapshot&&chestReceipt(previous,snapshot);
  if(receipt){setLast(receipt);setVisible(receipt)}
 }
 useEffect(()=>{
  if(!visible||hidden)return;
  const timer=setTimeout(()=>setVisible(undefined),6000);
  return ()=>clearTimeout(timer);
 },[visible,hidden]);
 return {last,visible};
}
