import {cellKey, connectedCells, distance, generateTerrain, sealPockets} from './board-map.ts';
import {hash, random} from './seed.ts';
import {structureFixture} from './structure-fixtures.ts';
import type {Actor, Biome, Cell, GameState, Tile} from './types.ts';
import type {PassageKind, StructurePlan, StructureRecipe} from './structure-recipe.ts';

const CHAPTER = -1;
export const PREVIOUS_CHAPTER = -2;
export const CHAPTER_ENTRY = {x: 2, y: 7};
const RETURN = CHAPTER_ENTRY;
// These squares are in the shared generator's connected clearings.
const CHILD_SLOTS = [{x: 17, y: 4}, {x: 17, y: 10}, {x: 10, y: 6}];
const PASSAGE_NAMES: Record<PassageKind, string> = {door: 'Door', trapdoor: 'Trapdoor', cave: 'Cave entrance', secret: 'Secret passage'};

interface ChapterBoard {
  tiles: Tile[];
  enemies: Actor[];
  objective: string;
  turnOrder: string[];
}

export interface StructureBoard {
  plan?: StructurePlan;
  site: {recipe: StructureRecipe; at: Cell} | null;
  room: number;
  clearedRooms: number[];
  chapter?: ChapterBoard;
}

export interface Passage {
  id: number;
  at: Cell;
  kind: PassageKind;
  label: string;
}

export function currentRoom(game: GameState) {
  const structure = game.structure;
  return structure?.site?.recipe.rooms[structure.room];
}

export function boardName(game: GameState) {
  return currentRoom(game)?.name ?? game.sceneName;
}

export function boardKey(game: GameState) {
  return `${game.scene}:${game.structure?.room ?? CHAPTER}`;
}

export function boardBiome(game: GameState): Biome {
  const room = currentRoom(game);
  return room ? room.terrain === 'cavern' ? 'coast' : 'ruins' : game.options.biome;
}

export function chapterStructureRecipe(game: GameState): StructureRecipe | null {
  const required = game.options.creation?.story.structures?.find(item => item.chapter === game.scene + 1);
  if (required) return required.recipe;
  if (game.options.creation?.story.allowOptionalStructures === false) return null;
  const plan = game.structure?.plan;
  return plan ? plan.chapters[game.scene] ?? null : structureFixture(game.options.seed, game.options.biome, game.scene);
}

export function installChapterStructure(game: GameState, recipe: StructureRecipe | null) {
  const structure = game.structure;
  if (!structure || structure.room !== CHAPTER) return;
  structure.site = null;
  structure.clearedRooms = [];
  if (!recipe) return;
  const occupied = new Set([game.chest, game.exit, ...game.actors].map(p => cellKey(p.x, p.y)));
  const reachable = connectedCells(game, RETURN).filter(p => !occupied.has(cellKey(p.x, p.y)));
  const central = reachable.filter(p => p.x >= 6 && p.x <= 15 && p.y >= 4 && p.y <= 10)
    .sort((a, b) => distance(a, {x: 8, y: 8}) - distance(b, {x: 8, y: 8}));
  const candidates = central.length ? central : reachable;
  const at = candidates[hash(`${game.options.seed}|entrance|${game.scene}`) % Math.min(8, candidates.length)];
  if (at) structure.site = {recipe: structuredClone(recipe), at};
}

function childPassages(recipe: StructureRecipe, room: number): Passage[] {
  return recipe.rooms.flatMap((child, id) => child.parent === room ? [{id, kind: child.entrance, label: `${PASSAGE_NAMES[child.entrance]} to ${child.name}`}] : [])
    .map((child, i) => ({...child, at: CHILD_SLOTS[i]}));
}

export function passagesFor(game: GameState): Passage[] {
  const structure = game.structure;
  const room = currentRoom(game);
  if (!room) {
    const passages: Passage[] = [];
    if (structure?.site) {
      const {recipe, at} = structure.site;
      passages.push({id: 0, at, kind: recipe.rooms[0].entrance, label: `${PASSAGE_NAMES[recipe.rooms[0].entrance]} to ${recipe.name}`});
    }
    if (game.scene > 0) passages.push({id: PREVIOUS_CHAPTER, at: CHAPTER_ENTRY, kind: 'door', label: `Return to chapter ${game.scene}`});
    return passages;
  }
  const {recipe} = structure!.site!;
  const parent = room.parent === CHAPTER ? game.sceneName : recipe.rooms[room.parent].name;
  return [{id: room.parent, at: RETURN, kind: room.entrance, label: `Return to ${parent}`}, ...childPassages(recipe, structure!.room)];
}

export function structureArrival(game: GameState, previous: number): Cell {
  const room = currentRoom(game);
  if (!room) return game.structure!.site!.at;
  return passagesFor(game).find(p => p.id === previous)?.at ?? RETURN;
}

export function prepareRoom(game: GameState, roomId: number): GameState {
  const structure = {...game.structure!, room: roomId};
  delete structure.chapter;
  const room = structure.site!.recipe.rooms[roomId];
  const seed = hash(`${game.options.seed}|room|${game.scene}|${roomId}`);
  const state = {rng: seed};
  const board = {...game, structure, actors: [], objective: 'Explore the rooms or return through the passage.'};
  const biome = boardBiome(board);
  board.tiles = generateTerrain(board.width, board.height, biome, seed % 3 - 1, () => random(state), room.terrain);
  sealPockets(board, biome, RETURN);
  return board;
}

/** Players keep their identities, turn, and resources. Only positions and the active board change. */
export function visitPassage(game: GameState, actor: Actor, passage: Passage) {
  const structure = game.structure!;
  const site = structure.site!;
  const previous = structure.room;
  const heroes = game.actors.filter(a => !a.enemy);
  if (previous === CHAPTER) {
    structure.chapter = {tiles: game.tiles, enemies: game.actors.filter(a => a.enemy), objective: game.objective, turnOrder: game.turnOrder};
  }
  structure.room = passage.id;
  const room = currentRoom(game);
  let arrival = RETURN;
  if (room) {
    const seed = hash(`${game.options.seed}|room|${game.scene}|${structure.room}`);
    const state = {rng: seed}, biome = boardBiome(game);
    game.tiles = generateTerrain(game.width, game.height, biome, seed % 3 - 1, () => random(state), room.terrain);
    sealPockets(game, biome, RETURN);
    game.actors = heroes;
    game.turnOrder = game.turnOrder.filter(id => heroes.some(hero => hero.id === id));
    game.objective = 'Explore the rooms or return through the passage.';
    if (site.recipe.rooms[previous]?.parent === structure.room) {
      arrival = childPassages(site.recipe, structure.room).find(next => next.id === previous)!.at;
    }
  } else {
    const chapter = structure.chapter!;
    game.tiles = chapter.tiles;
    game.actors = [...heroes, ...chapter.enemies];
    game.turnOrder = chapter.turnOrder;
    game.objective = chapter.objective;
    arrival = site.at;
    delete structure.chapter;
  }
  const exits = passagesFor(game).map(p => p.at);
  const cells = connectedCells(game, arrival).filter(p => exits.every(exit => distance(p, exit) > 1));
  const followers = heroes.filter(hero => hero.id !== actor.id);
  [actor, ...followers].forEach((hero, i) => {
    const cell = i === 0 ? arrival : cells[i - 1];
    hero.x = cell.x;
    hero.y = cell.y;
  });
}
