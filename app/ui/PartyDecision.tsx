import {Footprints, HeartHandshake, Music, Shield} from 'lucide-react';
import {DECISION_COST,dilemma} from '../../game/decisions';
import type {Actor,Decision} from '../../game/types';
import Modal from './Modal';

const icons={escort:HeartHandshake,pursue:Footprints,shelter:Shield,rally:Music};
type Props={offer:NonNullable<ReturnType<typeof dilemma>>;hero:Actor;round:number;narrator:string;
 onClose:()=>void;onChoose:(choice:Decision)=>void};

export default function PartyDecision({offer,hero,round,narrator,onChoose,onClose}:Props){
 return <Modal title="A choice for the party" onClose={onClose} className="ws-dialog party-decision">
  <div className="ws-body">
   <span className="realm-eyebrow">{narrator} · {round===3?'Last chance':'Two rounds to decide'}</span>
   <blockquote>“{offer.question}”</blockquote>
   <p>{hero.name} decides for the party. Costs {DECISION_COST} movement and no action.</p>
   {offer.options.map(({choice,label,effect,targets},i)=>{
    const Icon=icons[choice];
    return <button type="button" key={choice} data-choice={choice} data-rune={i?'gale':'bloom'}
      disabled={!targets.length||hero.movement<DECISION_COST} className="ws-option" onClick={()=>onChoose(choice)}>
     <Icon aria-hidden="true" size={26}/><span><b>{label}</b>{effect}
      {(choice==='shelter'||choice==='rally')&&targets.length>0&&<small>{targets.map(a=>a.name).join(', ')}</small>}
     </span>
    </button>;
   })}
   <p className="ws-hint">{hero.movement<DECISION_COST?'Too little movement left. ':''}Expires {round===3?'this round':'next round'} or when the fight ends.</p>
   <button className="button paper" type="button" onClick={onClose}>Keep playing</button>
  </div>
 </Modal>;
}
