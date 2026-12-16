import {PLAYER_PROMPT_LIMIT} from './player-prompt.ts';
import {isGuise,isTemperament,type Guise} from './creator-rolls.ts';
import {normalizeGameMasterName,isGameMasterPersonality,type GameMasterPersonality} from './game-master.ts';
import {isPortraitId} from './creation.ts';
import {isMasterVoice,type MasterVoice} from './master-voice.ts';

export const GUIDE_LIMIT=48;
export const GUIDE_KEY='painted-realms.guides.v1';
export type SavedGuide={name:string;temperament?:string;guise:Guise;personality:GameMasterPersonality;prompt:string;sample?:string;portrait?:string;masterVoice?:MasterVoice};
export type GuideEntry=SavedGuide&{id:string};

/** Store a validated recipe, never image bytes, a URL, or an entire quest. */
export function parseGuides(data:unknown):GuideEntry[]{
 if(!Array.isArray(data))return [];
 const guides:GuideEntry[]=[];
 for(const raw of data){
  if(!raw||typeof raw!=='object')continue;
  const {id,guise,personality,prompt,sample,portrait}=raw;
  const name=normalizeGameMasterName(raw.name);
  if(!name||!isGuise(guise)||!isGameMasterPersonality(personality)||typeof id!=='string'||!/^[-\w]{1,64}$/.test(id)||guides.some(g=>g.id===id))continue;
  guides.push({id,name,guise,personality,...(isTemperament(raw.temperament)?{temperament:raw.temperament}:{}),prompt:typeof prompt==='string'?Array.from(prompt).slice(0,PLAYER_PROMPT_LIMIT).join(''):'',
   sample:typeof sample==='string'?sample.slice(0,180):undefined,portrait:isPortraitId(portrait)?portrait:undefined,
   ...(isMasterVoice(raw.masterVoice)?{masterVoice:raw.masterVoice}:{})});
  if(guides.length===GUIDE_LIMIT)break;
 }
 return guides;
}
export function rememberGuide(guides:GuideEntry[],guide:SavedGuide){
 const existing=guides.find(g=>g.name===guide.name&&g.guise===guide.guise&&g.personality===guide.personality&&g.temperament===guide.temperament&&g.portrait===guide.portrait&&g.prompt===guide.prompt&&g.sample===guide.sample);
 if(!existing&&guides.length>=GUIDE_LIMIT)return null;
 const updated=existing&&existing.masterVoice===guide.masterVoice?existing:{...guide,id:existing?.id??crypto.randomUUID()};
 return [updated,...guides.filter(g=>g!==existing)];
}
export function readGuides(){return parseGuides(JSON.parse(localStorage.getItem(GUIDE_KEY)??'[]'));}
export function writeGuides(guides:GuideEntry[]){
 if(guides.length)localStorage.setItem(GUIDE_KEY,JSON.stringify(guides));
 else localStorage.removeItem(GUIDE_KEY);
}
