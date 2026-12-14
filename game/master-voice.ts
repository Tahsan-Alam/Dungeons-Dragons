import type {NarratorProfile} from './creation.ts';
import type {Guise} from './creator-rolls.ts';

// The two speech models have different voice lists. Keep their casting,
// the delivery instructions and the browser fallback together.
export const MASTER_VOICES={
 'elder-man':{label:'Elder man',chapter:'ash',live:'stone',register:'low',pitch:.87,rate:.91,
  direction:'An older man with a low, weathered voice. A hint of gravel, measured pauses and clear, unhurried words.'},
 'elder-woman':{label:'Elder woman',chapter:'marin',live:'willow',register:'high',pitch:.94,rate:.91,
  direction:'An older woman with a rich, seasoned voice. Gentle grain, measured pauses and clear, unhurried words.'},
 'deep':{label:'Deep baritone',chapter:'cedar',live:'cedar',register:'low',pitch:.9,rate:.98,
  direction:'A resonant adult male baritone with grounded, even phrasing.'},
 'warm':{label:'Warm alto',chapter:'marin',live:'marin',register:'high',pitch:1,rate:.98,
  direction:'An adult woman with a warm, rounded lower register and a clear, expressive cadence.'},
 'light':{label:'Light tenor',chapter:'verse',live:'meridian',register:'low',pitch:1.05,rate:1.03,
  direction:'A youthful male tenor with a light, lively rhythm and crisp articulation.'},
 'bright':{label:'Bright soprano',chapter:'marin',live:'gleam',register:'high',pitch:1.1,rate:1.04,
  direction:'A youthful, bright female voice with airy, animated phrasing.'},
} as const;
export type MasterVoice=keyof typeof MASTER_VOICES;
export const isMasterVoice=(value:unknown):value is MasterVoice=>typeof value==='string'&&Object.hasOwn(MASTER_VOICES,value);

// Cast each built-in portrait once. A guide can be compassionate or severe
// without changing the identity of the speaker.
const portraits:Record<Guise,MasterVoice>={
 wizard:'elder-man',witch:'elder-woman',stargazer:'warm',elf:'light',
 druid:'warm',warden:'deep',sprite:'bright',fox:'light',
 pirate:'elder-man',queen:'warm',skull:'deep',oracle:'warm',
 jester:'light',fool:'light',clown:'bright',ringmaster:'deep',
};

/** Read cues from the same description used to paint the portrait. Never
 * put user-supplied directions into the speech model's instructions. */
export function castMaster(guise:Guise,prompt=''):MasterVoice{
 const fallback=portraits[guise];
 const words=prompt.toLowerCase().replace(/[-_\s]+/g,' ');
 const age=Number(words.match(/\b(\d{1,3}) years? old\b|\b(?:age|aged) (\d{1,3})\b/)?.slice(1).find(Boolean));
 if(/\b(?:baritone|bass voice)\b/.test(words))return 'deep';
 if(/\b(?:soprano|high pitched voice)\b/.test(words))return 'bright';
 if(/\btenor\b/.test(words))return 'light';
 if(/\balto\b/.test(words))return 'warm';
 const notOld=/\b(?:not|no|never) (?:an? )?(?:old|older|elderly)\b/.test(words);
 const elder=Number.isFinite(age)?age>=60:!notOld&&/\b(?:elder|elderly|old|older|aged|ancient|wizened|wrinkled|grandmother|grandfather|grandpa|grandma|(?:snow )?(?:white|gr[ae]y|silver) beard(?:ed)?)\b/.test(words);
 const young=Number.isFinite(age)?age<30:/\b(?:young|youthful|boy|girl|teenager)\b/.test(words);
 const man=/\b(?:man|guy|male|gentleman|boy|grandfather|grandpa|beard|bearded|he|his)\b/.test(words);
 const woman=/\b(?:woman|lady|female|girl|grandmother|grandma|she|her)\b/.test(words);
 const low=man!==woman?man:MASTER_VOICES[fallback].register==='low';
 if(young)return low?'light':'bright';
 if(elder)return low?'elder-man':'elder-woman';
 if(/\b(?:deep|booming|gruff|gravelly|low pitched)\b/.test(words))return woman?'warm':'deep';
 if(Number.isFinite(age)||notOld||low!==(MASTER_VOICES[fallback].register==='low'))return low?'deep':'warm';
 return fallback;
}

/** Old saves retain the original portrait, mood and often the painting brief. */
export function masterVoice(profile?:NarratorProfile|null,prompt=''){
 if(!profile?.disposition)return;
 return isMasterVoice(profile.voiceStyle)?profile.voiceStyle:profile.guise?castMaster(profile.guise,prompt):undefined;
}
