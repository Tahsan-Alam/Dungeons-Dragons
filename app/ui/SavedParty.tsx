import type {SavedAdventure,SavedHero} from '../../game/library';
import {rosterHero} from '../../game/party';
import {HEROES,HERO_ART_RATIO} from '../../game/presets';
import {PresenceMark} from './Presence';
import {Portrait} from './RealmKit';
import {CUSTOM_FACE,customHeroArt} from './hero-figure';
import {usePaintedFigure} from './painted-portrait';
import {questParty} from './quest-library';

// The cover, small portrait and party list must all use the same saved likeness.
function useSavedFigure(member:SavedHero){
 const painting=usePaintedFigure(member.portrait);
 const preset=member.custom?undefined:member.heroId?HEROES.find(h=>h.id===member.heroId):rosterHero(member);
 return painting??preset??{art:customHeroArt(member),face:CUSTOM_FACE};
}

export function SavedFace({member}:{member:SavedHero}){
 const figure=useSavedFigure(member);
 return <span className="recent-face" title={member.name+' · '+(member.you?'You':member.bot?'Bot':member.presence??'Player')}>
  <Portrait art={figure.art} face={figure.face} ratio={HERO_ART_RATIO} width={32} height={32} scale={1.6}/>
  <PresenceMark status={member.bot?'Bot':member.presence}/>
 </span>;
}

export function PartyFaces({game}:{game:SavedAdventure}){
 return <span className="recent-party" aria-hidden="true">{questParty(game).slice(0,3).map((member,i)=><SavedFace key={i} member={member}/>)}</span>;
}

function CoverHero({member,mark}:{member:SavedHero;mark:boolean}){
 const figure=useSavedFigure(member);
 return <span className="cover-hero">
  <img src={figure.art} alt="" draggable={false}/>
  {mark?<span className="cover-you">You</span>:null}
 </span>;
}

export function CoverParty({game}:{game:SavedAdventure}){
 const party=questParty(game);
 return <span className="cover-party" data-size={Math.min(party.length,5)}>
  {party.slice(0,5).map((member,i)=><CoverHero key={i} member={member} mark={i===0&&party.length>1}/>)}
  {party.length>5?<span className="cover-more">+{party.length-5}</span>:null}
  {party.length>3?<span className="cover-more compact">+{party.length-3}</span>:null}
 </span>;
}
