import {nameAfterCue,INSPIRATIONS} from './creator-rolls.ts';
import {chapterStructureRequests} from './chapter-requests.ts';
import {GAME_MASTER_PERSONALITIES,revealsGameMasterOrigin,type GameMasterPersonality} from './game-master.ts';
import {REALM_ENEMY_ART,type RealmChapter,type RealmEnemy} from './realm-encounters.ts';
import type {CreationRequest,StoryBlueprint} from './creation.ts';
import type {ChapterStructure,StructureRoom} from './structure-recipe.ts';
import type {Biome} from './types.ts';

// Each unprompted roll leads to a different board and a matching first
// encounter, even when two adventures share the same broad region.
const OPENINGS=[
 ['Hushbell Shrine','Belfry Moth','star-moth','Silent Peal','A bell swings overhead and every leaf holds still.','omen'],
 ['Courier’s Pier','Seal Thief','shell-bandit','Returned Post','A wax-sealed parcel washes up beside a supply of dry bandages.','relief'],
 ['Clockwork Observatory','Hourglass Sentinel','glass-eye','Missing Minute','A ring of starlight slices across the observatory floor.','hazard'],
 ['Cinder Market','Paper Drake','paper-golem','Ashfall','A paper bird shakes a cloud of hot sparks from its wings.','hazard'],
 ['The Shadow Wreck','Shadow Eel','mist-eel','Second Shadow','Your shadow climbs the broken mast and points inland.','omen'],
 ['The Locked Archive','Prism Imp','vault-imp','Glass Chime','The ringing key dissolves the ache in your limbs.','relief'],
 ['Echo Bridge','Mist Caller','mirewisp','Distant Voices','Voices rise from the river, calling each traveler by name.','omen'],
 ['Thirteenth Vault','Salt Knight','crab-knight','Salt Circle','Fresh tracks cut through a ring of stinging salt.','hazard'],
] as const;
const REGIONS = {
  woodland: {world: 'The Green Reach', foes: 'moss-goblin', places: ['The Woodland Approach', 'The Old Grove', 'The Forest Gateway']},
  ruins: {world: 'The Broken March', foes: 'clay-sentinel', places: ['The Fallen Approach', 'The Stone Crossing', 'The Archive Gateway']},
  coast: {world: 'The Tidal Reach', foes: 'shell-bandit', places: ['The Saltwind Approach', 'The Tideglass Crossing', 'The Harbour Gateway']},
} as const;
export const excludesStructures = (text: string) => /\b(?:no|without|remove|omit|skip)\s+(?:(?:any|all)\s+)?structures\b/i.test(text);
export const excludesOptionalStructures = (text: string) => /\b(?:no|without|remove|omit|skip)\s+(?:(?:any|all)\s+)?optional structures\b/i.test(text);
export const allowsOptionalStructures = (text: string) => /\b(?:allow|include|enable|add|bring back)\s+(?:(?:some|the)\s+)?optional structures\b/i.test(text);
const safeLine = (value: string) => value.replace(/[<>\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();

function biomeFrom(text: string): Biome | undefined {
  if (/\b(coast|harbou?r|sea|island|ocean|pirate|shore|tidal|port)\b/i.test(text)) return 'coast';
  if (/\b(forest|woodland|woods|grove|jungle|marsh|swamp)\b/i.test(text)) return 'woodland';
  if (/\b(ruin|ruins|desert|mountain|citadel|city|castle|volcano)\b/i.test(text)) return 'ruins';
}

/** Conservative shortcut for a single explicitly named foe. Never turn a
 * named player, friend or location into a monster. */
export function namedFoe(message:string){
 const cue=/\b(?:(?:enemy|foe|monster|creature|guardian)\s+(?:named|called)|(?:guarded by|hunted by|monsters?:|enemies:)\s+[^.,;!?]{1,60}?\b(?:named|called))\s+/i.exec(message);
 if(!cue||/\b(?:no|without|remove|omit)\s+(?:an?\s+)?$/i.test(message.slice(0,cue.index)))return;
  const rest=message.slice(cue.index+cue[0].length);
  if(/\b(?:called|named)\s+/i.test(rest))return;
  return nameAfterCue(rest);
}

function readEnemies(message: string, biome: Biome): RealmEnemy[] {
  const explicit=namedFoe(message);
  if(explicit){
    const spirit=/\b(?:spirit|wisp|elemental)\b/i.test(message);
    return [{name:explicit,art:spirit?'mirewisp':REGIONS[biome].foes,role:spirit?'ranged':'melee'}];
  }
  const requested = /\b(?:guarded by|patrolled by|hunted by|monsters?:|enemies:)\s+([^.!?;]+)/i.exec(message)?.[1]?.trim();
  const names = requested?.split(/,|\s+and\s+/i).map(name => name.replace(/^(?:a|an|the|some)\s+/i, '').trim().slice(0, 40)).filter(Boolean) ?? [];
  const unique = names.filter((name, index) => names.findIndex(other => other.toLowerCase() === name.toLowerCase()) === index);
  return unique.slice(0, 3).map(name => {
    const feature = name.replace(/\bwolves\b/gi,'wolf');
    const art = REALM_ENEMY_ART.find(candidate => new RegExp('\\b'+candidate.replaceAll('-', ' ')+'s?\\b', 'i').test(feature)) ?? (/\b(?:spirits?|wisps?|elementals?)\b/i.test(name)?'mirewisp':REGIONS[biome].foes);
    return {name, art, role: /archer|mage|wizard|wisp/i.test(name) ? 'ranged' : 'melee'};
  });
}

function requestedStructures(text: string, previous: ChapterStructure[], biome: Biome): ChapterStructure[] {
  const mapped = new Map(previous.map(item => [item.chapter, item]));
  for (const {chapter, rootDoors, roomCount} of chapterStructureRequests(text)) {
    const name = safeLine(/\b(?:structure|cave|tower|archive|dungeon|temple|crypt)\s+(?:named|called)\s+["“]?([^".,;\n”]+)/i.exec(text)?.[1] ?? '').slice(0, 48) || 'Chapter '+chapter+' refuge';
    const terrain: StructureRoom['terrain'] = biome === 'coast' ? 'cavern' : biome === 'woodland' ? 'timber' : 'stone';
    const entrance: StructureRoom['entrance'] = /\bcave\b/i.test(text) ? 'cave' : 'door';
    const rooms: StructureRoom[] = [{name: 'Entry Hall', description: 'A worn path leads in from the chapter board.', entrance, terrain, parent: -1, guarded: false}];
    const children = rootDoors?.count ?? (roomCount ?? 1) - 1;
    for (let i = 0; i < children; i++) rooms.push({
      name: 'Chamber '+(i + 1), description: 'A quiet chamber opens off the entry hall.',
      entrance: rootDoors?.kind ?? 'door', terrain, parent: 0, guarded: false,
    });
    mapped.set(chapter, {chapter, recipe: {name, rooms}});
  }
  return [...mapped.values()].sort((a, b) => a.chapter - b.chapter);
}

/** Offline understands a limited vocabulary. Keep the player's words in the reviewed premise. */
export function realmFixture(r: CreationRequest, personality: GameMasterPersonality): {story: StoryBlueprint; reply: string} {
  const previous = r.story;
  const premise = r.message || r.prompt;
  const brief = safeLine(premise.split(/(?<=[.!?])\s+/).filter(sentence=>!revealsGameMasterOrigin(sentence)).join(' '));
  const variant = !previous && r.roll!==undefined ? INSPIRATIONS[r.roll] : undefined;
  const biome = biomeFrom(brief) ?? previous?.biome ?? (variant ? (['woodland','coast','ruins'] as const)[r.roll!%3] : 'ruins');
  const region = REGIONS[biome];
  const opener=variant?OPENINGS[r.roll!]:undefined;
  const specific=brief.match(/\b(?:observatory|archives?|library|bazaar|market|shipwreck|cove|harbou?r|shrine|fortress|castle|bridge|cliffs?|vault|pier|waterfall|workshop|forest|glade|moonwell)\b/i)?.[0];
  const first=specific?'The '+specific[0].toUpperCase()+specific.slice(1).toLowerCase():biomeFrom(brief)?region.places[0]:opener?.[0]??region.places[0];
  const world = /\b(?:world|realm|city|island)\s+(?:named|called)\s+["“]?([^".,;”]+)/i.exec(brief)?.[1]?.trim().slice(0, 80)
    || previous?.world || region.world;
  const objective = 'Defeat the guardians, recover the lantern shards, and reach the final gateway.';
  const synopsis = previous ? (previous.synopsis.slice(0, 300)+' '+brief.slice(0, 300)).trim() : [brief.slice(0, variant?460:530),variant?.[1],objective].filter(Boolean).join(' ');
  const excludes = excludesStructures(brief);
  const encounters = new Map<number,RealmChapter>(previous?.encounters?.map(chapter => [chapter.chapter, chapter]));
  const chapter = Number(/\bchapter\s+([1-5])\b/i.exec(brief)?.[1] ?? 1);
  const enemies = readEnemies(brief, biome);
  const eventName = /\b(?:event|omen|hazard)\s*(?:named\s+|called\s+|:\s*)["“]?([^".,;”]+)/i.exec(brief)?.[1]?.trim().slice(0, 48);
  if(opener&&!brief&&!previous){
    const [,name,art,event,description,kind]=opener;
    encounters.set(1,{chapter:1,enemies:[{name,art,role:r.roll!%2?'melee':'ranged'}],event:{name:event,description,kind}});
  }
  if (enemies.length || eventName) encounters.set(chapter, {
    chapter, enemies: enemies.length ? enemies : encounters.get(chapter)?.enemies ?? [],
    event: eventName ? {name: eventName, description: eventName+' reaches the party on the road.', kind: /\b(storm|quake|hazard|flood)\b/i.test(eventName) ? 'hazard' : 'omen'} : encounters.get(chapter)?.event ?? null,
  });
  return {
    story: {title: (previous?.title || (variant ? variant[0]+' of '+world : 'The Road Through '+world)).slice(0, 80), world, biome,
      timeline: previous?.timeline || 'As the lantern light is fading', synopsis, locations: previous?.locations ?? [first,variant?.[2]??region.places[1],region.places[2]],
      structures: excludes ? [] : requestedStructures(r.message || r.prompt, previous?.structures ?? [], biome),
      encounters: [...encounters.values()].sort((a, b) => a.chapter - b.chapter),
      allowOptionalStructures: excludes || excludesOptionalStructures(brief) ? false : allowsOptionalStructures(brief) || (previous?.allowOptionalStructures ?? true)},
    reply: GAME_MASTER_PERSONALITIES[personality].opening,
  };
}
