'use client';
import {Dices,WandSparkles} from 'lucide-react';
import {suggestName} from '../../game/character-names';
import {GAME_MASTER_NAME_LIMIT} from '../../game/game-master';

type Props={value:string;description:string;onChange:(value:string)=>void;master?:boolean;placeholder?:string;disabled?:boolean;invalid?:boolean};
export default function CharacterName({value,description,onChange,master,placeholder,disabled,invalid}:Props){
 const id=master?'game-master-name':'own-hero-name';
 const limit=master?GAME_MASTER_NAME_LIMIT:24;
 return <div className="character-name">
  <label htmlFor={id} className={master?undefined:'realm-eyebrow'}>{master?<>Name <small>(optional)</small></>:'Hero name'}</label>
  <div className="name-actions">
   <button type="button" className="qs-link" disabled={disabled} onClick={()=>onChange(suggestName(value))}><Dices size={16}/>Random</button>
   <button type="button" className="qs-link" disabled={disabled||!description.trim()}
    title={master?'Use the Game Master description':'Use appearance and backstory'}
    onClick={()=>onChange(suggestName(value,description,limit))}><WandSparkles size={15}/>From description</button>
  </div>
  <div className={master?undefined:'qs-own-name'}>
   <input data-quest-action={invalid||!master&&!value.trim()?'':undefined} id={id} name={id} autoComplete="off" spellCheck={false} maxLength={limit} value={value} placeholder={placeholder??'Name your hero'}
    disabled={disabled} aria-invalid={invalid||undefined} onChange={event=>onChange(event.target.value)}/>
  </div>
 </div>;
}
