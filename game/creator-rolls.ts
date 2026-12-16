import type {HeroProfile,StoryBlueprint} from './creation.ts';
import type {GameMasterPersonality} from './game-master.ts';
import {hash} from './seed.ts';
import {HERO_CLASSES,HERO_COLORS} from './types.ts';

// The same keys identify bundled paintings and trusted performance cues. No model URLs or markup.
export const GUIDES = {
 jester: ['Pip','Juggling puns','A locked gate! Finally, something with a sense of boundaries.'],
 clown: ['Moxie','Exuberant','I brought a horn for emergencies. Being bored counts.'],
 ringmaster: ['Bumbles','Booming','Step right up! Our last heroes almost made it.'],
 fool: ['Finch','Quick-witted','I can promise a good story. A happy ending costs extra.'],
 wizard: ['Alden','Measured','Mind the ink. I’m still drawing the road you’re standing on.'],
 stargazer: ['Lyra','Lyrical','There’s a gap in the stars where your story ought to be.'],
 elf: ['Vael','Poetic','An old road remembers every footstep. Let’s give it a new one.'],
 witch: ['Hazel','Wry','Tea first, trouble second. That’s how we live to be old.'],
 druid: ['Rowan','Gentle','Give the trees a moment. They’ve been waiting to meet you.'],
 warden: ['Briar','Reassuring','Leave a mark on the trail. We’ll come home together.'],
 fox: ['Russet','Playful','Follow my tail. If it vanishes, try looking under the fence.'],
 sprite: ['Moss','Bubbly','Oh, good! Someone tall enough to see over the ferns.'],
 skull: ['Hollow','Whispering','A word of advice from the other side. Keep moving.'],
 queen: ['Vesper','Imperious','The crown is heavy. Choose what you carry with greater care.'],
 pirate: ['Flint','Gruff','Keep one eye on the horizon. I can spare no more than that.'],
 oracle: ['Veil','Cryptic','I see two paths. Your first choice will erase one.'],
} as const;
export type Guise=keyof typeof GUIDES;
export const GUISES=Object.keys(GUIDES) as Guise[];
export function isGuise(value:unknown):value is Guise{return typeof value==='string'&&Object.hasOwn(GUIDES,value);}
// The short temperament is flavor. Only the validated disposition affects rules.
export function isTemperament(value:unknown):value is string{
 return typeof value==='string'&&value.length<=40&&/^[\p{L}][\p{L}\p{M}'’-]*(?:,? [\p{L}][\p{L}\p{M}'’-]*){0,3}$/u.test(value);
}
const temperaments:Record<Guise,string>={
 wizard:'Quietly curious',stargazer:'Dreamy and distant',elf:'Gracefully aloof',witch:'Wry and watchful',
 druid:'Gentle and wise',warden:'Fiercely protective',fox:'Clever and kind',sprite:'Endlessly enthusiastic',
 skull:'Hauntingly calm',queen:'Proud and unyielding',pirate:'Gruff and daring',oracle:'Cryptic and solemn',
 jester:'Cheerfully sarcastic',clown:'Gleefully chaotic',ringmaster:'Bold and theatrical',fool:'Quick with jokes',
};
export function guideTemperament(guise:Guise,prompt:string){
 const traits=prompt.toLowerCase().match(/\b(?:sarcastic|cynical|cheeky|curious|funny|grumpy|shy|gentle|warm|anxious|nervous|cheerful|stern|stoic|playful|silly|dramatic|mysterious|serious|patient|kind|calm|chaotic|wise|brave|witty|eccentric|sassy|quiet|bold|optimistic|gloomy|fierce|reckless|dry|sharp-tongued)\b/g);
 if(!traits)return temperaments[guise];
 const phrase=[...new Set(traits)].slice(0,2).join(' and ');
 return phrase[0].toUpperCase()+phrase.slice(1);
}
export type MasterDesign={name:string;temperament?:string;disposition:GameMasterPersonality;guise:Guise};
export const GUIDE_GROUPS:Record<GameMasterPersonality,Guise[]>={
 steady:['wizard','stargazer','elf','witch'],compassionate:['druid','warden','fox','sprite'],
 severe:['skull','queen','pirate','oracle'],mischievous:['jester','clown','ringmaster','fool'],
};
const moods=Object.keys(GUIDE_GROUPS) as GameMasterPersonality[];
const cues:[RegExp,GameMasterPersonality][]=[
 [/clown|funny|jester|fool|silly|joke|prank|annoying|chaos|sarcastic|playful|mischievous|comed/i,'mischievous'],
 [/stern|scary|cruel|grim|evil|severe|dark|skull|pirate|queen|haunt/i,'severe'],
 [/kind|gentle|caring|sweet|compassion|forest|fox|druid|sprite|warm/i,'compassionate'],
 [/wise|wizard|steady|calm|witch|mage|quiet|star/i,'steady'],
];
export function pickGuise(mood:GameMasterPersonality,seed:number,previous?:Guise){
 const choices=GUIDE_GROUPS[mood].filter(id=>id!==previous);
 return choices[seed%choices.length];
}
export function rollMaster(name:string,prompt:string,roll:number,chosen?:GameMasterPersonality,previous?:Guise):MasterDesign{
 const clue=prompt+' '+name, seed=hash(clue)+roll;
 const match=cues.find(([pattern])=>pattern.test(clue))?.[1];
 const exact=GUISES.find(id=>new RegExp('\\b'+id+'\\b','i').test(clue));
 const disposition=chosen??match??moods[seed%moods.length];
 const pool=GUIDE_GROUPS[match??disposition];
 // Cycle through the matching set before repeating a face, including for an explicit clown.
 const index=previous?pool.indexOf(previous):-1;
 const guise=index>=0?pool[(index+1)%pool.length]:exact??pool[seed%pool.length];
 return {name:name.trim()||GUIDES[guise][0],disposition,guise,temperament:guideTemperament(guise,prompt)};
}

// Vary an actual story beat, even for an identical brief. Edits keep the approved premise.
export const INSPIRATIONS=[
 ['The Silent Bell','Every bell rings at once, except the one above a freshly opened door.','The Bell House'],
 ['The Last Courier','A breathless courier hands you a sealed letter in your own handwriting.','The Courier’s Rest'],
 ['The Missing Hour','The clocks skip an hour. A stranger insists you spent it together.','The Crooked Clock'],
 ['A Trail of Ash','A paper bird lands in your palm and unfolds into a half-burned map.','The Ash Market'],
 ['Borrowed Shadows','At dawn, a second shadow appears at your heels. It points the other way.','The Sunless Bridge'],
 ['The Glass Key','A glass key hums in your pocket as the nearest doorway vanishes.','The Glassworks'],
 ['Voices in the Mist','Through the mist, someone calls your name in a voice you thought lost.','The Shrouded Crossing'],
 ['Thirteen Footprints','Thirteen silver footprints cross the road and end at a circle of salt.','The Salt Circle'],
] as const;
export function nextRoll(previous?:number){
 if(previous===undefined)return Math.floor(Math.random()*INSPIRATIONS.length);
 return (previous+1)%INSPIRATIONS.length;
}
const hooks=[
 'I owe a debt to a vanished mapmaker.', 'I carry the final letter of a fallen friend.',
 'I stole a prophecy and now it’s coming true.', 'My sister left a trail only I can read.',
 'My shadow disappeared three nights ago.', 'I keep a key that opens the wrong doors.',
 'I recognise the song behind the fog.', 'I’m tracking a thief who leaves silver footprints.',
];
/** Only pin an unambiguous name in a character brief. Let the writer interpret
 * references to other people, places and pets. */
export function characterName(brief:string){
 const cue=/\b(?:called|named|name is)\s+/i.exec(brief);
 if(!cue||/\b(?:called|named|name is)\s+/i.test(brief.slice(cue.index+cue[0].length)))return;
 const before=brief.slice(0,cue.index).trim();
 if(before&&!/\b(?:hero|character|master|storyteller|spirit|clown|mage|rogue|cleric|bard|knight|guardian|druid|ranger|wizard|warrior|elf|dwarf|healer|their|his|her|my)$/i.test(before))return;
 return nameAfterCue(brief.slice(cue.index+cue[0].length));
}
export function nameAfterCue(rest:string){
 const quoted=/^["“]([^"”<>]{1,28})["”]/u.exec(rest);
 if(quoted)return quoted[1].trim();
 const name=rest.split(/[.,;:!?]|\s+(?:with|who|from|in|and|wearing|is|has|that|but|whose|to)\b/i,1)[0].trim();
 if(!/^[\p{L}][\p{L}’'-]*(?:\s+[\p{L}][\p{L}’'-]*){0,3}$/u.test(name))return;
 return name?.trim().replace(/\s+/g,' ');
}

export function rollHero(prompt:string,roll:number,story?:StoryBlueprint):HeroProfile{
 const clue=prompt.replace(/[<>\u0000-\u001f\u007f]/g,' ').trim();
 const seed=hash(clue)+roll;
 const heroClass=HERO_CLASSES.find(id=>new RegExp('\\b'+id+'\\b','i').test(clue))
  ??(/wizard|sorcer/i.test(clue)?'mage':/thief|assassin/i.test(clue)?'rogue':/healer/i.test(clue)?'cleric':HERO_CLASSES[seed%HERO_CLASSES.length]);
 const given=characterName(clue);
 const name=given?.slice(0,24)??(/^[A-Z][a-z]{1,23}$/.test(clue)&&!HERO_CLASSES.some(c=>c===clue.toLowerCase())?clue:undefined)??['Maren','Rook','Kestrel','Orris','Tamsin','Lark','Rue','Bram'][seed%8];
 const background=[clue!==name&&clue&&clue.slice(0,108).replace(/([^.?!])$/,'$1.'),hooks[roll],story&&'My trail leads to '+story.locations[0]+'.'].filter(Boolean).join(' ').slice(0,240);
 return {name,heroClass,color:HERO_COLORS[seed%HERO_COLORS.length],background,personality:[['Bold','Wry','Patient','Curious'][seed%4],['Loyal','Quiet','Restless','Daring'][roll%4]]};
}
