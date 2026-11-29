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
