import {isMasterVoice,MASTER_VOICES} from '../../game/master-voice.ts';

/* The device's voice for the narrator (free, on every device): choose the most natural English voice the device has,
   give each Game Master personality its own pace and pitch, and turn table text into lines that read well aloud. */

/** The part of SpeechSynthesisVoice the choice reads, so it can be tested without a browser. */
export interface DeviceVoice {name:string;lang:string;localService?:boolean;default?:boolean}
export interface Delivery {rate:number;pitch:number;/** A lower or higher voice suits this personality when the device offers both. */register:'low'|'high'|'any'}

/** Each personality's delivery; the player's speed setting multiplies the rate. */
export const DELIVERY:Record<string,Delivery>={
 steady:{rate:.98,pitch:.95,register:'low'},
 compassionate:{rate:.93,pitch:1.04,register:'high'},
 severe:{rate:1,pitch:.84,register:'low'},
 mischievous:{rate:1.05,pitch:1.08,register:'high'},
};
const STORYTELLER:Delivery={rate:.97,pitch:.97,register:'any'};
export const deliveryFor=(key?:string|null):Delivery=>isMasterVoice(key)?MASTER_VOICES[key]:key&&DELIVERY[key]||STORYTELLER;

// Neural and online voices sound far more natural than the older system voices.
const NATURAL=/natural|neural|online|enhanced|premium|siri/i;
const GOOD=/google (uk|us) english|samantha|daniel|karen|moira|serena|arthur|aria|jenny|guy|sonia|ryan|libby|emma|ava|andrew|brian|christopher|eric|michelle|steffan|thomas|natasha|william/i;
const DATED=/david|zira|mark|hazel|george|susan|espeak|robot|compact|novelty|whisper|bells|bubbles|cellos|zarvox|trinoids|albert|bad news|good news|jester|organ|superstar|wobble/i;
const LOW=/guy|ryan|daniel|arthur|andrew|brian|christopher|eric|steffan|thomas|william|davis|tony|roger|david|mark|george|\bmale\b/i;
const HIGH=/aria|jenny|sonia|libby|emma|ava|michelle|natasha|samantha|serena|karen|moira|zira|hazel|susan|female/i;

/** Higher is better. Non-English voices score below every English one. */
export function scoreVoice(voice:DeviceVoice,register:Delivery['register']='any'):number{
 const english=/^en([-_]|$)/i.test(voice.lang);
 let score=english?100:0;
 if(NATURAL.test(voice.name))score+=50;
 if(GOOD.test(voice.name))score+=25;
 if(DATED.test(voice.name))score-=40;
 if(/^en[-_](GB|IE|AU|NZ)/i.test(voice.lang))score+=4;   // a storyteller's lilt
 if(register==='low'&&LOW.test(voice.name)||register==='high'&&HIGH.test(voice.name))score+=12;
 if(voice.default)score+=1;
 return score;
}

/** English voices, best first, for the settings list (at most `limit`). */
export function rankVoices<T extends DeviceVoice>(voices:readonly T[],register:Delivery['register']='any',limit=8):T[]{
 return voices.filter(v=>/^en([-_]|$)/i.test(v.lang)).sort((a,b)=>scoreVoice(b,register)-scoreVoice(a,register)||a.name.localeCompare(b.name)).slice(0,limit);
}

/** The player's chosen voice if the device still has it, otherwise the best for this personality. */
export function pickVoice<T extends DeviceVoice>(voices:readonly T[],personality?:string|null,chosen=''):T|undefined{
 if(chosen){const named=voices.find(v=>v.name===chosen);if(named)return named;}
 const register=deliveryFor(personality).register;
 const ranked=rankVoices(voices,register,voices.length);
 if(isMasterVoice(personality)){
  const wanted=register==='low'?LOW:HIGH;
  return ranked.find(v=>wanted.test(v.name))??ranked[0];
 }
 return ranked[0];
}

/** Table text made for the ear: no dice notation in brackets, no abbreviations, gentle pauses instead of dashes. */
export function forListening(text:string):string{
 return text
  .replace(/\s*\((?:d20|roll|natural)[^)]*\)/gi,'')
  .replace(/\b(\d+)d(\d+)\b/g,(_,n,d)=>`${n==='1'?'a':n} ${d}-sided ${n==='1'?'die':'dice'}`)
  .replace(/\bHP\b/g,'health').replace(/\bAC\b/g,'armour')
  .replace(/\s*[—–]\s*/g,', ').replace(/\s*·\s*/g,'. ')
  .replace(/[“”"]/g,'').replace(/…/g,'...')
  .replace(/\s+/g,' ').trim();
}

/** Short spoken pieces, split at sentence ends (long utterances are cut off by some browsers). */
export function speechChunks(text:string,limit=220):string[]{
 const sentences=forListening(text).match(/[^.!?]+(?:[.!?]+|$)/g)?.map(s=>s.trim()).filter(Boolean)??[];
 const chunks:string[]=[];
 for(const sentence of sentences){
  const last=chunks.at(-1);
  if(last&&last.length+sentence.length+1<=limit)chunks[chunks.length-1]=`${last} ${sentence}`;
  else if(sentence.length<=limit)chunks.push(sentence);
  else{let rest=sentence;while(rest.length>limit){const cut=rest.lastIndexOf(',',limit)>40?rest.lastIndexOf(',',limit)+1:rest.lastIndexOf(' ',limit);chunks.push(rest.slice(0,cut).trim());rest=rest.slice(cut).trim();}if(rest)chunks.push(rest);}
 }
 return chunks;
}

/** Utterances for one line, ready for speechSynthesis.speak, in order. */
export function narratorUtterances(text:string,options:{personality?:string|null;voices:readonly SpeechSynthesisVoice[];chosen?:string;rate:number;volume:number}):SpeechSynthesisUtterance[]{
 const delivery=deliveryFor(options.personality),voice=pickVoice(options.voices,options.personality,options.chosen);
 return speechChunks(text).map(piece=>{
  const line=new SpeechSynthesisUtterance(piece);
  if(voice){line.voice=voice;line.lang=voice.lang;}
  line.rate=Math.min(2,Math.max(.5,options.rate*delivery.rate));line.pitch=delivery.pitch;line.volume=options.volume;
  return line;
 });
}

/** The device's voices, read once they have loaded (they often arrive after the page). */
let cached:SpeechSynthesisVoice[]=[];let key='';
export function deviceVoices():SpeechSynthesisVoice[]{
 if(typeof window==='undefined'||!('speechSynthesis'in window))return cached;
 const list=window.speechSynthesis.getVoices(),next=list.map(v=>v.name).join('|');
 if(next!==key){key=next;cached=list;}
 return cached;
}
export function subscribeVoices(change:()=>void){
 if(typeof window==='undefined'||!('speechSynthesis'in window))return()=>{};
 window.speechSynthesis.addEventListener('voiceschanged',change);
 return()=>window.speechSynthesis.removeEventListener('voiceschanged',change);
}

/** A short name for the settings list: “Microsoft Aria Online (Natural) - English (United States)” becomes “Aria (Natural)”. */
export function voiceLabel(voice:DeviceVoice):string{
 const name=voice.name.replace(/^(Microsoft|Google|Apple)\s+/i,'').replace(/\s+Online\b/i,'').replace(/\s*[-–]\s*English.*$/i,'').trim();
 return (name||voice.name).slice(0,28);
}
