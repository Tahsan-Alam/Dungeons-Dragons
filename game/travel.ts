import {connectedCells} from './board-map.ts';
import {boardKey, boardName} from './structure-board.ts';
import type {Actor, Cell, GameState} from './types.ts';

type BoardFields = Pick<GameState, 'tiles' | 'scene' | 'sceneName' | 'structure' | 'objective' | 'exit' | 'chest' | 'realmEventScene' | 'goal'>;
export interface SavedBoard extends BoardFields { enemies: Actor[]; }
export interface TravelState {
  /** Board fields on GameState describe the active board. Park the others here. */
  boards: Record<string, SavedBoard>;
  furthestScene: number;
}

export const locationOf = (actor: Actor) => actor.location ?? '0:-1';

export function localActors(game: GameState): Actor[] {
  if (!game.travel) return game.actors;
  const key = boardKey(game);
  return game.actors.filter(actor => actor.enemy || locationOf(actor) === key);
}

export function allActors(game: GameState): Actor[] {
  return game.travel ? [...game.actors, ...Object.values(game.travel.boards).flatMap(board => board.enemies)] : game.actors;
}

export function snapshotBoard(game: GameState): SavedBoard {
  const {tiles, scene, sceneName, structure, objective, exit, chest, realmEventScene, goal} = game;
  return {tiles, scene, sceneName, ...(structure && {structure}), ...(goal && {goal}), objective, exit, chest,
    ...(realmEventScene !== undefined && {realmEventScene}), enemies: game.actors.filter(actor => actor.enemy)};
}

export function viewBoard(game: GameState, key: string): GameState {
  if (!game.travel || key === boardKey(game)) return game;
  const board = game.travel.boards[key];
  if (!board) return game;
  const {enemies, ...fields} = board;
  const boards = {...game.travel.boards, [boardKey(game)]: snapshotBoard(game)};
  delete boards[key];
  return {...game, structure: undefined, realmEventScene: undefined, goal: undefined, ...fields,
    actors: [...game.actors.filter(actor => !actor.enemy), ...enemies], travel: {...game.travel, boards}};
}

export function playerBoard(game: GameState, playerId: string): GameState {
  const hero = game.actors.find(actor => actor.playerId === playerId);
  return hero ? viewBoard(game, locationOf(hero)) : game;
}

export function actorBoardName(game: GameState, actor: Actor): string {
  return boardName(viewBoard(game, locationOf(actor)));
}

export function switchBoard(game: GameState, key: string) {
  if (!game.travel || key === boardKey(game)) return;
  const view = viewBoard(game, key);
  if (view === game) throw new Error('That area is unavailable.');
  Object.assign(game, view);
  // Keep live state and serialized replay frames structurally identical.
  if (!game.structure) delete game.structure;
  if (game.realmEventScene === undefined) delete game.realmEventScene;
  if (game.goal === undefined) delete game.goal;
}

export function placeTravelers(game: GameState, travelers: Actor[], arrival: Cell) {
  const occupied = new Set(localActors(game).filter(actor => !actor.defeated).map(actor => `${actor.x},${actor.y}`));
  const cells = connectedCells(game, arrival).filter(cell => !occupied.has(`${cell.x},${cell.y}`));
  for (const [index, actor] of travelers.entries()) {
    const cell = cells[index];
    if (!cell) throw new Error('There is no space to enter this area.');
    Object.assign(actor, cell);
    moveToBoard(game, actor);
  }
}

export function moveToBoard(game: GameState, actor: Actor) {
  const key = boardKey(game);
  if (key === '0:-1') delete actor.location;
  else actor.location = key;
}
