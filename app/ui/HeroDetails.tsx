'use client';
import type {ReactNode} from 'react';
import {CLASS_INFO,type Actor,type GameState} from '../../game/types';
import {BOON,TECHNIQUE} from '../../game/tactics';
import {COVER,coverFrom} from '../../game/teamwork';
import {heroDrawing} from './actor-art';
import {usePaintedTick} from './painted-portrait';
import {healthLevel} from './readability';
import {powerText} from './attack-roll';
import Modal from './Modal';
import {RuneHistory} from './Waystone';
import {WornRelic} from './Discoveries';

type Props={game:GameState;hero:Actor;mine:boolean;onClose:()=>void;children?:ReactNode};

export default function HeroDetails({game,hero,mine,onClose,children}:Props){
 usePaintedTick();
 const drawing=heroDrawing(hero),info=CLASS_INFO[hero.heroClass];
 const profile=hero.customHero??(mine&&hero.playerId&&game.story?.campaign.characters[0]?.id===hero.playerId?game.options.creation?.hero:undefined);
 const preset=profile&&drawing.preset?.profile.background!==profile.background?undefined:drawing.preset;
 const traits=(profile??preset?.profile)?.personality;
 const technique=game.tactics?TECHNIQUE[hero.heroClass]:null;
 const cover=coverFrom(game,hero);
 const guard=game.actors.find(a=>a.id===hero.guardedBy&&a.hp>0&&!a.defeated&&Math.abs(a.x-hero.x)+Math.abs(a.y-hero.y)===1);
 const effects=[hero.defeated?'Defeated':hero.hp<=0?'Down':null,hero.guarding&&'Guarding',cover&&`Cover from ${cover.name} · +${COVER} AC`,guard&&`Protected by ${guard.name}`,hero.inspired&&'Inspired · advantage on the next attack',hero.rooted&&'Rooted · no movement next turn'].filter(Boolean);
 return <Modal title={hero.name} onClose={onClose} wide className="hero-details">
  <div className="hs">
   <div className="hs-art"><img src={drawing.art} alt=""/></div>
   <div className="hs-info">
    <span className="realm-eyebrow">{preset?`${preset.className} · ${preset.subclass}`:info.name}{hero.bot?' · companion':mine?' · you':''}</span>
    <p className="hs-epithet">{preset?.epithet??info.description}</p>
    <div className="hs-hp"><span>Health</span><span className={`ph-bar health-${healthLevel(hero.hp,hero.maxHp)}`}><span style={{width:`${Math.max(0,hero.hp/hero.maxHp)*100}%`}}/></span><b>{hero.hp}/{hero.maxHp}</b></div>
    {effects.length?<p className="hs-effects">{effects.join(' · ')}</p>:null}
    <dl className="hs-stats">
     <div><dt>Armour</dt><dd>{hero.ac+(cover?COVER:0)}</dd></div><div><dt>Speed</dt><dd>{hero.speed} tiles</dd></div><div><dt>Initiative</dt><dd>{hero.initiative}</dd></div>
     <div><dt>Potions</dt><dd>{hero.potions}</dd></div><div><dt>Power uses</dt><dd>{hero.abilityUses}</dd></div><div><dt>Reach</dt><dd>{info.range} {info.range===1?'tile':'tiles'}</dd></div>
    </dl>
    <p className="hs-ability"><strong>{info.ability}</strong> · {hero.abilityUses} {hero.abilityUses===1?'use':'uses'} left. {powerText[hero.heroClass]}</p>
    {technique?<p className="hs-ability"><strong>{technique.name}</strong> · {hero.techniqueUsed?'Used this chapter.':'Free once per chapter.'} {technique.text}</p>:null}
    <WornRelic hero={hero}/>
    <RuneHistory game={game} hero={hero}/>
    {hero.boons?.map((id,i)=><p className="hs-ability" key={i}><strong>{BOON[id].name}</strong> · {BOON[id].text}</p>)}
    {traits?.length?<p className="hs-traits">{traits.join(' · ')}</p>:null}
    {profile||preset?<p className="hs-intro">{profile?.background??preset?.intro}</p>:null}
    {children}
   </div>
  </div>
 </Modal>;
}
