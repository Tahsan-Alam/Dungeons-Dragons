import type {ChapterStructure, PassageKind} from './structure-recipe.ts';

const CHAPTER_WORDS = ['first', 'second', 'third', 'fourth', 'fifth'];
const NUMBERS = ['one', 'two', 'three', 'four', 'five'];
const CHAPTER_NUMBER = new RegExp(
  '\\b(?:chapter|ch)\\.?\\s*(?:#\\s*)?([1-5]|i{1,3}|iv|v|' + NUMBERS.join('|') + ')\\b'
  + '|\\b(' + CHAPTER_WORDS.join('|') + '|[1-5](?:st|nd|rd|th))\\s+chapter\\b', 'gi',
);
const STRUCTURE_WORDS = /\b(?:structures?|rooms?|doors?|trapdoors?|passages?|entrances?|workshops?|cellars?|caves?|vaults?|archives?|towers?|temples?|buildings?|castles?|forts?|houses?|inns?|libraries|library|dungeons?|interiors?|hideouts?|crypts?)\b/i;
const LEAVE_OUT = /\b(?:no|without|remove|omit|skip|drop)\s+(?:the\s+|any\s+)?(?:structures?|entrances?)\b/i;
const ROOT_DOORS = /\b(one|two|three|[1-3])\s+(?:(?:separate|distinct|different|nested|regular|ordinary)\s+)*(doors?|trapdoors?)\b/i;

// Count rooms only when a single chapter has an explicit total. "Two doors"
// describes branches, and "add two rooms" describes a change to a prior plan.
function requestedRoomCount(clause:string){
  const description=clause.replace(CHAPTER_NUMBER,'');
  if(/\b(?:at least|at most|up to|or more|additional|extra|another|add|remove|plus|except)\b/i.test(description))return;
  const counts=[...description.matchAll(/\b(one|two|three|four|[1-4])(?:[-‑]room|\s+rooms?)\b/gi)];
  if(counts.length===1)return Number(counts[0][1])||NUMBERS.indexOf(counts[0][1].toLowerCase())+1;
}

export interface ChapterRequest {
  chapter: number;
  roomCount?: number;
  rootDoors?: {kind: PassageKind; count: number};
}

function chapterNumber(word: string) {
  const numeral = Number.parseInt(word, 10);
  if (Number.isInteger(numeral)) return numeral;
  return Math.max(CHAPTER_WORDS.indexOf(word), NUMBERS.indexOf(word), ['i', 'ii', 'iii', 'iv', 'v'].indexOf(word)) + 1;
}

/** Spot explicit chapter anchors in player text. The narrator interprets the actual room recipe. */
export function chapterStructureRequests(text: string): ChapterRequest[] {
  const clauses = text.replace(/\bch\.(?=\s*\w)/gi, 'ch').split(/[.!?\r\n]+/);
  const chapters = new Map<number, ChapterRequest>();
  for (const [i, clause] of clauses.entries()) {
    if (LEAVE_OUT.test(clause) || /^(?:what|where|why|when|how|is|does|will)\b/i.test(clause.trim()) || !STRUCTURE_WORDS.test(clause)) continue;
    const matches = [...clause.matchAll(CHAPTER_NUMBER)];
    if (!matches.length) continue;
    const following = clauses.slice(i + 1, i + 3);
    const nextChapter = following.findIndex(part => [...part.matchAll(CHAPTER_NUMBER)].length > 0);
    const detail = [clause, ...following.slice(0, nextChapter < 0 ? following.length : nextChapter)].join(' ');
    // An explicit count of ordinary doors in the first room fixes the shape of its branches.
    const doors = matches.length === 1 && /\b(?:first room|room (?:one|1)|(?:inside|in) (?:the )?hall)\b/i.test(detail)
      ? detail.match(ROOT_DOORS) : null;
    const roomCount=matches.length===1?requestedRoomCount(clause):undefined;
    for (const match of matches) {
      const chapter = chapterNumber((match[1] ?? match[2]).toLowerCase());
      const earlier = chapters.get(chapter);
      chapters.set(chapter, {chapter, ...earlier, ...(roomCount ? {roomCount} : {}), ...(doors ? {rootDoors: {
        kind: doors[2].toLowerCase().startsWith('trapdoor') ? 'trapdoor' : 'door',
        count: Number(doors[1]) || NUMBERS.indexOf(doors[1].toLowerCase()) + 1,
      }} : {})});
    }
  }
  return [...chapters.values()];
}

export const mentionsStructure = (text: string) => STRUCTURE_WORDS.test(text);

/** Preserve reviewed recipes over unrelated edits. Explicit chapter anchors beat a moved proposal. */
export function reconcileChapterStructures(
  proposed: ChapterStructure[] | undefined,
  previous: ChapterStructure[] | undefined,
  requests: ChapterRequest[],
  revisesStructures: boolean,
): ChapterStructure[] | null {
  const established = new Map(previous?.map(item => [item.chapter, item]));
  if (!revisesStructures && previous?.length) return previous;
  const proposedByChapter = new Map(proposed?.map(item => [item.chapter, item]));
  const addressed = new Set(requests.map(request => request.chapter));
  const unmapped = (proposed ?? []).filter(item => !addressed.has(item.chapter) && !established.has(item.chapter));
  if (requests.length === 1 && !proposedByChapter.has(requests[0].chapter) && unmapped.length === 1) {
    const [item] = unmapped;
    proposedByChapter.delete(item.chapter);
    proposedByChapter.set(requests[0].chapter, {...item, chapter: requests[0].chapter});
  }
  for (const {chapter, rootDoors, roomCount} of requests) {
    const item = proposedByChapter.get(chapter);
    if (!item || (roomCount && item.recipe.rooms.length !== roomCount)) return null;
    if (rootDoors) {
      const branches = item.recipe.rooms.filter(room => room.parent === 0);
      if (branches.length !== rootDoors.count) return null;
      const rooms = item.recipe.rooms.map(room => room.parent === 0 ? {...room, entrance: rootDoors.kind} : room);
      proposedByChapter.set(chapter, {...item, recipe: {...item.recipe, rooms}});
    }
  }
  const merged = new Map([...established, ...proposedByChapter]);
  return [...merged.values()].sort((a, b) => a.chapter - b.chapter);
}
