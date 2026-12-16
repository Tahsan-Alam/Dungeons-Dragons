import {suggestName} from './character-names.ts';
import {PLAYER_PROMPT_LIMIT} from './player-prompt.ts';
import {drawingFor,validPresentation,validSeed,type Presentation} from './hero-look.ts';
import {HERO_CLASSES,HERO_COLORS,type HeroClass} from './types.ts';
import {isPortraitId,parseHero,type HeroProfile,type CreationRequest,type NarratorProfile,type StoryBlueprint} from './creation.ts';
import {ownPortrait,parsePaintings,type OwnMode} from './own-paintings.ts';
import {PLAYS_AS,ROLE,type ClassName,type Role} from './presets.ts';

/**
 * Editable choices for hosts and guests. The drawing and painting settings are cosmetic.
 * The class sets every rule. Only a validated hero profile can enter a campaign.
 */
export interface OwnHeroInput {lookSeed?:number;presentation?:Presentation;name:string;heroClass:HeroClass;color:string;who:string;personality?:string[];mode?:OwnMode;paintDescription?:string;portrait?:string;paintings?:string[]}
export const OWN_HERO_DEFAULT:OwnHeroInput={lookSeed:0,name:'',heroClass:'ranger',color:HERO_COLORS[8],who:'',mode:'draw',paintings:[]};
export const freshOwnHero=(previous=''):OwnHeroInput=>({...OWN_HERO_DEFAULT,name:suggestName(previous)});

const CLASS_NAME=Object.fromEntries(Object.entries(PLAYS_AS).map(([name,heroClass])=>[heroClass,name])) as Record<HeroClass,ClassName>;
export const ownHeroClassName=(heroClass:HeroClass):ClassName=>CLASS_NAME[heroClass];
export const ownHeroRole=(heroClass:HeroClass):Role=>ROLE[CLASS_NAME[heroClass]];
/** Two traits per class, so a hero made in a moment still reads as a person in narration. */
const TRAITS:Record<HeroClass,[string,string]>={knight:['Brave','Steady'],guardian:['Loyal','Patient'],rogue:['Quick','Sly'],ranger:['Watchful','Quiet'],
 mage:['Curious','Bold'],cleric:['Kind','Stubborn'],bard:['Charming','Restless'],druid:['Calm','Wild']};
const clean=(text:string)=>text.replace(/[<>\u0000-\u001f\u007f]/g,'').replace(/\s+/g,' ').trim();

/** The hero profile for these choices, or null while the name is missing or anything fails validation. */
export function ownHero(input:OwnHeroInput):HeroProfile|null{
 const name=clean(input.name).slice(0,24);
 if(!name||!HERO_CLASSES.includes(input.heroClass))return null;
 const background=clean(input.who).slice(0,PLAYER_PROMPT_LIMIT)||`${name}, a ${ownHeroClassName(input.heroClass).toLowerCase()} the Lantern Marches haven’t heard of yet.`;
 return parseHero({name,background,...(input.lookSeed!==undefined?{look:drawingFor(input)}:{}),personality:input.personality??[...TRAITS[input.heroClass]],heroClass:input.heroClass,color:input.color,...(ownPortrait(input)?{portrait:ownPortrait(input)}:{})});
}

// A transferred seat has its approved appearance, but no local editor notes.
export function editableHero(h:HeroProfile):OwnHeroInput{
 const look=h.look;
 const notes=look?[look.hair&&look.hair+' hair',look.tint&&look.tint+' hair',look.skin&&look.skin+' skin',
  look.glasses===undefined?'':look.glasses?'glasses':'no glasses',
  look.freckles===undefined?'':look.freckles?'freckles':'no freckles',
  look.beard===undefined?'':look.beard?'beard':'no beard'].filter(Boolean).join(', '):'';
 return {name:h.name,heroClass:h.heroClass,color:h.color,who:h.background,personality:h.personality,
  lookSeed:look?.seed,presentation:look?.style,paintDescription:notes,mode:h.portrait?'paint':'draw',
  portrait:h.portrait,paintings:h.portrait?[h.portrait]:[]};
}

/** Request only the reviewed setting. No painting references, previous drafts, or voice history. */
export function heroIdeasRequest(story:StoryBlueprint,narrator:NarratorProfile,enabled:boolean,note=''):Omit<CreationRequest,'scope'|'requestId'>{
 const world={...story},speaker={...narrator};
 delete world.art;delete speaker.portrait;
 return {action:'heroes',enabled,prompt:note.trim().slice(0,PLAYER_PROMPT_LIMIT),message:'',traits:{},history:[],story:world,narrator:speaker};
}

/** A suggestion goes through the same editor as a handmade hero. Only a player can attach a painting. */
export function editHeroIdea(profile:HeroProfile,brief=''):OwnHeroInput{
 // Choose once when the suggestion is created. Subsequent name edits keep this drawing.
 const lookSeed=Array.from(profile.name).reduce((n,c)=>(Math.imul(n,31)+c.codePointAt(0)!)>>>0,0);
 return {lookSeed,...(brief.trim()?{paintDescription:brief.trim().slice(0,PLAYER_PROMPT_LIMIT)}:{}),name:profile.name,who:profile.background,heroClass:profile.heroClass,color:profile.color,personality:[...profile.personality],mode:'draw',paintings:[]};
}

/** Restores saved choices, falling back to the defaults for anything that is no longer valid. */
export function parseOwnHeroInput(raw:unknown):OwnHeroInput{
 const v=raw&&typeof raw==='object'?raw as Partial<OwnHeroInput>:{};
 const input:OwnHeroInput={
  ...(validSeed(v.lookSeed)?{lookSeed:v.lookSeed}:!v.name?{lookSeed:0}:{}),
  ...(validPresentation(v.presentation)?{presentation:v.presentation}:{}),
  name:typeof v.name==='string'?v.name.slice(0,24):'',who:typeof v.who==='string'?v.who.slice(0,PLAYER_PROMPT_LIMIT):'',
  heroClass:HERO_CLASSES.includes(v.heroClass as HeroClass)?v.heroClass!:OWN_HERO_DEFAULT.heroClass,
  color:HERO_COLORS.includes(String(v.color))?v.color!:OWN_HERO_DEFAULT.color,
  // Creations saved before the two modes kept a chosen painting: they open painted, with it in their list.
  mode:v.mode==='paint'||(v.mode===undefined&&isPortraitId(v.portrait))?'paint':'draw',paintings:parsePaintings([...(Array.isArray(v.paintings)?v.paintings:[]),v.portrait]),
  ...(typeof v.paintDescription==='string'?{paintDescription:v.paintDescription.slice(0,PLAYER_PROMPT_LIMIT)}:{}),
  ...(isPortraitId(v.portrait)?{portrait:v.portrait}:{}),
 };
 if(Array.isArray(v.personality)){
  const checked=ownHero({...input,personality:v.personality});
  if(checked)input.personality=checked.personality;
 }
 return input;
}
