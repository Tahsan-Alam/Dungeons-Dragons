'use client';
import {GAME_MASTER_ART,GAME_MASTER_ART_DESCRIPTION,GAME_MASTER_NAME_LIMIT,normalizeGameMasterName,GAME_MASTER_PERSONALITIES,GAME_MASTER_TITLE,type GameMasterPersonality} from '../../game/game-master';
import './game-master-setup.css';

const CHOICES = Object.entries(GAME_MASTER_PERSONALITIES) as [GameMasterPersonality, (typeof GAME_MASTER_PERSONALITIES)[GameMasterPersonality]][];

export default function GameMasterStep({name,onNameChange,personality,onChange}:{name:string;onNameChange:(name:string)=>void;personality:GameMasterPersonality;onChange:(value:GameMasterPersonality)=>void}) {
 const choice=GAME_MASTER_PERSONALITIES[personality];
 const displayName=normalizeGameMasterName(name);
 const invalid=!!name.trim()&&!displayName;
 return <div className="gm-setup-step">
  <figure className="gm-setup-stage">
   <img className="gm-setup-art" src={GAME_MASTER_ART} alt={GAME_MASTER_ART_DESCRIPTION}/>
   <figcaption className="gm-setup-name"><strong>{displayName??GAME_MASTER_TITLE}</strong>{displayName&&displayName!==GAME_MASTER_TITLE?<span>{GAME_MASTER_TITLE}</span>:null}</figcaption>
  </figure>
  <div className="gm-setup-panel realm-panel">
   <div className="gm-setup-name-field">
    <label htmlFor="game-master-name">Game Master name <span>(optional)</span></label>
    <input id="game-master-name" autoComplete="off" maxLength={GAME_MASTER_NAME_LIMIT} value={name} onChange={event=>onNameChange(event.target.value)} aria-invalid={invalid||undefined} aria-describedby="game-master-name-help"/>
    <p id="game-master-name-help">{invalid?'Use a name up to 28 characters without angle brackets.':`Leave blank to use ${GAME_MASTER_TITLE}.`}</p>
   </div>
   <fieldset className="gm-setup-personalities">
    <legend>How should your Game Master guide you?</legend>
    <p>You decide what belongs in the world. Your Game Master’s personality shapes how you encounter it.</p>
    <div className="gm-setup-options">
     {CHOICES.map(([id,option])=><label className="realm-choice gm-setup-option" key={id}>
      <input type="radio" name="gm-setup-personality" value={id} checked={id===personality} onChange={()=>onChange(id)}/>
      <span><strong>{option.label}</strong><span>{option.description}</span></span>
     </label>)}
    </div>
   </fieldset>
   <blockquote className="gm-setup-sample" aria-live="polite">“{choice.greeting}”</blockquote>
  </div>
 </div>;
}
