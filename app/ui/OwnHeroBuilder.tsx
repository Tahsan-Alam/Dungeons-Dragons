'use client';
import type {ReactNode} from 'react';
import {PLAYER_PROMPT_LIMIT} from '../../game/player-prompt.ts';
import {HERO_CLASSES,HERO_COLORS,CLASS_INFO} from '../../game/types';
import {HERO_ART_RATIO,type HeroPreset} from '../../game/presets';
import type {HeroProfile} from '../../game/creation';
import CharacterName from './CharacterName';
import {freshOwnHero,ownHeroClassName,ownHeroRole,type OwnHeroInput} from '../../game/own-hero';
import {CUSTOM_FACE,customHeroArt} from './hero-figure';
import {usePaintedFigure,type PaintedFigure} from './painted-portrait';
import {PRESENTATIONS,drawingFor} from '../../game/hero-look';
import {Crown,Target,WandSparkles,HeartPulse,Shield,Footprints,Music2,Leaf,Shuffle} from 'lucide-react';
import PaintPanel,{ReuseArt,useImageAccess} from './PaintPanel';
import {addPainting,ownPortrait} from '../../game/own-paintings';

/** Where a hero figure stands on the hero stage (a percentage box; the board has its own placement in actor-art). */
export function stagePlacement(h:Pick<HeroPreset,'id'>){const w=380*HERO_ART_RATIO/600*100,top=(485-0.955*380)/560*100;return {width:w+'%',top:top+'%',left:(50-(h.id==='mira'?0.58:0.5)*w)+'%'};}

/** Your own hero, shaped like a roster hero so every setup screen, the board and the sheet can show them. */
export function ownHeroPreset(own:OwnHeroInput,profile:HeroProfile|null,painted?:PaintedFigure):HeroPreset{
 const name=profile?.name??(own.name.trim()||'Your own hero'),className=ownHeroClassName(own.heroClass);
 return {id:'own',name,short:name,className,subclass:'Your own hero',role:ownHeroRole(own.heroClass),epithet:'A hero of your own making.',
  intro:profile?.background??'',story:profile?.background??'',art:painted?.art??customHeroArt({name,heroClass:own.heroClass,color:own.color,look:profile?.look??(own.lookSeed!==undefined?drawingFor(own):undefined)}),face:painted?.face??CUSTOM_FACE,
  profile:profile??{name,background:'',personality:['Brave'],heroClass:own.heroClass,color:own.color}};
}

const CLASS_MARKS={knight:Crown,ranger:Target,mage:WandSparkles,cleric:HeartPulse,guardian:Shield,rogue:Footprints,bard:Music2,druid:Leaf};
const labels=['Masculine','No preference','Feminine'];

/** The same editor is used by the host, guests and heroes suggested by the storyteller. */
export default function OwnHeroBench({hero,own,setOwn,replaces,builtInOnly=false,generator,generating=false}:{generator?:ReactNode;generating?:boolean;hero:HeroPreset;own:OwnHeroInput;setOwn:(own:OwnHeroInput)=>void;replaces?:string;builtInOnly?:boolean}){
 const set=(patch:Partial<OwnHeroInput>)=>setOwn({...own,lookSeed:own.lookSeed??0,...patch});
 const access=useImageAccess(!builtInOnly),painting=own.mode==='paint',paintings=own.paintings??[],painted=usePaintedFigure(ownPortrait(own));
 const preference=PRESENTATIONS.indexOf(own.presentation??'any');
 const role=CLASS_INFO[own.heroClass];
 const reuseHint=painting?painted?'Generate again to apply changes to this portrait.':
  !own.paintDescription?.trim()?'Describe their appearance above to generate a portrait.':'Generate a new portrait from your description.':
  access?'Uses built-in art. Turn off for a new AI portrait.':'Uses built-in art. AI portraits are unavailable here.';
 return <div className="qs-bench" style={{['--own-colour' as string]:own.color}}>
  <section inert={generating} className="qs-bench-stage hero" aria-label={`${hero.name}, ${hero.className}`}>
   <img className="qs-bench-scene" src="/art/scenes/hero-stage.svg" alt=""/>
   <span className="qs-stage-figure" style={stagePlacement({id:'own'})} aria-hidden="true"><span className="qs-stage-shadow"/><img src={hero.art} alt=""/></span>
   <div className="hero-stage-caption">
    <span>{painted?'Painted portrait':painting?'Built-in preview':hero.className+' · '+hero.role}</span>
    {!painting?<button type="button" className="qs-own-chip" onClick={()=>set({lookSeed:((own.lookSeed??0)+1)>>>0})}><Shuffle size={15}/>Another look</button>:null}
   </div>
  </section>
  <div className="qs-bench-form">
   {replaces&&replaces!==own.name?<p className="qs-note">Saving replaces {replaces} in the story hero slot.</p>:null}
   <div className="hero-basics" inert={generating}>
    <CharacterName value={own.name} description={[own.paintDescription,own.who].filter(Boolean).join('\n')} onChange={name=>set({name})}/>
    <label className="qs-own-who"><span className="realm-eyebrow">{generator?'Describe your hero':'Appearance'}</span>
     <textarea data-quest-action={painting&&!own.portrait&&(own.paintDescription??'').trim().length<3?'':undefined} id="hero-brief" name="paint-description" value={own.paintDescription??''} maxLength={PLAYER_PROMPT_LIMIT} rows={2} placeholder={generator?"A runaway mage with braided red hair and round glasses…":"Braided red hair, freckles and round glasses…"} onChange={e=>set({paintDescription:e.target.value})}/></label>
    <div className="hero-presentation">
     <input aria-label="Appearance preference" aria-valuetext={labels[preference]} type="range" min={0} max={2} step={1} value={preference} onChange={e=>set({presentation:PRESENTATIONS[e.target.valueAsNumber]})}/>
     <div>{labels.map((label,i)=><button type="button" key={label} aria-pressed={preference===i} onClick={()=>set({presentation:PRESENTATIONS[i]})}>{label}</button>)}</div>
    </div>
    {!builtInOnly||painting||paintings.length?<ReuseArt reuse={!painting} onChange={reuse=>set({mode:reuse?'draw':'paint',portrait:undefined})} disabled={!access&&!paintings.length&&!painting} hint={builtInOnly?'Use built-in art or one of your saved portraits.':reuseHint}/>:null}
   </div>
   {generator}
   <div className="hero-details" inert={generating}>
    <label className="qs-own-who"><span className="realm-eyebrow">Who are they? <em>Optional</em></span>
     <textarea name="own-hero-who" value={own.who} maxLength={PLAYER_PROMPT_LIMIT} rows={2} placeholder="A tide caller who left home to find a lost sibling…" onChange={e=>set({who:e.target.value})}/></label>
    <fieldset className="qs-own-set"><legend className="realm-eyebrow">Play style</legend>
     <div className="qs-own-forms qs-own-classes" role="radiogroup" aria-label="Their class">{HERO_CLASSES.map(c=>{
      const Mark=CLASS_MARKS[c];
      return <button key={c} type="button" role="radio" aria-checked={own.heroClass===c} aria-label={ownHeroClassName(c)} data-tooltip={CLASS_INFO[c].description} className="realm-choice qs-own-form-pick" onClick={()=>set({heroClass:c})}>
       <Mark size={21} strokeWidth={1.7} aria-hidden="true"/><span>{ownHeroClassName(c)}</span></button>;
     })}</div>
     <p className="qs-own-class-note" aria-live="polite">{role.description} · <strong>{role.ability}</strong></p>
    </fieldset>
    {painting?<PaintPanel description={own.paintDescription??''} presentation={own.presentation} heroClass={own.heroClass}
      paintings={paintings} portrait={own.portrait} available={!!access} perDay={access?.imagesPerDay}
      onPainted={id=>set({portrait:id,paintings:addPainting(paintings,id)})} onChoose={portrait=>set({portrait})}/>
    :<fieldset className="qs-own-set"><legend className="realm-eyebrow">Accent colour</legend>
     <div className="qs-own-swatches" role="radiogroup" aria-label="Their colour">{HERO_COLORS.map(c=><button key={c} type="button" role="radio" aria-checked={own.color===c} aria-label={`Colour ${c}`} className="qs-own-swatch" style={{background:c}} onClick={()=>set({color:c})}/>)}</div>
    </fieldset>}
    {own.personality?<p className="qs-note"><strong>Manner</strong> · {own.personality.join(' · ')}</p>:null}
    {own.name||own.who||own.paintDescription||own.portrait||paintings.length?<button type="button" className="qs-link qs-own-reset" onClick={()=>setOwn({...freshOwnHero(own.name),paintings})}>Start a new hero</button>:null}
   </div>
  </div>
 </div>;
}
