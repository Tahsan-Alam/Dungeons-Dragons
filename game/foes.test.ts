import assert from 'node:assert/strict';
import test from 'node:test';
import {applyAction, areaTechniqueFoes, attackCheck, createGame, runBots, techniqueTargets} from './engine.ts';
import {FOE_ROLE, TECHNIQUE} from './tactics.ts';
import type {Actor, FoeRole, GameOptions, GameState, HeroClass, PlayerSpec} from './types.ts';

const options: GameOptions = {rules: 'simple', seed: 'foe-roles', narrator: 'warm', biome: 'woodland', companions: 0, difficulty: 'adventurer'};
const spec = (id: string, heroClass: HeroClass): PlayerSpec => ({id, name: id, heroClass, color: '#ef997c', bot: false});
const texts = (game: GameState) => game.events.map(e => e.text);

test('empty area techniques save their use, while old commands still replay',()=>{
  for(const heroClass of ['mage','druid'] as const) {
    const game=createGame([spec('a',heroClass)],options), hero=game.actors[0];
    assert.equal(areaTechniqueFoes(game,hero)?.length,0);
    assert.throws(()=>applyAction(game,'a',{type:'technique'}),/within 2 tiles/);
    assert.ok(!hero.techniqueUsed);
    assert.ok(applyAction({...game,tactics:1},'a',{type:'technique'}).actors[0].techniqueUsed);
  }
});

test('the preview includes True aim and agrees with the resolved attack without consuming a die',()=>{
  const game=createGame([spec('a','ranger')],options), [hero,target]=game.actors;
  arena(game,[[hero,3,3],[target,4,3]],hero);
  target.ac=15;
  hero.boons=['aim'];
  const before=structuredClone(game);
  const check=attackCheck(game,hero,target);
  assert.deepEqual(game,before);
  assert.equal(check.minimum,9);
  const result=applyAction(game,'a',{type:'attack',targetId:target.id}).events.find(e=>e.attack)!;
  assert.equal(result.attack?.bonus,check.bonus);
  assert.equal(result.attack?.hit,result.roll!>=check.minimum);
  game.options.difficulty='story';
  assert.equal(attackCheck(game,hero,target).minimum,2);
});

/** Open ground, the named actors placed where given, every other foe removed, and `turn` active. */
function arena(game: GameState, places: [Actor, number, number][], turn: Actor) {
  game.tiles.forEach(t => { if (t.x > 0 && t.y > 0 && t.x < game.width - 1 && t.y < game.height - 1) t.kind = 'grass'; });
  const kept = places.map(([a]) => a);
  game.actors = game.actors.filter(a => !a.enemy || kept.includes(a));
  game.turnOrder = game.turnOrder.filter(id => game.actors.some(a => a.id === id));
  for (const [a, x, y] of places) { a.x = x; a.y = y; a.hp = a.maxHp; a.actionUsed = false; a.movement = a.speed; }
  game.activeActorId = turn.id;
}
function foe(game: GameState, role: FoeRole) {
  const f = game.actors.find(a => a.enemy)!;
  f.role = role; f.abilityUses = role === 'mender' ? 3 : role === 'caller' ? 2 : 0;
  return f;
}
/** End the human's turn and let the foe act. */
const foeActs = (game: GameState, playerId: string) => runBots(applyAction(game, playerId, {type: 'end'}));

test('new games give each ordinary foe a role and an announced target; older games do not', () => {
  const game = createGame([spec('a', 'knight'), spec('b', 'mage')], {...options, duration: 'short'});
  const ordinary = game.actors.filter(a => a.enemy && !a.keeper);
  assert.ok(ordinary.length > 0);
  for (const f of ordinary) {
    assert.ok(f.role && FOE_ROLE[f.role], `${f.name} has a role`);
    assert.ok(f.intent, `${f.name} announces its next move`);
    if (f.intent!.kind === 'strike') assert.ok(game.actors.some(a => !a.enemy && a.id === f.intent!.targetId));
  }
  const old = structuredClone(game); delete old.tactics;
  assert.throws(() => applyAction(old, 'a', {type: 'technique', targetId: ordinary[0].id}), /not supported/);
});

test('a foe goes after the hero it marked, even when another hero is closer', () => {
  const game = createGame([spec('a', 'knight'), spec('b', 'mage')], options);
  const [near, far] = game.actors, f = foe(game, 'brute');
  arena(game, [[near, 10, 8], [far, 7, 7], [f, 10, 7]], near);   // near is beside the foe; far is within its reach
  f.intent = {kind: 'strike', targetId: far.id};
  const next = foeActs(game, 'a');
  const attack = next.events.find(e => e.attack && e.actorId === f.id);
  assert.equal(attack?.attack?.targetId, far.id, 'the blow (hit or miss) is aimed at the marked hero');
});

test('roots stop the free skirmisher retreat even when the target is already within reach',()=>{
 const game=createGame([spec('a','knight')],options);
 const [hero]=game.actors, f=foe(game,'skirmisher');
 arena(game,[[hero,6,7],[f,7,7]],hero);
 f.rooted=true;
 f.intent={kind:'strike',targetId:hero.id};
 const now=foeActs(game,'a'),before=foeActs({...game,tactics:3},'a');
 assert.ok(now.events.some(e=>e.attack&&e.actorId===f.id));
 assert.ok(!texts(now).some(t=>t.includes('darts away')));
 assert.ok(texts(before).some(t=>t.includes('darts away')));
});

test('a brute knocks a hero back a square when it hits', () => {
  for (let i = 0; i < 40; i++) {
    const game = createGame([spec('a', 'knight')], {...options, seed: `brute-${i}`});
    const [hero] = game.actors, f = foe(game, 'brute');
    arena(game, [[hero, 8, 7], [f, 9, 7]], hero);
    hero.maxHp = hero.hp = 200;
    f.intent = {kind: 'strike', targetId: hero.id};
    const next = foeActs(game, 'a'), moved = next.actors.find(a => a.id === hero.id)!;
    const hit = next.events.some(e => e.attack?.hit && e.actorId === f.id);
    if (!hit) continue;
    assert.ok(texts(next).some(t => t.includes('knocks a back a square')));
    assert.deepEqual({x: moved.x, y: moved.y}, {x: 7, y: 7});
    return;
  }
  assert.fail('no seed produced a hit');
});

test('a mender heals a wounded ally instead of attacking', () => {
  const game = createGame([spec('a', 'knight'), spec('b', 'mage')], {...options, seed: 'mender'});
  const [hero] = game.actors, foes = game.actors.filter(a => a.enemy);
  assert.ok(foes.length >= 2);
  const mender = foes[0], hurt = foes[1];
  mender.role = 'mender'; mender.abilityUses = 3; hurt.role = 'brute';
  arena(game, [[hero, 4, 7], [mender, 12, 7], [hurt, 12, 9]], hero);
  hurt.hp = 2;
  game.turnOrder = [hero.id, mender.id, hurt.id, ...game.turnOrder.filter(id => ![hero.id, mender.id, hurt.id].includes(id))];
  mender.intent = {kind: 'mend', targetId: hurt.id};
  const next = foeActs(game, 'a');
  assert.ok(next.actors.find(a => a.id === hurt.id)!.hp > 2);
  assert.ok(texts(next).some(t => t.includes(`${mender.name} mends ${hurt.name}`)));
});

test('a caller brings a helper into the fight and the turn order', () => {
  const game = createGame([spec('a', 'knight')], {...options, seed: 'caller'});
  const [hero] = game.actors, f = foe(game, 'caller');
  arena(game, [[hero, 4, 7], [f, 12, 7]], hero);
  f.intent = {kind: 'call'};
  const next = foeActs(game, 'a');
  const helper = next.actors.find(a => a.role === 'minion');
  assert.ok(helper, 'a helper joined');
  assert.ok(next.turnOrder.includes(helper!.id));
  assert.equal(next.actors.find(a => a.id === f.id)!.abilityUses, 1);
  assert.notEqual(next.actors.find(a => a.id === f.id)!.intent?.kind, 'call', 'it does not call twice in a row');
});

test('techniques: Shove pushes two squares, once per chapter, and does not use the action', () => {
  const game = createGame([spec('k', 'knight')], options);
  const [knight] = game.actors, f = foe(game, 'brute');
  arena(game, [[knight, 6, 7], [f, 7, 7]], knight);
  assert.ok(techniqueTargets(game, knight).some(a => a.id === f.id));
  const next = applyAction(game, 'k', {type: 'technique', targetId: f.id});
  const pushed = next.actors.find(a => a.id === f.id)!, me = next.actors.find(a => a.id === knight.id)!;
  assert.deepEqual({x: pushed.x, y: pushed.y}, {x: 9, y: 7});
  assert.equal(me.actionUsed, false, 'the technique is free');
  assert.throws(() => applyAction(next, 'k', {type: 'technique', targetId: f.id}), /spent/);
});

test('techniques: Taunt turns nearby foes on the guardian; Sanctuary makes them look elsewhere', () => {
  const game = createGame([spec('g', 'guardian'), spec('c', 'cleric')], options);
  const [guardian, cleric] = game.actors, f = foe(game, 'skirmisher');
  arena(game, [[guardian, 6, 7], [cleric, 5, 7], [f, 9, 7]], guardian);
  f.intent = {kind: 'strike', targetId: cleric.id};
  const taunted = applyAction(game, 'g', {type: 'technique'});
  assert.equal(taunted.actors.find(a => a.id === f.id)!.intent?.targetId, guardian.id);
  assert.equal(taunted.actors.find(a => a.id === guardian.id)!.guarding, true);
  // Sanctuary on the guardian sends the mark back to the cleric (the only other hero).
  taunted.activeActorId = cleric.id;
  const sheltered = applyAction(taunted, 'c', {type: 'technique', targetId: guardian.id});
  assert.equal(sheltered.actors.find(a => a.id === f.id)!.intent?.targetId, cleric.id);
});

test('techniques: Bramble burst roots close foes; Repel throws them back', () => {
  const game = createGame([spec('d', 'druid'), spec('m', 'mage')], options);
  const [druid, mage] = game.actors, f = foe(game, 'brute');
  arena(game, [[druid, 6, 7], [mage, 6, 9], [f, 7, 7]], druid);
  const rooted = applyAction(game, 'd', {type: 'technique'});
  assert.equal(rooted.actors.find(a => a.id === f.id)!.rooted, true);
  game.activeActorId = mage.id; druid.x = 2; f.x = 6; f.y = 8;
  const repelled = applyAction(game, 'm', {type: 'technique'}), thrown = repelled.actors.find(a => a.id === f.id)!;
  assert.equal(Math.abs(thrown.x - 6) + Math.abs(thrown.y - 9), 3, 'two squares further from the mage');
  assert.equal(thrown.hp, f.hp - 2);
});

test('every class has a technique with plain-language text', () => {
  for (const t of Object.values(TECHNIQUE)) assert.ok(t.name && t.text.length > 20 && t.range > 0);
});
