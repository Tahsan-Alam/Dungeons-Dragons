import type {Biome, Cell, GameState, Tile} from './types.ts';
import type {RoomTerrain} from './structure-recipe.ts';

export const cellKey = (x: number, y: number) => `${x},${y}`;
export const neighbors = (x: number, y: number) => [{ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }];
export const distance = (a: Cell, b: Cell) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

type BoardMap = Pick<GameState, 'tiles' | 'width' | 'height'>;

/** Walls block ranged attacks; water and low decoration do not. */
export function hasLineOfSight(game: BoardMap, a: Cell, b: Cell) {
  let x = a.x, y = a.y;
  const dx = Math.abs(b.x - x), dy = Math.abs(b.y - y), sx = x < b.x ? 1 : -1, sy = y < b.y ? 1 : -1;
  let error = dx - dy;
  while (x !== b.x || y !== b.y) {
    const twice = 2 * error;
    if (twice > -dy) { error -= dy; x += sx; }
    if (twice < dx) { error += dx; y += sy; }
    if (game.tiles[y * game.width + x]?.kind === 'wall') return false;
  }
  return true;
}

export function walkable({tiles, width, height}: BoardMap, x: number, y: number) {
  const tile = tiles[y * width + x];
  return x >= 0 && y >= 0 && x < width && y < height && !!tile && tile.kind !== 'wall' && tile.kind !== 'water';
}

export function connectedCells(board: BoardMap, origin: Cell): Cell[] {
  if (!walkable(board, origin.x, origin.y)) return [];
  const cells = [origin], visited = new Set([cellKey(origin.x, origin.y)]);
  for (const cell of cells) {
    for (const next of neighbors(cell.x, cell.y)) {
      const key = cellKey(next.x, next.y);
      if (!visited.has(key) && walkable(board, next.x, next.y)) {
        visited.add(key);
        cells.push(next);
      }
    }
  }
  return cells;
}

export function generateTerrain(width: number, height: number, biome: Biome, bend: number, random: () => number, room?: RoomTerrain): Tile[] {
  const tiles: Tile[] = [];
  const floor = room === 'stone' ? 'flagstone' : room === 'timber' ? 'deck' : 'vault';
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const border = x === 0 || y === 0 || x === width - 1 || y === height - 1;
    const centerY = 7 + (x > 6 && x < 14 ? bend : 0);
    const road = Math.abs(y - centerY) <= 1;
    const clearing = (x <= 5 && y >= 3 && y <= 11) || (x >= 13 && y >= 3 && y <= 11) || (x >= 8 && x <= 11 && y >= 4 && y <= 10);
    const tile: Tile = { x, y, kind: border ? 'wall' : road ? 'path' : 'grass' };
    if (border) tile.decoration = biome === 'woodland' ? 'tree' : biome === 'ruins' ? 'ruin' : 'rock';
    else if (!road && !clearing && random() < 0.4) {
      tile.kind = biome === 'coast' && random() < 0.7 ? 'water' : 'wall';
      if (tile.kind === 'wall') tile.decoration = biome === 'woodland' ? 'tree' : biome === 'ruins' ? 'ruin' : 'rock';
    } else if (!road && random() < 0.13) tile.decoration = biome === 'woodland' ? (random() < 0.5 ? 'flower' : 'mushroom') : 'rock';
    if (room && (tile.kind === 'path' || tile.kind === 'grass') && !tile.decoration) tile.decoration = floor;
    tiles.push(tile);
  }
  return tiles;
}

/** Seal off decorative pockets outside the playable area. */
export function sealPockets(board: BoardMap, biome: Biome, origin: Cell) {
  const visited = new Set(connectedCells(board, origin).map(p => cellKey(p.x, p.y)));
  for (const tile of board.tiles) if (walkable(board, tile.x, tile.y) && !visited.has(cellKey(tile.x, tile.y))) {
    tile.kind = 'wall';
    tile.decoration = biome === 'woodland' ? 'tree' : 'rock';
  }
}
