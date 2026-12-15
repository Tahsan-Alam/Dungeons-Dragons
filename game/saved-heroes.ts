import {ownHero,parseOwnHeroInput,type OwnHeroInput} from './own-hero.ts';
import {ownPortrait} from './own-paintings.ts';

export const HERO_LIBRARY_KEY='painted-realms.heroes.v1';
export const HERO_LIMIT=48;

/** A saved hero is an editable copy. Never retain session data, image bytes or URLs. */
export function savedHeroes(raw:unknown):OwnHeroInput[]{
 if(!Array.isArray(raw))return [];
 const heroes:OwnHeroInput[]=[],seen=new Set<string>();
 for(const value of raw){
  const draft=parseOwnHeroInput(value);
  if(!ownHero(draft)||draft.mode==='paint'&&!ownPortrait(draft))continue;
  const key=JSON.stringify(draft);
  if(!seen.has(key)){heroes.push(draft);seen.add(key);}
  if(heroes.length===HERO_LIMIT)break;
 }
 return heroes;
}
export function readHeroes(){
 return savedHeroes(JSON.parse(localStorage.getItem(HERO_LIBRARY_KEY)??'[]'));
}
export function writeHeroes(heroes:OwnHeroInput[]){
 if(heroes.length)localStorage.setItem(HERO_LIBRARY_KEY,JSON.stringify(heroes));
 else localStorage.removeItem(HERO_LIBRARY_KEY);
}
