export const PASSAGE_KINDS = ['door', 'trapdoor', 'cave', 'secret'] as const;
export const ROOM_TERRAINS = ['stone', 'cavern', 'timber'] as const;
export const MAX_STRUCTURE_ROOMS = 4;

export type PassageKind = typeof PASSAGE_KINDS[number];
export type RoomTerrain = typeof ROOM_TERRAINS[number];

export interface StructureRoom {
  name: string;
  description: string;
  entrance: PassageKind;
  terrain: RoomTerrain;
  /** Room zero opens onto the chapter. Every other room opens from an earlier room. */
  parent: number;
  guarded: boolean;
}

export interface StructureRecipe {
  name: string;
  rooms: StructureRoom[];
}

export interface ChapterStructure {
  /** Chapter numbers shown to players start at one. */
  chapter: number;
  recipe: StructureRecipe;
}

export interface StructurePlan {
  chapters: (StructureRecipe | null)[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const cleanText = (value: unknown, limit: number): value is string => typeof value === 'string'
  && !!value.trim() && value.length <= limit && !/[<>\u0000-\u001f\u007f]/.test(value);

/** Recipes describe connected spaces and curated traits. Only the engine places them on a board. */
export function parseStructureRecipe(value: unknown): StructureRecipe | null {
  if (!isRecord(value) || Object.keys(value).length !== 2 || !cleanText(value.name, 48)
    || !Array.isArray(value.rooms) || !value.rooms.length || value.rooms.length > MAX_STRUCTURE_ROOMS) return null;
  const rooms: StructureRoom[] = [];
  for (const candidate of value.rooms) {
    if (!isRecord(candidate) || Object.keys(candidate).length !== 6) return null;
    const {name, description, entrance, terrain, parent, guarded} = candidate;
    if (!cleanText(name, 48) || !cleanText(description, 200)
      || !PASSAGE_KINDS.includes(entrance as PassageKind) || !ROOM_TERRAINS.includes(terrain as RoomTerrain)
      || typeof guarded !== 'boolean' || typeof parent !== 'number' || !Number.isInteger(parent)
      || (rooms.length === 0 ? parent !== -1 : parent < 0 || parent >= rooms.length)) return null;
    if (rooms.some(room => room.name.toLowerCase() === name.trim().toLowerCase())) return null;
    rooms.push({name: name.trim(), description: description.trim(), entrance: entrance as PassageKind, terrain: terrain as RoomTerrain, parent, guarded});
  }
  return {name: value.name.trim(), rooms};
}

const objectSchema = (properties: Record<string, unknown>) => ({
  type: 'object', properties, required: Object.keys(properties), additionalProperties: false,
});
// The same bound the validator checks, as a pattern: the model is held to it, so one long name cannot discard a whole draft.
const plainText = (maxLength: number) => ({type: 'string', minLength: 1, maxLength, pattern: `^[^<>\\u0000-\\u001f\\u007f]{1,${maxLength}}$`});
export const structureRecipeSchema = objectSchema({
  name: plainText(48),
  rooms: {type: 'array', minItems: 1, maxItems: MAX_STRUCTURE_ROOMS, items: objectSchema({
    name: plainText(48), description: plainText(200),
    entrance: {type: 'string', enum: PASSAGE_KINDS}, terrain: {type: 'string', enum: ROOM_TERRAINS},
    parent: {type: 'integer', enum: [-1, 0, 1, 2]}, guarded: {type: 'boolean'},
  })},
});
export const chapterStructuresSchema = {
  type: 'array', maxItems: 5, items: objectSchema({
    chapter: {type: 'integer', enum: [1, 2, 3, 4, 5]}, recipe: structureRecipeSchema,
  }),
};

export function parseChapterStructures(value: unknown): ChapterStructure[] | null {
  if (!Array.isArray(value) || value.length > 5) return null;
  const structures: ChapterStructure[] = [];
  for (const item of value) {
    if (!isRecord(item) || Object.keys(item).length !== 2 || typeof item.chapter !== 'number'
      || !Number.isInteger(item.chapter) || item.chapter < 1 || item.chapter > 5
      || structures.some(structure => structure.chapter === item.chapter)) return null;
    const recipe = parseStructureRecipe(item.recipe);
    if (!recipe) return null;
    structures.push({chapter: item.chapter, recipe});
  }
  return structures.sort((a, b) => a.chapter - b.chapter);
}

export function parseStructurePlan(value: unknown, count: number): StructurePlan | null {
  if (!isRecord(value) || Object.keys(value).length !== 1 || !Array.isArray(value.chapters) || value.chapters.length !== count) return null;
  const chapters: StructurePlan['chapters'] = [];
  for (const draft of value.chapters) {
    const recipe = draft === null ? null : parseStructureRecipe(draft);
    if (draft !== null && !recipe) return null;
    chapters.push(recipe);
  }
  return {chapters};
}
