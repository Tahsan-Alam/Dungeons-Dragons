'use client';
import {NUKVAH_ART,NUKVAH_ART_DESCRIPTION,NUKVAH_NAME,NUKVAH_PERSONALITIES,NUKVAH_TITLE,type NukvahPersonality} from '../../game/nukvah';
import './nukvah.css';

const CHOICES = Object.entries(NUKVAH_PERSONALITIES) as [NukvahPersonality, (typeof NUKVAH_PERSONALITIES)[NukvahPersonality]][];

export default function NukvahStep({personality,onChange}:{personality:NukvahPersonality;onChange:(value:NukvahPersonality)=>void}) {
 const choice=NUKVAH_PERSONALITIES[personality];
 return <div className="nukvah-step">
  <figure className="nukvah-stage">
   <img className="nukvah-art" src={NUKVAH_ART} alt={NUKVAH_ART_DESCRIPTION}/>
   <figcaption className="nukvah-name"><strong>{NUKVAH_NAME}</strong><span>{NUKVAH_TITLE}</span></figcaption>
  </figure>
  <div className="nukvah-panel realm-panel">
   <fieldset className="nukvah-personalities">
    <legend>How should Nukvah guide you?</legend>
    <p>You decide what belongs in the world. Nukvah’s personality shapes how you encounter it.</p>
    <div className="nukvah-options">
     {CHOICES.map(([id,option])=><label className="realm-choice nukvah-option" key={id}>
      <input type="radio" name="nukvah-personality" value={id} checked={id===personality} onChange={()=>onChange(id)}/>
      <span><strong>{option.label}</strong><span>{option.description}</span></span>
     </label>)}
    </div>
   </fieldset>
   <blockquote className="nukvah-sample" aria-live="polite">“{choice.greeting}”</blockquote>
  </div>
 </div>;
}
