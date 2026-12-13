import assert from 'node:assert/strict';
import test from 'node:test';
import {applyAction, createGame, getQuestAction, runBots} from './engine.ts';
import {BOON_IDS, GOAL_KINDS} from './tactics.ts';
import type {Actor, GameOptions, GameState, GoalKind, PlayerSpec} from './types.ts';

const base: GameOptions = {rules: 'simple', seed: 'goals', narrator: 'warm', biome: 'woodland', companions: 0, difficulty: 'adventurer'};
const hero: PlayerSpec = {id: 'p', name: 'Ada', heroClass: 'knight', color: '#ef997c', bot: false};
const me = (game: GameState) => game.actors.find(a => a.playerId === 'p')!;
const texts = (game: GameState) => game.events.map(e => e.text);

/** Walk to the next chapter the quick way: clear the board, take the shard, use the gateway. */
function nextChapter(game: GameState): GameState {
  for (const a of game.actors) if (a.enemy) { a.hp = 0; a.defeated = true; }
  const h = me(game);
  h.x = game.chest.x - 1; h.y = game.chest.y; game.activeActorId = h.id; h.actionUsed = false;
  game = applyAction(game, 'p', {type: 'interact'});
  const g = me(game); g.x = game.exit.x - 1; g.y = game.exit.y;
  return applyAction(game, 'p', {type: 'advance'});
}
/** A second chapter whose goal is the one asked for, found by trying seeds. */
function chapterWith(kind: GoalKind): GameState {
  for (let i = 0; i < 60; i++) {
    const game = nextChapter(createGame([hero], {...base, seed: `goals-${i}`}));
    if (game.goal?.kind === kind) return game;
  }
  throw new Error(`no seed gave ${kind}`);
}

test('a long quest uses every middle chapter objective once', () => {
  for (const seed of ['trail','lantern','crossroads']) {
    let game=createGame([hero],{...base,seed,duration:'long'});
    const kinds=[];
    for(let i=0;i<3;i++) {
      game=nextChapter(game);
      kinds.push(game.goal?.kind);
    }
    assert.deepEqual(kinds.sort(),[...GOAL_KINDS].sort());
    assert.equal(nextChapter(game).goal,undefined);
  }
});

test('the first and final chapters have no goal; middle chapters do, chosen by seed', () => {
  const first = createGame([hero], base);
  assert.equal(first.goal, undefined);
  const seen = new Set<GoalKind>();
  for (let i = 0; i < 30; i++) {
    const second = nextChapter(createGame([hero], {...base, seed: `goals-${i}`}));
    assert.equal(second.scene, 1);
    assert.ok(second.goal, 'the middle chapter has a goal');
    seen.add(second.goal!.kind);
    const final = nextChapter(second);
    assert.equal(final.goal, undefined, 'the final chapter belongs to its Keeper');
  }
  assert.deepEqual([...seen].sort(), [...GOAL_KINDS].sort());
  const old = createGame([hero], base); delete old.tactics;
  assert.equal(nextChapter(old).goal, undefined, 'older games have no goals');
});

test('rifts spill helpers each round until sealed; sealing every rift adds a lantern light', () => {
  let game = chapterWith('rifts');
  const rifts = game.goal!.at, light = game.lantern!;
  const before = game.actors.filter(a => a.enemy).length;
  // Let a full round pass (the hero ends turns; foes act), and helpers appear.
  for (let i = 0; i < 2 && game.round < 3; i++) { game = runBots(applyAction(game, 'p', {type: 'end'})); me(game).hp = me(game).maxHp; }
  assert.ok(game.actors.filter(a => a.enemy).length > before, 'helpers spilled from the rifts');
  for (const rift of rifts) {
    const h = me(game); game.activeActorId = h.id; h.actionUsed = false;
    const spot = [{x: rift.x - 1, y: rift.y}, {x: rift.x + 1, y: rift.y}, {x: rift.x, y: rift.y - 1}, {x: rift.x, y: rift.y + 1}]
      .find(c => game.tiles[c.y * game.width + c.x]?.kind !== 'wall' && !game.actors.some(a => !a.defeated && a.x === c.x && a.y === c.y))!;
    h.x = spot.x; h.y = spot.y;
    assert.equal(getQuestAction(game, h)?.label, 'Seal rift');
    game = applyAction(game, 'p', {type: 'interact'});
    assert.equal(me(game).actionUsed, true, 'sealing uses the action');
  }
  assert.equal(game.goal!.done, true);
  assert.equal(game.lantern, light + 1);
  assert.ok(texts(game).some(t => t.includes('seals the last rift')));
});

test('holding the lantern stone for three rounds scorches every guardian', () => {
  let game = chapterWith('hold');
  const stone = game.goal!.at[0];
  for (let round = 0; round < 6 && !game.goal!.done; round++) {
    const h = me(game); h.x = stone.x; h.y = stone.y; h.hp = h.maxHp;
    for (const a of game.actors) if (a.enemy && !a.defeated) a.hp = a.maxHp = 100;
    game = runBots(applyAction(game, 'p', {type: 'end'}));
  }
  assert.equal(game.goal!.done, true);
  assert.ok(texts(game).some(t => /holds the lantern stone: 1 of 3/.test(t)));
  assert.ok(game.actors.filter(a => a.enemy && !a.defeated).every(a => a.hp <= 94), 'each standing guardian was scorched');
});

test('the captive must be freed in time: freeing them gives potions and a light; waiting loses them', () => {
  const game = chapterWith('rescue');
  const captive = game.goal!.at[0], h = me(game);
  h.x = captive.x - 1; h.y = captive.y; h.potions = 0;
  if (game.tiles[h.y * game.width + h.x].kind === 'wall' || game.actors.some(a => a.enemy && a.x === h.x && a.y === h.y)) { h.x = captive.x; h.y = captive.y + 1; }
  const freed = applyAction(game, 'p', {type: 'interact'});
  assert.equal(freed.goal!.done, true);
  assert.equal(me(freed).potions, 1);
  assert.equal(freed.lantern, game.lantern! + 1);
  let waiting = game;
  for (let i = 0; i < 8 && !waiting.goal!.failed && waiting.status === 'playing'; i++) {
    me(waiting).hp = me(waiting).maxHp;
    waiting = runBots(applyAction(waiting, 'p', {type: 'end'}));
  }
  assert.equal(waiting.goal!.failed, true);
  assert.ok(texts(waiting).some(t => t.includes('dragged away')));
});

test('between chapters a hero is offered three gifts and takes one; companions take theirs at once', () => {
  const companions = createGame([hero, {id: 'b', name: 'Bo', heroClass: 'cleric', color: '#a3bbf0', bot: true}], base);
  const game = nextChapter(companions);
  const ada = me(game), bo = game.actors.find(a => a.id !== ada.id && !a.enemy)!;
  game.activeActorId = ada.id;
  assert.equal(ada.boonOffer?.length, 3);
  assert.ok(ada.boonOffer!.every(b => BOON_IDS.includes(b)));
  assert.equal(new Set(ada.boonOffer).size, 3);
  assert.equal(bo.boonOffer, undefined); assert.equal(bo.boons?.length, 1);
  assert.throws(() => applyAction(game, 'p', {type: 'boon', boon: BOON_IDS.find(b => !ada.boonOffer!.includes(b))!}), /gifts on offer/);
  const picked = ada.boonOffer![0];
  const after = applyAction(game, 'p', {type: 'boon', boon: picked});
  assert.deepEqual(me(after).boons, [picked]);
  assert.equal(me(after).boonOffer, undefined);
  assert.equal(me(after).actionUsed, false, 'choosing a gift is free');
});

test('each gift changes the hero as described', () => {
  const game = nextChapter(createGame([hero], base));
  const check = (boon: typeof BOON_IDS[number], test: (before: Actor, after: Actor, g: GameState) => void) => {
    const copy = structuredClone(game); me(copy).boonOffer = [boon];
    const after = applyAction(copy, 'p', {type: 'boon', boon});
    test(me(copy), me(after), after);
  };
  check('vigor', (b, a) => { assert.equal(a.maxHp, b.maxHp + 4); });
  check('bulwark', (b, a) => assert.equal(a.ac, b.ac + 1));
  check('stride', (b, a) => assert.equal(a.speed, b.speed + 1));
  check('tonic', (b, a) => assert.equal(a.potions, Math.min(3, b.potions + 1)));
  check('focus', (b, a) => assert.equal(a.abilityUses, b.abilityUses + 1));
  check('light', (_b, _a, g) => assert.equal(g.lantern, game.lantern! + 1));
  check('aim', (_b, a) => assert.deepEqual(a.boons, ['aim']));
});
