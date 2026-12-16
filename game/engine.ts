import type { Actor, BoonId, Cell, FoeRole, GameAction, GameEvent, GameOptions, GameState, HeroClass, Intent, PlayerSpec } from './types';
import {LORE_EDITION,builtInTale,chapterPlace,loreOpening,placeName} from './lore.ts';
import {applySetPiece,isRefuge,setPieceFor} from './set-pieces.ts';
import { ADVENTURE_CHAPTERS, SUPPORT_ABILITY } from './types.ts';
import {campaignFixture,installCampaign,rememberChapter,storyGoal} from './campaign.ts';
import {parseBlueprint, lastPlannedChapter} from './creation.ts';
import {realmChapter} from './realm-encounters.ts';
import {creaturePainting} from './world-art.ts';
import {gameMasterDisposition,gameMasterPolicy} from './game-master.ts';
import {armorOf,chapterEnemies,CUSTOM_BOSS_EDITION,KEEPER_AC_BONUS,KEEPER_HP_BONUS,KEEPER_PROFILE,KEEPER_STRIKE,keeperFor,keeperName,onTiles,planBreath,planHunt,planTide,type KeeperBoard} from './keepers.ts';
import type {KeeperPlan} from './types.ts';
import {movementSearch as search} from './movement.ts';
import {attune, chapterRune, emberBonus, placeWaystone} from './waystones.ts';
import {activateSite} from './landmarks.ts';
import {breakWall,burstDamage,burstTargets,clearPassage,placeTerrain,pushPath,ridgeBonus,THORN_DAMAGE} from './terrain.ts';
import {chapterRound,decisionEcho,resolveDecision} from './decisions.ts';
import {hasLineOfSight} from './board-map.ts';
import {resolveTrial} from './trials.ts';
import {chapterConsequence} from './deeds.ts';
import {equip,relicDamage} from './relics.ts';
import {foeTemper,reactToWound} from './temper.ts';
import {COVER,FOLLOW_UP,alliesBeside,coverFrom,enemyHealth,offerOpening,openingFrom} from './teamwork.ts';
import {hash, random} from './seed.ts';
import {BOON,BOON_IDS,DIFFICULTIES,FOE_ROLE,GOAL_KINDS,GOAL_TEXT,TACTICS_EDITION,TECHNIQUE,fieldTactics,fightScale,hasLandmarks,hasWaystones,profileOf,tactical,teamTactics} from './tactics.ts';
import {boardKey, boardName, CHAPTER_ENTRY, PREVIOUS_CHAPTER, chapterStructureRecipe, currentRoom, installChapterStructure, passagesFor, prepareRoom, structureArrival, visitPassage, type Passage} from './structure-board.ts';
import {allActors, localActors, locationOf, moveToBoard, placeTravelers, snapshotBoard, switchBoard, viewBoard} from './travel.ts';
import {cellKey as key, connectedCells, distance as manhattan, generateTerrain, neighbors, sealPockets, walkable} from './board-map.ts';

// This module deliberately has no network, clock, browser, or model dependencies.
// A saved state contains its random generator, so the same action is reproducible.
const WIDTH = 20;
const HEIGHT = 14;
const MAX_EVENTS = 180;
/** Rules stats per class: health, armour, attack bonus, damage die, reach and speed. */
export const CLASS = {
  knight: { hp: 28, ac: 16, bonus: 5, die: 8, range: 1, speed: 6 },
  ranger: { hp: 23, ac: 14, bonus: 5, die: 6, range: 5, speed: 7 },
  mage: { hp: 20, ac: 12, bonus: 5, die: 8, range: 4, speed: 6 },
  cleric: { hp: 25, ac: 15, bonus: 4, die: 6, range: 1, speed: 6 },
  guardian: { hp: 30, ac: 17, bonus: 4, die: 6, range: 1, speed: 5 },
  rogue: { hp: 22, ac: 14, bonus: 6, die: 6, range: 1, speed: 7 },
  bard: { hp: 22, ac: 13, bonus: 4, die: 6, range: 4, speed: 6 },
  druid: { hp: 23, ac: 13, bonus: 5, die: 6, range: 4, speed: 6 },
} as const;
const SCENES = {
  woodland: ['The Lanternwood', 'Bramble Crossing', 'The Moonwell', 'Foxglove Hollow', 'The Dawn Tree'],
  ruins: ['The Fallen Courtyard', 'The Sunken Archive', 'The Star Chamber', 'The Painted Vault', 'The First Observatory'],
  coast: ['Saltwind Landing', 'The Tideglass Steps', 'The Beacon Isle', 'The Mistwater Cove', 'The Sunrise Lighthouse'],
};
export const ENEMIES = {
  woodland: ['Bramble imp', 'Moss goblin', 'Thornling', 'Root guardian'],
  ruins: ['Ink wisp', 'Clay sentinel', 'Vault imp', 'Paper golem'],
  coast: ['Shell bandit', 'Tide imp', 'Crab knight', 'Salt wisp'],
};
/** The new creature of each region, met in a long built-in tale's two middle places (lore edition 6). */
export const LONG_CREATURE = {woodland: 'Mirewisp', ruins: 'Star moth', coast: 'Mist eel'} as const;
function die(game: GameState, sides: number) { return Math.floor(random(game) * sides) + 1; }

/** Whole numbers below n from a fixed seed, separate from the dice: choosing a roster never shifts a roll. */
function seededPick(seed: string) {
  let x = hash(seed);
  return (n: number) => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; x >>>= 0; x ||= 1; return x % n; };
}

function event(game: GameState, kind: GameEvent['kind'], text: string, actorId?: string, roll?: number, attack?: GameEvent['attack']) {
  const entry: GameEvent = { id: ++game.eventSequence, kind, text, ...(actorId ? { actorId } : {}), ...(roll !== undefined ? { roll } : {}), ...(attack ? {attack} : {}) };
  if ((game.tactics ?? 0) >= 2 && actorId) entry.round = game.round;
  game.events.push(entry);
  if (game.events.length > MAX_EVENTS) game.events.splice(0, game.events.length - MAX_EVENTS);
  return entry;
}

function occupied(game: GameState, x: number, y: number, ignoreId?: string) {
  return localActors(game).some(a => a.id !== ignoreId && !a.defeated && a.x === x && a.y === y);
}

/** Cardinal movement uses the same routes as the board preview. */
export function getReachable(game: GameState, actor: Actor): { x: number; y: number }[] {
  if (game.status !== 'playing' || actor.hp <= 0 || actor.defeated) return [];
  return search(game, actor).positions.filter(p => p.x !== actor.x || p.y !== actor.y);
}

export {hasLineOfSight};

export function getValidTargets(game: GameState, actor: Actor, ability = false): Actor[] {
  if (game.status !== 'playing' || actor.hp <= 0 || actor.actionUsed || actor.defeated || (ability && actor.abilityUses < 1)) return [];
  game = actor.enemy ? game : viewBoard(game, locationOf(actor));
  if (ability && !actor.enemy && SUPPORT_ABILITY[actor.heroClass]) {
    // Healing light reaches a hurt ally within 4; shield wall an adjacent ally; inspire an ally within 4 who is not already inspired.
    const cls = actor.heroClass, range = cls === 'guardian' ? 1 : 4;
    return localActors(game).filter(target => !target.defeated && target.enemy === actor.enemy && manhattan(actor, target) <= range && hasLineOfSight(game, actor, target)
      && (cls === 'cleric' ? target.hp < target.maxHp : target.id !== actor.id && target.hp > 0 && (cls !== 'bard' || !target.inspired)));
  }
  const range = CLASS[actor.heroClass].range + (ability && actor.heroClass === 'ranger' ? 2 : 0);
  return localActors(game).filter(target => !target.defeated && target.enemy !== actor.enemy && target.hp > 0
    && manhattan(actor, target) <= range && hasLineOfSight(game, actor, target));
}

function makeMap(game: GameState) {
  const { biome } = game.options;
  const bend = game.scene === 1 ? -1 : game.scene === 2 ? 1 : 0;
  game.tiles = generateTerrain(game.width, game.height, biome, bend, () => random(game));
  game.exit = { x: 18, y: 7 };
  game.chest = { x: 10, y: 7 + bend, opened: false };
  const piece = setPieceFor(game);
  if (piece) applySetPiece(game, piece);
  sealPockets(game, biome, { x: 2, y: 7 });
}

/** A planned creature's painting from the world's art (presentation only: the board draws it; no rule reads it). */
const worldPainting = (game: GameState, name: string) => { const id = creaturePainting(game.options.creation?.story, name); return id ? {portrait: id} : {}; };
function makeEnemy(id: string, name: string, position: Pick<Actor, 'x' | 'y'>, stats: Pick<Actor, 'hp' | 'ac' | 'speed' | 'heroClass' | 'color' | 'keeper' | 'realmArt' | 'portrait' | 'role' | 'temper'> & {abilityUses?: number}): Actor {
  return {id, name, ...position, ...stats, maxHp: stats.hp, movement: stats.speed, enemy: true, bot: true,
    actionUsed: false, guarding: false, potions: 0, abilityUses: stats.abilityUses ?? 0, initiative: 0, deathSuccesses: 0, deathFailures: 0, defeated: false};
}

/** A fight's mix of foes, by seed: archers stay archers; the melee line is mostly brutes and skirmishers,
    with one mender in a larger fight and one caller from the second chapter on. */
function foeRole(game: GameState, ranged: boolean, index: number, count: number): FoeRole {
  if (ranged) return 'archer';
  const shift = hash(`${game.options.seed}|roles|${game.scene}`) % 2;
  const line: FoeRole[] = [shift ? 'skirmisher' : 'brute', shift ? 'brute' : 'skirmisher',
    count >= 3 ? 'mender' : 'brute', game.scene >= 1 ? 'caller' : 'skirmisher', 'brute', 'skirmisher', 'brute', 'skirmisher'];
  return line[index % line.length];
}

export function chapterName({options, lore}: Pick<GameState, 'options' | 'lore'>, scene: number) {
  const locations = options.creation?.story.locations;
  return placeName({options, lore, scene}) ?? locations?.[scene % locations.length] ?? SCENES[options.biome][scene];
}

function recoverHero(game: GameState, actor: Actor) {
  const policy = gameMasterPolicy(game.options.creation?.narrator);
  actor.defeated = false; actor.deathFailures = 0; actor.deathSuccesses = 0; actor.guarding = false; actor.abilityUses = 2;
  delete actor.techniqueUsed;
  actor.abilityUses += actor.boons?.filter(b => b === 'focus').length ?? 0;
  if (tactical(game)) {
    // The road restores a share of health (the Game Master's personality shifts it); potions are found, not refilled.
    const profile = profileOf(game), share = Math.max(0.05, profile.recovery + (policy?.recovery ?? 0.35) - 0.35);
    actor.hp = Math.min(actor.maxHp, Math.max(1, actor.hp) + Math.ceil(actor.maxHp * share));
    actor.potions = Math.max(profile.potionTopUp ? policy?.minimumPotions ?? 2 : Math.max(0, (policy?.minimumPotions ?? 2) - 2), actor.potions);
    return;
  }
  actor.hp = Math.min(actor.maxHp, Math.max(Math.ceil(actor.maxHp / 2), actor.hp + Math.ceil(actor.maxHp * (policy?.recovery ?? 0.35))));
  actor.potions = Math.max(policy?.minimumPotions ?? 2, actor.potions);
}

function setupScene(game: GameState) {
  makeMap(game);
  const policy = gameMasterPolicy(game.options.creation?.narrator);
  game.sceneName = chapterName(game, game.scene);
  game.objective = 'Defeat the guardians, collect the lantern shard, then reach the gateway.';
  const heroes = game.actors.filter(a => !a.enemy);
  const spawn = [{ x: 3, y: 7 }, { x: 2, y: 6 }, { x: 2, y: 8 }, { x: 3, y: 5 }, { x: 3, y: 9 }, { x: 2, y: 4 }, { x: 2, y: 10 }, { x: 4, y: 6 }, { x: 4, y: 8 }, { x: 4, y: 4 }];
  heroes.forEach((a, i) => {
    a.x = spawn[i].x; a.y = spawn[i].y;
    recoverHero(game, a);
    if (tactical(game) && game.scene >= 1) offerBoons(game, a);
  });
  game.actors = heroes;
  const final=game.scene>=storyGoal(game)-1;
  const requested = realmChapter(game)?.enemies ?? [];
  const level = tactical(game) ? profileOf(game) : undefined;
  // The tactics edition sizes a fight to the party: fewer, slighter guardians for a lone hero; more, tougher ones for a crowd.
  const count = level ? Math.min(8, Math.max(requested.length + Number(final), Math.max(1, Math.round(heroes.length * level.enemiesPerHero)) + Number(final)))
    : Math.min(8, Math.max(2, requested.length + Number(final), Math.ceil(heroes.length * 0.75) + Number(final)));
  const {toughness, keeperShare} = level ? fightScale(heroes.length) : {toughness: 1, keeperShare: 1};
  const enemySpawn = [{ x: 14, y: 7 }, { x: 15, y: 5 }, { x: 15, y: 9 }, { x: 17, y: 6 }, { x: 17, y: 8 }, { x: 14, y: 4 }, { x: 14, y: 10 }, { x: 16, y: 11 }];
  // A custom tale (from the boss-pool edition) draws its boss from the landscape's pool and each chapter's enemies
  // from the wider group, both by seed. Built-in tales and older games keep their fixed guardians.
  const bossKind = keeperFor(game, hash(`${game.options.seed}|boss`)), keeperKind = final ? bossKind : undefined;
  const piece = setPieceFor(game);   // an authored chapter may place its Keeper
  const widened = (game.lore ?? 0) >= CUSTOM_BOSS_EDITION && !builtInTale(game.options.creation?.story);
  // A long built-in tale's middle places bring the region's new creature to the front of the usual four.
  const roster = widened ? chapterEnemies(ENEMIES[game.options.biome], game.options.biome, bossKind, seededPick(`${game.options.seed}|enemies|${game.scene}`))
    : chapterPlace(game) >= 3 ? [LONG_CREATURE[game.options.biome], ...ENEMIES[game.options.biome].slice(0, 3)] : ENEMIES[game.options.biome];
  for (let i = 0; i < count; i++) {
    const boss = final && i === count - 1, keeper = boss ? keeperKind : undefined, profile = keeper && KEEPER_PROFILE[keeper];
    const base = Math.round(((game.options.rules === 'simple' ? 9 : 12) + game.scene * 3 + (level?.enemyHp ?? 0)) * toughness);
    const hp = enemyHealth(game,base) + Math.round((keeper ? KEEPER_HP_BONUS : boss ? 8 : 0) * keeperShare);
    const enemy = !boss && requested.length ? requested[i % requested.length] : undefined;
    const ranged = enemy ? enemy.role === 'ranged' : i % 3 === 1;
    // The tactics edition gives each ordinary guardian a role; a Keeper keeps its own signature attack.
    const role = level && !boss ? foeRole(game, ranged, i, count) : undefined, shape = role ? FOE_ROLE[role] : undefined;
    const heroClass: HeroClass = ranged ? 'ranger' : 'knight';
    const ac = (level ? level.enemyAc[game.options.rules] : game.options.rules === 'simple' ? 10 : 12) + (keeper ? KEEPER_AC_BONUS : 0), speed = (profile ? profile.speed : 4) + (policy?.enemySpeed ?? 0);
    const start = keeper && piece?.keeper ? piece.keeper : enemySpawn[i];
    const tuned = shape ? {hp: Math.max(3, Math.round(hp * shape.health)), speed: Math.max(2, speed + shape.speed)} : {hp, speed};
    const name = keeper ? keeperName(keeper, game.options.creation?.story.world) : boss ? 'The Hollow Keeper' : `${enemy?.name ?? roster[i % 4]} ${i + 1}`;
    const temper = role && foeTemper(game,i);
    game.actors.push(makeEnemy(`enemy-${game.scene}-${i}`, name, start, {
      ...tuned, ac, heroClass, color: boss ? '#ab769d' : '#9ead7e',
      ...(role ? {role, abilityUses: role === 'mender' ? 3 : role === 'caller' ? (teamTactics(game)?1:2) : 0} : {}),
      ...(temper ? {temper} : {}), ...(keeper ? {keeper} : {}),
      ...(enemy ? {realmArt: enemy.art, ...worldPainting(game, enemy.name)} : {}),
    }));
  }
  for (const a of game.actors) a.initiative = die(game, 20) + (a.heroClass === 'ranger' ? 3 : 1);
  // The streamlined mode lets the party act first, avoiding a confusing opening barrage.
  game.turnOrder = [...game.actors].sort((a, b) => game.options.rules === 'simple' && a.enemy !== b.enemy && level?.sureHits !== false ? Number(a.enemy) - Number(b.enemy) : b.initiative - a.initiative || a.id.localeCompare(b.id)).map(a => a.id);
  // Harder play mixes enemies in among the heroes by initiative; a hero still opens the fight.
  if (level && !level.sureHits && game.actors.find(a => a.id === game.turnOrder[0])?.enemy) {
    const first = game.turnOrder.find(id => !game.actors.find(a => a.id === id)!.enemy)!;
    game.turnOrder = [first, ...game.turnOrder.filter(id => id !== first)];
  }
  game.round = 1;
  game.activeActorId = game.turnOrder[0];
  for (const a of game.actors) { a.actionUsed = false; a.movement = a.speed; }
  delete game.goal;
  if (level && game.scene >= 1 && !final) placeGoal(game);
  refreshIntents(game);
  const openings = {
    warm: [
      `A crooked little path leads into ${game.sceneName}. Three lost lantern shards could bring light back to these lands. Your first is close.`,
      `Your lantern glows a little brighter. Ahead, ${game.sceneName} rustles with secrets—and a few rather unfriendly guardians.`,
      `At last, ${game.sceneName}. The final shard is waiting. Stand together, and even the longest night can end.`,
    ],
    dramatic: [
      `${game.sceneName}. The lantern has shattered, and the dark is taking root. Three shards. One fellowship. Your story begins here.`,
      `A single shard burns against the darkness. Beyond lies ${game.sceneName}; its guardians will not yield willingly.`,
      `The Hollow Keeper rises in ${game.sceneName}. Claim the final shard, rekindle the lantern, and write the ending yourselves.`,
    ],
    wry: [
      `Welcome to ${game.sceneName}. The local lantern broke, the guardians are grumpy, and somehow this is your problem now. Find three shards.`,
      `${game.sceneName}: lovely scenery, terrible hospitality. On the bright side, the lantern is one-third less broken.`,
      `The last shard is in ${game.sceneName}. The Hollow Keeper has prepared a speech. You needn't let it finish.`,
    ],
  };
  const standard=!game.options.duration||game.options.duration==='standard';
  const opening=policy?`${game.sceneName}. ${policy.opening}`:loreOpening(game,standard,final,storyGoal(game))??(standard?openings[game.options.narrator][game.scene]:`${game.sceneName}. ${game.relics} of ${storyGoal(game)} lantern shards recovered. ${final?'The final shard is here. Face the Hollow Keeper and bring the lantern home.':'Defeat the guardians, recover this shard, and follow its light onward.'}`);
  if (game.structure) installChapterStructure(game, chapterStructureRecipe(game));
  placeWaystone(game);
  placeTerrain(game);
  const forthcoming = realmChapter(game)?.event;
  const warning = forthcoming ? ` ${forthcoming.name} is ahead. ${forthcoming.kind === 'hazard' ? 'Guard to weather its impact.' : 'Watch for it as the chapter unfolds.'}` : '';
  event(game, 'story', bossWords(game, opening)+warning);
  if (game.options.rules === 'classic') event(game, 'system', 'Initiative rolled. Each turn: move up to your speed, take one action, then end your turn.');
}

/** The classic text says “the Hollow Keeper”; a custom tale's pool boss has its own name. */
function bossWords(game: GameState, text: string) {
  const boss = game.actors.find(a => a.keeper && !KEEPER_PROFILE[a.keeper].name);
  return boss ? text.replace(/The Hollow Keeper/g, boss.name).replace(/the Hollow Keeper/g, boss.name.replace(/^The /, 'the ')) : text;
}

export function createGame(players: PlayerSpec[], options: GameOptions): GameState {
  if (!Array.isArray(players) || players.length < 1 || players.length > 10) throw new Error('An adventure needs 1–10 heroes.');
  if (new Set(players.map(p => p.id)).size !== players.length) throw new Error('Each hero needs a unique player ID.');
  if (!['simple', 'classic'].includes(options.rules) || !['woodland', 'ruins', 'coast'].includes(options.biome) || !['warm', 'dramatic', 'wry'].includes(options.narrator)) throw new Error('Choose valid adventure settings.');
  if (typeof options.seed !== 'string' || options.seed.length > 120) throw new Error('Use a seed of 120 characters or fewer.');
  if(options.duration!==undefined&&!['short','standard','long'].includes(options.duration))throw new Error('Choose a supported adventure length.');
  if(options.aiEnabled!==undefined&&typeof options.aiEnabled!=='boolean')throw new Error('Choose whether to use AI.');
  if(options.difficulty!==undefined&&!DIFFICULTIES.includes(options.difficulty))throw new Error('Choose a supported difficulty.');
  if(options.creation&&(!parseBlueprint(options.creation)||players[0].name!==options.creation.hero.name||players[0].heroClass!==options.creation.hero.heroClass))throw new Error('Review the selected story and character.');
  if(lastPlannedChapter(options.creation?.story)>ADVENTURE_CHAPTERS[options.duration??'standard'])throw new Error('Choose a length that includes every requested chapter.');
  const game: GameState = { schemaVersion: 1, chestLimit: true, travel: {boards: {}, furthestScene: 0}, structure: {site: null, room: -1, clearedRooms: []}, lore: LORE_EDITION, tactics: TACTICS_EDITION, options: { ...options }, rng: hash(`${options.seed}|${options.biome}`), status: 'playing', width: WIDTH, height: HEIGHT,
    tiles: [], actors: [], activeActorId: '', turnOrder: [], round: 1, scene: 0, sceneName: '', objective: '', relics: 0,
    exit: { x: 18, y: 7 }, chest: { x: 10, y: 7, opened: false }, events: [], eventSequence: 0 };
  // The player's own hero (always the first player) keeps the painted portrait they chose, if any.
  const portrait = options.creation?.hero.portrait;
  const startingPotions = gameMasterPolicy(options.creation?.narrator)?.minimumPotions ?? 2;
  for (const p of players) {
    if (!Object.hasOwn(CLASS, p.heroClass) || typeof p.name !== 'string' || !p.name.trim()) throw new Error('Each hero needs a name and a supported class.');
    const stats = CLASS[p.heroClass];
    const customHero=p.customHero??(p===players[0]&&options.creation?.hero.look?options.creation.hero:undefined);
    game.actors.push({ id: `hero-${p.id}`, playerId: p.id, name: p.name.trim().slice(0, 24), heroClass: p.heroClass, color: p.color,
      enemy: false, bot: p.bot, x: 0, y: 0, hp: stats.hp, maxHp: stats.hp, ac: stats.ac, speed: stats.speed, movement: stats.speed,
      actionUsed: false, guarding: false, potions: startingPotions, abilityUses: 2, initiative: 0, deathSuccesses: 0, deathFailures: 0, defeated: false,
      ...(customHero?{customHero,...(customHero.portrait?{portrait:customHero.portrait}:{})}:portrait&&p===players[0]?{portrait}:{}) });
  }
  game.lantern = profileOf(game).lantern;
  setupScene(game);
  return installCampaign(game,campaignFixture(options,players));
}

function isEncounterClear(game: GameState) { return !localActors(game).some(a => a.enemy && a.hp > 0); }
export function encounterCleared(game: GameState) { return isEncounterClear(game); }

export interface QuestAction {
  type: 'interact' | 'advance';
  label: 'Loot chest' | 'Next chapter' | 'Finish adventure' | 'Seal rift' | 'Free captive';
  available: boolean;
  hint: string;
}

/** Quest interactions cost no action or movement, but require the active hero nearby. */
export function getQuestAction(game: GameState, actor?: Actor | null): QuestAction | null {
  if (actor && !actor.enemy) game = viewBoard(game, locationOf(actor));
  if (actor && game.status === 'playing' && !isEncounterClear(game) && goalTarget(game, actor) !== undefined && !actor.actionUsed) {
    const label = GOAL_TEXT[game.goal!.kind].action as 'Seal rift' | 'Free captive', available = actor.id === game.activeActorId && actor.hp > 0 && !actor.defeated;
    return {type: 'interact', label, available, hint: available ? `${label}: it uses your action.` : 'Wait for your turn.'};
  }
  if (!actor || game.status !== 'playing' || currentRoom(game) || !isEncounterClear(game)) return null;
  const advancing = game.chest.opened, final = game.scene >= storyGoal(game)-1;
  const destination = advancing ? game.exit : game.chest;
  const nearby = manhattan(actor, destination) <= 1;
  const available = actor.id === game.activeActorId && actor.hp > 0 && !actor.defeated && nearby;
  const hint = actor.hp <= 0 || actor.defeated ? 'Your hero is down and cannot act.'
    : actor.id !== game.activeActorId ? 'Wait for your turn.'
    : !nearby ? advancing ? `Move beside the gateway to ${final ? 'finish the adventure' : 'continue'}.` : 'Move beside the chest to loot it.'
    : advancing ? final ? 'Enter the gateway to finish the adventure.' : 'Enter the gateway to begin the next chapter.' : 'Loot the chest to collect the lantern shard.';
  return {type: advancing ? 'advance' : 'interact', label: advancing ? final ? 'Finish adventure' : 'Next chapter' : 'Loot chest', available, hint};
}

export function canUsePassage(game: GameState, actor: Actor | undefined, passage: Passage): boolean {
  return game.status === 'playing' && !!actor && actor.id === game.activeActorId && !actor.enemy && !actor.bot
    && (!game.travel || locationOf(actor) === boardKey(game)) && actor.hp > 0 && !actor.defeated
    && (passage.id === PREVIOUS_CHAPTER || isEncounterClear(game)) && manhattan(actor, passage.at) <= 1;
}

function evaluate(game: GameState) {
  if (game.status !== 'playing') return;
  if (game.actors.filter(a => !a.enemy).every(a => a.hp <= 0)) {
    game.status = 'defeat';
    event(game, 'story', 'The lantern dims as the party falls. This chapter ends here—but another adventure is only a new seed away.');
  } else if (isEncounterClear(game)) {
    if (currentRoom(game)) {
      if (!game.actors.some(a => a.enemy)) return;
      const structure = game.structure!;
      if (!structure.clearedRooms.includes(structure.room)) structure.clearedRooms.push(structure.room);
      game.objective = 'The room is clear. Explore another passage or return.';
    } else {
      game.objective = game.chest.opened ? 'Bring the lantern shard to the glowing gateway.' : 'The guardians are gone. Open the chest to collect a lantern shard.';
    }
    for (const ally of localActors(game).filter(a => !a.enemy && a.hp <= 0)) {
      // A hero who was out of the fight no longer held a square; another may stand there now.
      if (ally.defeated && occupied(game, ally.x, ally.y, ally.id)) {
        const free = connectedCells(game, ally).find(c => !occupied(game, c.x, c.y, ally.id));
        if (free) { ally.x = free.x; ally.y = free.y; }
      }
      ally.defeated = false; ally.deathFailures = 0; ally.deathSuccesses = 0;
      if (tactical(game) && (game.lantern ?? 0) < 1) {
        // Out of lantern light: the hero gets back up, but only just.
        ally.hp = 1;
        event(game, 'system', `The lantern has no light to spare. ${ally.name} gets back up with 1 health.`);
        continue;
      }
      ally.hp = Math.ceil(ally.maxHp / 2);
      if (tactical(game)) game.lantern = (game.lantern ?? 0) - 1;
      event(game, 'system', `The lantern revives ${ally.name} as the encounter ends.${tactical(game) && (game.lantern ?? 0) < 90 ? ` Lantern light left: ${game.lantern}.` : ''}`);
    }
  }
}

function beginTurn(game: GameState, actor: Actor) {
  if (teamTactics(game) && !actor.enemy) {
    for (const foe of allActors(game)) if (foe.openedBy===actor.id) delete foe.openedBy;
  }
  actor.movement = actor.speed; actor.actionUsed = false; actor.guarding = false;
  if (actor.exposed) delete actor.exposed;
  // A shield wall lasts until the guardian's next turn; roots hold for one turn.
  for (const a of game.actors) if (a.guardedBy === actor.id) delete a.guardedBy;
  if (actor.rooted) { actor.movement = 0; actor.rooted = false; event(game, 'action', `${actor.name} is held by roots and cannot move this turn.`, actor.id); }
  if (actor.hp <= 0 && !actor.defeated && game.options.rules === 'classic') {
    const result = die(game, 20);
    if (result === 20) {
      actor.hp = 1; actor.deathSuccesses = 0; actor.deathFailures = 0;
      event(game, 'roll', `${actor.name} rolls a natural 20 on a death save and returns with 1 HP.`, actor.id, result);
    } else {
      if (result >= 10) actor.deathSuccesses++;
      else actor.deathFailures += result === 1 ? 2 : 1;
      if (actor.deathFailures >= 3) actor.defeated = true;
      event(game, 'roll', `${actor.name}'s death save: ${result}. ${actor.deathSuccesses} successes, ${actor.deathFailures} failures.${actor.defeated ? ' Out until the encounter ends.' : actor.deathSuccesses >= 3 ? ' Stable, but still unconscious.' : ''}`, actor.id, result);
    }
  }
}

function playRealmEvent(game: GameState, roundBoundary: boolean) {
  const chapterEvent = realmChapter(game)?.event;
  const disposition = gameMasterDisposition(game.options.creation?.narrator);
  const policy = gameMasterPolicy(game.options.creation?.narrator);
  if (!chapterEvent || !policy || game.realmEventScene === game.scene || currentRoom(game)) return;
  const due = disposition === 'mischievous' ? 2 + hash(`${game.options.seed}|event|${game.scene}`) % 3 : policy.eventRound;
  if (roundBoundary && (chapterRound(game) < due || isEncounterClear(game))) return;
  game.realmEventScene = game.scene;
  event(game, 'story', `${chapterEvent.name}. ${chapterEvent.description}`);
  if (chapterEvent.kind === 'omen') return;
  for (const hero of localActors(game).filter(actor => !actor.enemy && actor.hp > 0 && !actor.defeated)) {
    const before = hero.hp;
    if (chapterEvent.kind === 'relief') hero.hp = Math.min(hero.maxHp, hero.hp + (disposition === 'compassionate' ? 4 : 2));
    else if (!hero.guarding) hero.hp = Math.max(1, hero.hp - (disposition === 'severe' ? 3 : disposition === 'compassionate' ? 1 : 2));
    const change = hero.hp - before;
    if (change) event(game, 'action', `${hero.name} ${change > 0 ? 'recovers' : 'loses'} ${Math.abs(change)} HP.`, hero.id);
  }
}

function nextTurn(game: GameState) {
  evaluate(game);
  if (game.status !== 'playing') return;
  let index = game.turnOrder.indexOf(game.activeActorId);
  // A full pass can include downed heroes, who receive their death saves then skip.
  for (let i = 0; i <= game.turnOrder.length; i++) {
    index = (index + 1) % game.turnOrder.length;
    if (index === 0) {
      game.round++;
      if (game.travel) {
        const previous = boardKey(game);
        // A different board may have taken the last turn of this round.
        const present=fieldTactics(game)?game.actors:localActors(game);
        const occupied = new Set(present.filter(a => !a.enemy && a.hp > 0).map(locationOf));
        for (const key of occupied) {
          switchBoard(game, key);
          playRealmEvent(game, true);
          goalRound(game);
        }
        switchBoard(game, previous);
      } else { playRealmEvent(game, true); goalRound(game); }
    }
    const id = game.turnOrder[index];
    const actor = allActors(game).find(a => a.id === id);
    if (!actor || actor.defeated || (actor.enemy && actor.hp <= 0)) continue;
    if (game.travel) {
      const key = actor.enemy ? Object.keys(game.travel.boards).find(key => game.travel!.boards[key].enemies.includes(actor)) ?? boardKey(game) : locationOf(actor);
      if (actor.enemy && !game.actors.some(a => !a.enemy && locationOf(a) === key && a.hp > 0)) continue;
      switchBoard(game, key);
    }
    game.activeActorId = actor.id;
    if (actor.hp <= 0 && (game.options.rules === 'simple' || actor.deathSuccesses >= 3)) continue;
    beginTurn(game, actor);
    if (actor.hp > 0) return;
  }
  evaluate(game);
}

/** Sneak attack: another hero stands next to the target. */
function flanked(game: GameState, actor: Actor, target: Actor) {
  if(fieldTactics(game)&&target.rooted)return true;
  return localActors(game).some(a => a.id !== actor.id && a.enemy === actor.enemy && !a.defeated && a.hp > 0 && manhattan(a, target) === 1);
}

/** A Keeper's pounce: advantage and an extra damage die on top of its usual strike. */
interface StrikeExtra { advantage?: boolean; extraDie?: boolean; verb?: string }

/** Shared with the foe card. Reading the target number never rolls the dice. */
export function attackCheck(game: GameState, actor: Actor, target: Actor) {
  const profile = tactical(game) ? profileOf(game) : undefined;
  const enemyBonus = (profile?.enemyBonus[game.options.rules] ?? 3) + (profile ? Math.ceil(game.scene / 2) : 0);
  const base = actor.keeper ? KEEPER_STRIKE.bonus + enemyBonus - 3 : actor.enemy ? enemyBonus : CLASS[actor.heroClass].bonus + (actor.boons?.includes('aim') ? 1 : 0);
  const bonus = base+ridgeBonus(game,actor,target);
  const ac = armorOf(target) + (actor.enemy && coverFrom(game,target) ? COVER : 0);
  const sure = game.options.rules === 'simple' && (!profile || (profile.sureHits && !actor.enemy));
  return {bonus, ac, sure, minimum: sure ? 2 : Math.max(2, Math.min(20, ac - bonus))};
}

/** Inspiration is logged before the luck check. Count its event even when previewing
    the next roll, without changing the log or consuming a random number. */
export function strikeSetup(game: GameState, actor: Actor) {
  const inspired = !!actor.inspired;
  const lucky = !actor.enemy && gameMasterDisposition(game.options.creation?.narrator) === 'mischievous'
    && hash(`${game.options.seed}|luck|${actor.id}|${game.eventSequence + Number(inspired)}`) % 6 === 0;
  return {inspired, lucky};
}

/** Two sources of advantage still roll two dice. Guard cancels advantage. */
export function attackMode(actor: Actor, target: Actor, ability: boolean, bonus = false) {
  const advantage = (ability && actor.heroClass === 'ranger') || !!actor.inspired || bonus;
  if (advantage === target.guarding) return 'normal';
  return advantage ? 'advantage' : 'disadvantage';
}

export function attackPower(game: GameState, actor: Actor, target: Actor, ability: boolean) {
  const sneak = ability && actor.heroClass === 'rogue' && flanked(game, actor, target);
  const extra = !ability ? 0 : actor.heroClass === 'knight' ? 5 : actor.heroClass === 'rogue' ? (sneak ? 7 : 2) : 4;
  const assist = openingFrom(game,actor,target);
  return {sneak, assist, extra: extra + emberBonus(game,actor) + relicDamage(actor,target) + (assist?FOLLOW_UP:0)};
}

/** Returns the actor actually struck (a shield wall can redirect the blow), or undefined on a miss. */
function strike(game: GameState, actor: Actor, target: Actor, ability: boolean, extra: StrikeExtra = {}): Actor | undefined {
  const stats = CLASS[actor.heroClass];
  // Shield wall: an enemy blow aimed at a guarded ally lands on the guardian while they stand beside them.
  const guardian = actor.enemy && target.guardedBy ? localActors(game).find(a => a.id === target.guardedBy && !a.defeated && a.hp > 0 && manhattan(a, target) <= 1) : undefined;
  if (guardian) { event(game, 'action', `${guardian.name} steps in front of ${target.name} and takes the blow.`, guardian.id); target = guardian; }
  const {inspired, lucky} = strikeSetup(game, actor);
  const power = attackPower(game, actor, target, ability);
  const cover = actor.enemy ? coverFrom(game,target) : undefined;
  const team = {...(power.assist?{assistedBy:power.assist.id}:{}),...(cover?{coveredBy:cover.id}:{})};
  const credit = power.assist ? ` Follow-up with ${power.assist.name}.` : cover ? ` ${cover.name} provides cover (+${COVER} AC).` : '';
  const mode = attackMode(actor, target, ability, !!extra.advantage || lucky || !!power.assist);
  if(power.assist)delete target.openedBy;
  if (inspired) { actor.inspired = false; event(game, 'action', `${actor.name} attacks with inspiration (advantage).`, actor.id); }
  if (lucky) event(game, 'action', `A lucky break gives ${actor.name} advantage on this strike.`, actor.id);
  const first = die(game, 20);
  const second = mode === 'normal' ? first : die(game, 20);
  const roll = mode === 'advantage' ? Math.max(first, second) : mode === 'disadvantage' ? Math.min(first, second) : first;
  const profile = tactical(game) ? profileOf(game) : undefined;
  const {bonus, ac, sure, minimum} = attackCheck(game, actor, target);
  const hit = roll >= minimum;
  actor.actionUsed = true;
  if (ability) actor.abilityUses--;
  if (!hit) {
    event(game, 'roll', `${actor.name} rolls ${roll}${!sure ? ` + ${bonus} vs AC ${ac}` : ''} and misses ${target.name}.${credit}`, actor.id, roll, {targetId:target.id,action:ability?'ability':'attack',hit:false,critical:false,damage:0,bonus,ac,...team});
    return undefined;
  }
  const damageDie = actor.keeper ? KEEPER_STRIKE.die : actor.enemy ? profile?.enemyDie ?? 4 : stats.die;
  let damage = die(game, damageDie) + (actor.keeper ? KEEPER_STRIKE.plus + (profile ? profile.enemyPlus - 1 : 0) : actor.enemy ? profile?.enemyPlus ?? 1 : 3);
  if (actor.enemy) damage += gameMasterPolicy(game.options.creation?.narrator)?.enemyDamage ?? 0;
  if (actor.role === 'minion') damage = Math.max(1, Math.ceil(damage / 2));
  if (actor.enemy && profile) damage = Math.max(1, damage - fightScale(allActors(game).filter(a => !a.enemy).length).softer);
  if (roll === 20) damage += die(game, damageDie);
  if (extra.extraDie) damage += die(game, damageDie);
  const sneak = power.sneak;
  damage += power.extra;
  const rune = chapterRune(game,actor);
  if (rune?.rune === 'ember') rune.spent = true;
  if (game.options.rules === 'simple' && target.guarding) damage = Math.max(1, Math.floor(damage / 2));
  target.hp = Math.max(0, target.hp - damage);
  event(game, 'roll', `${actor.name} ${extra.verb ?? (sneak ? 'strikes from the flank at' : ability ? 'uses a special attack on' : 'hits')} ${target.name} for ${damage} damage${roll === 20 ? ' — critical hit!' : '.'} (d20: ${roll})${credit}`, actor.id, roll, {targetId:target.id,action:ability?'ability':'attack',hit:true,critical:roll===20,damage,bonus,ac,...team});
  if (actor.relic==='boots') actor.movement+=2;
  if (!power.assist) offerOpening(game,actor,target);
  const burst=ability?burstTargets(game,actor,target):[];
  afterDamage(game,target);
  for(const other of burst){
    const amount=burstDamage(other);
    event(game,'action',`${actor.name}’s arcane burst jumps to ${other.name} for ${amount} damage${other.rooted?' through the roots':''}.`,actor.id);
    wound(game,other,amount);
  }
  return target;
}

function afterDamage(game:GameState, target:Actor) {
  if (target.hp===0) return fall(game,target);
  const message=reactToWound(game,target);
  if (message) event(game,'action',message,target.id);
}

/** Health reaches zero: enemies are defeated (a Keeper with its own line), heroes go down. */
function fall(game: GameState, target: Actor) {
  if(teamTactics(game)){
    delete target.openedBy;
    if(!target.enemy)for(const foe of allActors(game))if(foe.openedBy===target.id)delete foe.openedBy;
  }
  target.defeated = target.enemy;
  target.deathSuccesses = 0; target.deathFailures = 0;
  if (target.keeper) { delete target.plan; delete target.exposed; }
  const result = event(game, 'action', target.keeper ? KEEPER_PROFILE[target.keeper].defeat(target.name) : `${target.name} ${target.enemy ? 'is defeated.' : 'is down! Healing light can get them back up.'}`, target.id);
  if (result.round !== undefined) result.outcome = target.enemy ? 'defeated' : 'down';
}

/** Companions follow when their area would otherwise be left without a human. */
function travelersFor(game: GameState, actor: Actor): Actor[] {
  const party = localActors(game).filter(a => !a.enemy && a.id !== actor.id);
  return [actor, ...party.filter(a => a.bot && !party.some(hero => !hero.bot))];
}

function chapterBoard(game: GameState, scene: number) {
  const chapter: GameState = {...game, scene, actors: game.actors.filter(a => !a.enemy).map(a => ({...a})),
    events: [], realmEventScene: undefined,
    structure: game.structure && {plan: game.structure.plan, site: null, room: -1, clearedRooms: []}};
  if (chapter.structure?.plan === undefined && chapter.structure) delete chapter.structure.plan;
  setupScene(chapter);
  return chapter;
}

function enableTravel(game: GameState) {
  const parked = game.structure?.chapter;
  game.travel = {boards: {}, furthestScene: game.scene};
  const direction = game.story?.direction;
  if (direction?.endAfterChapter) direction.endingScene ??= game.scene;
  for (const actor of game.actors.filter(a => !a.enemy)) {
    moveToBoard(game, actor);
    if (game.scene) actor.reachedScene = game.scene;
  }
  if (parked && game.structure) {
    const structure = {...game.structure, room: -1};
    delete structure.chapter;
    game.travel.boards[`${game.scene}:-1`] = {...snapshotBoard(game), ...parked, structure};
    delete game.structure.chapter;
    game.turnOrder = [...new Set([...parked.turnOrder, ...game.turnOrder])];
  }
}

function changeChapter(game: GameState, actor: Actor, step: -1 | 1) {
  const travel = game.travel!;
  const scene = game.scene + step, key = `${scene}:-1`;
  const travelers = travelersFor(game, actor);
  const isNew = scene > travel.furthestScene;
  const chapter = travel.boards[key] ? undefined : chapterBoard(game, scene);
  if (chapter) {
    if (isNew) {
      travel.furthestScene = scene;
      game.rng = chapter.rng;
      game.turnOrder.push(...chapter.turnOrder.filter(id => !game.turnOrder.includes(id)));
    } else {
      // Older saves only kept the current chapter. Restore the earlier map as already cleared.
      chapter.chest.opened = true;
      chapter.objective = 'The shard is collected. Follow the road to another chapter.';
      chapter.realmEventScene = scene;
      for (const enemy of chapter.actors.filter(a => a.enemy)) { enemy.hp = 0; enemy.defeated = true; }
    }
    travel.boards[key] = snapshotBoard(chapter);
  }
  switchBoard(game, key);
  if (isNew && chapter && travelers.length === game.actors.filter(a => !a.enemy).length) {
    for (const hero of travelers) {
      // Object.assign cannot copy the deletion made by recoverHero.
      if(fieldTactics(game))delete hero.techniqueUsed;
      Object.assign(hero, chapter.actors.find(a => a.id === hero.id), {reachedScene: scene});
      moveToBoard(game, hero);
    }
    game.turnOrder = chapter.turnOrder;
    game.activeActorId = chapter.activeActorId;
    game.round = chapter.round;
  } else {
    placeTravelers(game, travelers, step === 1 ? CHAPTER_ENTRY : game.exit);
    for (const hero of travelers) {
      if (scene <= (hero.reachedScene ?? 0)) continue;
      recoverHero(game, hero);
      if (hasWaystones(game)) offerBoons(game, hero);
      hero.reachedScene = scene;
    }
  }
  if (isNew && chapter) {
    if(fieldTactics(game))(game.chapterStart??={})[scene]=game.round;
    event(game, 'system', `${travelers.map(hero => hero.name).join(', ')} reach a new chapter and recover some health, powers and supplies.`, actor.id);
    for (const opening of chapter.events) event(game, opening.kind, opening.text);
    const consequence=chapterConsequence(game);
    if(consequence)event(game,'system',consequence);
  } else {
    event(game, 'story', `${actor.name} ${step === 1 ? 'travels to' : 'returns to'} ${game.sceneName}.`, actor.id);
  }
}

function travelPassage(game: GameState, actor: Actor, passage: Passage) {
  if (passage.id === PREVIOUS_CHAPTER) { changeChapter(game, actor, -1); return; }
  const previous = game.structure!.room;
  const key = `${game.scene}:${passage.id}`;
  const travelers = travelersFor(game, actor);
  if (!game.travel!.boards[key]) {
    const room = prepareRoom(game, passage.id);
    addRoomGuardian(room);
    game.travel!.boards[key] = snapshotBoard(room);
  }
  const returning = currentRoom(game)?.parent === passage.id;
  switchBoard(game, key);
  placeTravelers(game, travelers, structureArrival(game, previous));
  const room = currentRoom(game);
  event(game, 'story', returning ? `${actor.name} returns to ${boardName(game)}.`
    : `${actor.name} enters ${room!.name}. ${room!.description}`, actor.id);
}

function addRoomGuardian(game: GameState) {
  const room = currentRoom(game), structure = game.structure;
  if (!room?.guarded || !structure || structure.clearedRooms.includes(structure.room)) return;
  const profile = tactical(game) ? profileOf(game) : undefined;
  const hp = enemyHealth(game,(game.options.rules === 'simple' ? 8 : 10) + game.scene * 2 + (profile?.enemyHp ?? 0));
  const guardian = makeEnemy(`guardian-${game.scene}-${structure.room}`, ENEMIES[game.options.biome][0], {x: 14, y: 7},
    {hp, ac: profile ? profile.enemyAc[game.options.rules] : game.options.rules === 'simple' ? 10 : 12, speed: 4 + (gameMasterPolicy(game.options.creation?.narrator)?.enemySpeed ?? 0), heroClass: 'knight', color: '#9ead7e'});
  game.actors.push(guardian);
  game.turnOrder.push(guardian.id);
  game.objective = 'Defeat the room’s guardian to use its passages.';
}

function perform(game: GameState, actor: Actor, action: GameAction) {
  if (action.type === 'move') {
    if (!Number.isInteger(action.x) || !Number.isInteger(action.y)) throw new Error('Choose a square on the board.');
    const routes=search(game,actor),at=key(action.x,action.y);
    const distance = routes.distances.get(at);
    if (distance === undefined || distance < 1) throw new Error('That square is blocked or beyond your remaining movement.');
    actor.x = action.x; actor.y = action.y; actor.movement -= distance;
    const steps=routes.lengths.get(at)!;
    const move = event(game, 'action', `${actor.name} moves ${steps * 5} feet${distance>steps?` through thorns (${distance} movement)`:''}.`, actor.id);
    if (move.round !== undefined) move.steps = steps;
    if(distance>steps)move.moveCost=distance;
  } else if (action.type === 'attack' || action.type === 'ability') {
    if (actor.actionUsed) throw new Error('Your action is used. You can still move or end your turn.');
    if (action.type === 'ability' && actor.abilityUses < 1) throw new Error('No ability uses left in this encounter.');
    const target = getValidTargets(game, actor, action.type === 'ability').find(a => a.id === action.targetId);
    if (!target) throw new Error('Choose a valid target in range with a clear line of sight.');
    const cls = actor.heroClass, own = action.type === 'ability' && !actor.enemy;
    if (own && cls === 'cleric') {
      const amount = Math.min(target.maxHp - target.hp, die(game, 8) + 7);
      target.hp += amount; target.deathSuccesses = 0; target.deathFailures = 0;
      actor.abilityUses--; actor.actionUsed = true;
      event(game, 'action', `${actor.name}'s healing light restores ${amount} HP to ${target.name}.`, actor.id);
    } else if (own && cls === 'guardian') {
      target.guardedBy = actor.id; actor.abilityUses--; actor.actionUsed = true;
      event(game, 'action', `${actor.name} raises a shield wall beside ${target.name}. Blows meant for them land on ${actor.name} until their next turn.`, actor.id);
    } else if (own && cls === 'bard') {
      target.inspired = true; actor.abilityUses--; actor.actionUsed = true;
      event(game, 'action', `${actor.name}'s song inspires ${target.name}. Their next attack has advantage.`, actor.id);
    } else if (own && cls === 'druid') {
      target.rooted = true; actor.abilityUses--; actor.actionUsed = true;
      event(game, 'action', `Roots burst from the ground and hold ${target.name} in place for a round.`, actor.id);
    } else strike(game, actor, target, action.type === 'ability');
  } else if (action.type === 'technique') {
    if (!tactical(game) || actor.enemy) throw new Error('That action is not supported.');
    if (actor.techniqueUsed) throw new Error('Your technique is spent until the next chapter.');
    if (!canUseTechnique(game, actor)) throw new Error('There is no fight to use a technique in.');
    if ((game.tactics ?? 0) >= 2 && areaTechniqueFoes(game, actor)?.length === 0) {
      throw new Error(`Move within ${TECHNIQUE[actor.heroClass].range} tiles of a foe first.`);
    }
    const kind = TECHNIQUE[actor.heroClass].target;
    const target = kind === 'none' ? undefined : techniqueTargets(game, actor).find(a => a.id === action.targetId);
    if (kind !== 'none' && !target) throw new Error(kind === 'ally' ? 'Choose an ally within reach.' : 'Choose a foe within reach.');
    performTechnique(game, actor, target);
  } else if (action.type === 'break') {
    event(game,'action',clearPassage(game,actor),actor.id);
  } else if (action.type === 'trial') {
    const result=resolveTrial(game,actor,action,()=>die(game,20));
    event(game,'roll',`${result.outcome} (${result.roll} + ${result.bonus} = ${result.roll+result.bonus} vs DC ${result.dc})`,actor.id,result.roll).check=result.check;
  } else if (action.type === 'decide') {
    event(game,'action',resolveDecision(game,actor,action.choice),actor.id);
  } else if (action.type === 'equip') {
    event(game,'action',equip(game,actor,action.relic),actor.id);
  } else if (action.type === 'activate') {
    event(game,'action',activateSite(game,actor,action.site),actor.id);
  } else if (action.type === 'attune') {
    event(game, 'action', attune(game, actor, action.rune), actor.id);
  } else if (action.type === 'boon') {
    if (actor.enemy || !actor.boonOffer?.includes(action.boon)) throw new Error('Choose one of the gifts on offer.');
    applyBoon(game, actor, action.boon);
  } else if (action.type === 'interact' && goalTarget(game, actor) !== undefined) {
    if (actor.actionUsed) throw new Error('Your action is used.');
    actOnGoal(game, actor, goalTarget(game, actor)!);
  } else if (action.type === 'guard') {
    if (actor.actionUsed) throw new Error('Your action is already used.');
    actor.guarding = true; actor.actionUsed = true;
    const gain=actor.relic==='mantle'&&!isEncounterClear(game)?Math.min(3,actor.maxHp-actor.hp):0;
    actor.hp+=gain;
    const allies=alliesBeside(game,actor);
    const protectedNames=allies.map(a=>a.name).join(', ');
    event(game, 'action', `${actor.name} guards until their next turn. Attacks against them have disadvantage.${allies.length?` ${protectedNames} gain +${COVER} AC while adjacent.`:''}${gain?` Moss mantle restores ${gain} HP.`:''}`, actor.id);
  } else if (action.type === 'potion') {
    if (actor.actionUsed) throw new Error('Drinking a potion uses your action.');
    if (actor.potions < 1) throw new Error('You have no healing potions left.');
    if (actor.hp === actor.maxHp) throw new Error('You are already at full health.');
    const amount = Math.min(actor.maxHp - actor.hp, die(game, 4) + die(game, 4) + 6 + (actor.boons?.includes('tonic') ? 3 : 0));
    actor.hp += amount; actor.potions--; actor.actionUsed = true;
    event(game, 'action', `${actor.name} drinks a potion and recovers ${amount} HP.`, actor.id);
  } else if (action.type === 'passage') {
    const passage = passagesFor(game).find(p => p.id === action.passageId);
    if (!passage || actor.enemy) throw new Error('Choose a passage on this board.');
    if (passage.id !== PREVIOUS_CHAPTER && !isEncounterClear(game)) throw new Error('Defeat the guardians before using a passage.');
    if (!canUsePassage(game, actor, passage)) throw new Error('Move next to the passage first.');
    if (game.travel) {
      travelPassage(game, actor, passage);
      evaluate(game);
      return;
    }
    const returning = currentRoom(game)?.parent === passage.id;
    visitPassage(game, actor, passage);
    const room = currentRoom(game);
    addRoomGuardian(game);
    event(game, 'story', returning
      ? `${actor.name} leads the party back to ${room?.name ?? game.sceneName}.`
      : `${actor.name} leads the party into ${room!.name}. ${room!.description}`, actor.id);
  } else if (action.type === 'interact') {
    if (currentRoom(game)) throw new Error('Return to the chapter to collect its lantern shard.');
    if (!isEncounterClear(game)) throw new Error('Defeat the guardians before opening the shard chest.');
    if (game.chest.opened) throw new Error('The shard is collected. Head to the gateway.');
    if (!getQuestAction(game, actor)?.available) throw new Error('Move next to the chest first.');
    playRealmEvent(game, false);
    game.chest.opened = true; game.relics++;
    const supplies = gameMasterDisposition(game.options.creation?.narrator) !== 'severe';
    let reward = supplies ? ', and everyone finds a fresh potion.' : '.';
    if (game.chestLimit) {
      const recipients = game.actors.filter(a => supplies && !a.enemy && a.potions < 3);
      for (const hero of recipients) hero.potions++;
      reward = !supplies ? '. No potions inside.' : !recipients.length ? '. All potion packs are full.' :
        `. +1 potion each for ${recipients.map(a => a.name).join(', ')}.`;
    } else if (supplies) {
      for (const a of game.actors.filter(a => !a.enemy)) a.potions = Math.min(3, a.potions + 1);
    }
    event(game, 'story', `${actor.name} lifts a lantern shard from the chest. ${game.relics} of ${storyGoal(game)} recovered! The gateway flickers awake${reward}${decisionEcho(game)}`, actor.id);
    game.objective = 'Bring the lantern shard to the glowing gateway.';
  } else if (action.type === 'advance') {
    if (currentRoom(game)) throw new Error('Return to the chapter to use its gateway.');
    if (!isEncounterClear(game) || !game.chest.opened) throw new Error('Collect the lantern shard before leaving.');
    if (!getQuestAction(game, actor)?.available) throw new Error('Move next to the glowing gateway first.');
    rememberChapter(game);
    if (game.scene >= storyGoal(game)-1) {
      game.status = 'victory';
      const plannedChapters=game.options.duration==='short'?1:game.options.duration==='long'?5:3;
      const endingEarly=!!game.story?.direction?.endAfterChapter&&game.relics<plannedChapters;
      game.objective = endingEarly?'The gathered light is safe. Adventure complete!':'The lantern is whole. Adventure complete!';
      event(game, 'story', bossWords(game, game.story?.direction?.endAfterChapter?'Your party brings the gathered light home. The remaining paths can wait: tonight, the friends you protected have a beacon again. Adventure complete!':storyGoal(game)===3?'Three shards become one warm light. The Hollow Keeper fades, the paths bloom again, and your party carries a new story home. Adventure complete!':`${game.relics===1?'One recovered shard shines':`${game.relics} shards shine`} with warm light. The Hollow Keeper fades, the paths bloom again, and your party carries a new story home. Adventure complete!`));
      // A planned story payoff becomes an outcome only after legal victory.
      if(!endingEarly&&game.story?.campaign.resolution)event(game,'story',game.story.campaign.resolution);
    } else if (game.travel) {
      changeChapter(game, actor, 1);
    } else {
      game.scene++;
      const minimum = gameMasterPolicy(game.options.creation?.narrator)?.minimumPotions ?? 2;
      const topUp = !tactical(game) || profileOf(game).potionTopUp;
      event(game, 'system', topUp ? `The party takes a breather: some health restored, powers refreshed, and at least ${minimum === 1 ? 'one potion' : minimum === 3 ? 'three potions' : 'two potions'} each.`
        : 'The party takes a breather: some health restored, powers and techniques refreshed.');
      setupScene(game);
      const consequence=chapterConsequence(game);
      if(consequence)event(game,'system',consequence);
    }
  } else if (action.type === 'end') {
    nextTurn(game);
  } else throw new Error('That action is not supported.');
  evaluate(game);
  refreshIntents(game);
}

/** Apply a human-controlled action to a copy. Invalid requests never mutate the input. */
export function applyAction(game: GameState, actorPlayerId: string, action: GameAction, allowTravel = true): GameState {
  if (game.status !== 'playing') throw new Error('This adventure is over. Start a new one to play again.');
  const active = game.actors.find(a => a.id === game.activeActorId);
  if (!active || active.playerId !== actorPlayerId || active.bot || active.enemy) throw new Error('It is not your turn.');
  if (active.hp <= 0 || active.defeated) throw new Error('Your hero is down and cannot act.');
  const copy = structuredClone(game);
  if (allowTravel && !copy.travel && (action.type === 'advance' || action.type === 'passage')) enableTravel(copy);
  perform(copy, copy.actors.find(a => a.id === active.id)!, action);
  return copy;
}

type FrameObserver=(game:GameState)=>void;
function approach(game: GameState, actor: Actor, target: { x: number; y: number }, desiredRange: number, observe?:FrameObserver) {
  const candidates = search(game, actor).positions;
  let best = candidates.sort((a, b) => {
    const score = (p: { x: number; y: number }) => Math.max(0, manhattan(p, target) - desiredRange) * 100 + (hasLineOfSight(game, p, target) ? 0 : 20) + manhattan(actor, p);
    return score(a) - score(b);
  })[0];
  // A wall can make the closest tile a dead end. Follow a legal route to a firing
  // position, even when that means backing away or engaging a different foe.
  if ((game.tactics ?? 0) >= 2 && !actor.enemy && actor.bot && actor.movement > 0 &&
      'enemy' in target && target.enemy && manhattan(best, actor) === 0 && !getValidTargets(game, actor).length) {
    const routes = search(game, actor, game.width * game.height);
    let step = routes.positions.find(p => getValidTargets(game, {...actor, ...p}).length);
    while (step && (routes.distances.get(key(step.x, step.y)) ?? Infinity) > actor.movement) {
      step = routes.parents.get(key(step.x, step.y));
    }
    if (step) best = step;
  }
  if (best && (best.x !== actor.x || best.y !== actor.y)) {perform(game, actor, { type: 'move', ...best });observe?.(structuredClone(game));}
}

function botTurn(game: GameState, actor: Actor, observe?:FrameObserver) {
  if (actor.keeper && keeperTurn(game, actor, observe)) return;
  if (actor.enemy && actor.role && tactical(game)) { foeTurn(game, actor, observe); return; }
  if (!actor.enemy && isEncounterClear(game)) {
    if (currentRoom(game)) return;
    if (game.travel && game.chest.opened && game.actors.some(a => !a.enemy && !a.bot)) return;
    const destination = game.chest.opened ? game.exit : game.chest;
    approach(game, actor, destination, 1, observe);
    if (manhattan(actor, destination) <= 1) perform(game, actor, { type: game.chest.opened ? 'advance' : 'interact' });
    return;
  }
  if (!actor.enemy) botTechnique(game, actor);
  if (!actor.enemy && botGoal(game, actor, observe)) return;
  if (!actor.enemy && actor.abilityUses > 0 && supportTurn(game, actor, observe)) return;
  if (!actor.enemy && actor.heroClass === 'cleric' && actor.abilityUses > 0) {
    const ally = localActors(game).filter(a => !a.enemy && !a.defeated && a.hp < a.maxHp * 0.65).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (ally) {
      approach(game, actor, ally, 4, observe);
      if (getValidTargets(game, actor, true).some(a => a.id === ally.id)) { perform(game, actor, { type: 'ability', targetId: ally.id }); return; }
    }
  }
  if (!actor.enemy && actor.hp < actor.maxHp * 0.35 && actor.potions > 0) { perform(game, actor, { type: 'potion' }); return; }
  const enemies = localActors(game).filter(a => a.enemy !== actor.enemy && a.hp > 0 && !a.defeated);
  const target = enemies.sort((a, b) => manhattan(actor, a) - manhattan(actor, b) || a.hp - b.hp)[0];
  if (!target) return;
  approach(game, actor, target, CLASS[actor.heroClass].range, observe);
  if (!actor.enemy) botTechnique(game, actor);
  const available = getValidTargets(game, actor).sort((a, b) =>
    Number(!!openingFrom(game,actor,b))-Number(!!openingFrom(game,actor,a)) || a.hp - b.hp);
  if (available.length) {
    const cls = actor.heroClass;
    const special = !actor.enemy && actor.abilityUses > 0 && available[0].hp > 7
      && (cls === 'knight' || cls === 'ranger' || cls === 'mage' || (cls === 'rogue' && flanked(game, actor, available[0])));
    perform(game, actor, { type: special ? 'ability' : 'attack', targetId: available[0].id });
  } else if (!actor.actionUsed && !actor.keeper) perform(game, actor, { type: 'guard' });
}

/* The Hollow Keepers (RULES.md). A Keeper never guards. On one turn it announces its signature attack and the
   marked tiles are stored on it; on its next turn that stored plan resolves exactly as drawn, and the turn after is
   an ordinary approach and strike. Heroes who leave the marked tiles in between avoid the attack. */
function keeperBoard(game: GameState, actor: Actor): KeeperBoard {
  return { inside: c => c.x >= 0 && c.y >= 0 && c.x < game.width && c.y < game.height,
    wall: c => game.tiles[c.y * game.width + c.x]?.kind === 'wall',
    free: c => walkable(game, c.x, c.y) && !occupied(game, c.x, c.y, actor.id), refuge: c => isRefuge(game, c.x, c.y) };
}
const standing = (game: GameState) => localActors(game).filter(a => !a.enemy && a.hp > 0 && !a.defeated);

function keeperPlan(game: GameState, actor: Actor): KeeperPlan | null {
  const move = KEEPER_PROFILE[actor.keeper!].move, heroes = standing(game), board = keeperBoard(game, actor);
  return move === 'hunt' ? planHunt(actor, heroes, board, game.round) : move === 'breath' ? planBreath(actor, heroes, board, game.round)
    : move === 'tide' ? planTide(actor, heroes, board, game.round) : null;
}

/** Returns true when the Keeper's turn is spent; false hands it to the ordinary approach and strike (without guarding). */
function keeperTurn(game: GameState, actor: Actor, observe?: FrameObserver): boolean {
  const profile = KEEPER_PROFILE[actor.keeper!];
  if (actor.plan) {
    const plan = actor.plan; delete actor.plan; actor.keeperRest = true;
    releaseKeeperPlan(game, actor, plan, observe);
    actor.actionUsed = true; actor.movement = 0;
    return true;
  }
  if (actor.keeperRest || !profile.move) { delete actor.keeperRest; return false; }
  let plan = keeperPlan(game, actor);
  if (!plan) {
    const nearest = standing(game).sort((a, b) => manhattan(actor, a) - manhattan(actor, b) || a.hp - b.hp)[0];
    if (!nearest) return false;
    approach(game, actor, nearest, profile.move === 'breath' ? 3 : 1, observe);
    plan = keeperPlan(game, actor);
  }
  if (!plan) return false;
  actor.plan = plan; actor.actionUsed = true;
  const target = localActors(game).find(a => a.id === plan.targetId);
  event(game, 'action', `${actor.name} ${profile.announce!(target?.name ?? 'the party')}`, actor.id);
  return true;
}

/** Damage from marked ground: no attack roll. Guarding halves it. */
function scorch(game: GameState, target: Actor, damage: number, source: string) {
  if (target.guarding) damage = Math.max(1, Math.floor(damage / 2));
  target.hp = Math.max(0, target.hp - damage);
  event(game, 'action', `${source} catches ${target.name} for ${damage} damage${target.guarding ? ' (guarded)' : ''}.`, target.id);
  if (target.hp === 0) fall(game, target);
}

function releaseKeeperPlan(game: GameState, actor: Actor, plan: KeeperPlan, observe?: FrameObserver) {
  const profile = KEEPER_PROFILE[actor.keeper!];
  const free = (c: { x: number; y: number }) => walkable(game, c.x, c.y) && !occupied(game, c.x, c.y, actor.id);
  if (plan.move === 'hunt') {
    // The wolf runs the stored route, stopping short of anything now in the way. It never chooses a new target.
    for (const c of plan.route ?? []) { if (!free(c) || isRefuge(game, c.x, c.y)) break; actor.x = c.x; actor.y = c.y; }
    event(game, 'action', `${actor.name} ${profile.release}`, actor.id);
    observe?.(structuredClone(game));
    const target = localActors(game).find(a => a.id === plan.targetId);
    if (target && target.hp > 0 && !target.defeated && onTiles(plan.tiles, target) && manhattan(actor, target) <= 1)
      strike(game, actor, target, false, { advantage: true, extraDie: true, verb: profile.verb });
    else {
      actor.exposed = true;
      const sheltered = target && target.hp > 0 && !target.defeated && isRefuge(game, target.x, target.y);
      event(game, 'action', sheltered ? `${target.name} reaches the shrine’s light. ${actor.name} skids to a halt at its edge and is exposed until its next turn.`
        : `The pounce lands on empty ground. ${actor.name} is exposed until its next turn.`, actor.id);
    }
  } else if (plan.move === 'breath') {
    event(game, 'action', `${actor.name} ${profile.release}`, actor.id);
    const caught = standing(game).filter(h => onTiles(plan.tiles, h));
    if (!caught.length) event(game, 'action', profile.empty!, actor.id);
    for (const hero of caught) scorch(game, hero, die(game, 6) + die(game, 6) + 3, profile.source!(0));
  } else {
    event(game, 'action', `${actor.name} ${profile.release}`, actor.id);
    const arcs = plan.arcs ?? [];
    for (let i = 0; i < arcs.length; i++) {
      if (i > 0) {
        // Each later arc follows a two-tile step; if either tile is now blocked, the tide ends there.
        const to = plan.route?.[i - 1], mid = to && { x: (actor.x + to.x) / 2, y: (actor.y + to.y) / 2 };
        if (!to || !mid || !free(mid) || !free(to)) break;
        actor.x = to.x; actor.y = to.y; observe?.(structuredClone(game));
      }
      for (const hero of standing(game).filter(h => onTiles(arcs[i], h))) scorch(game, hero, die(game, 8) + 2, profile.source!(i));
    }
  }
}

/* Tactics edition foes (RULES.md › Foes). Each ordinary foe announces what it will do on its next turn, and keeps to
   it unless the plan becomes impossible (its mark falls or leaves the board) or a hero's technique changes it. Planning
   uses no dice, so replays rebuild the same intents. */
const MEND_RANGE = 4;
const foesOf = (game: GameState) => localActors(game).filter(a => a.enemy && a.hp > 0 && !a.defeated);
function validIntent(game: GameState, actor: Actor, intent: Intent) {
  if (intent.kind === 'call') return actor.abilityUses > 0 && (!teamTactics(game)||!foesOf(game).some(a=>a.role==='minion'));
  const target = localActors(game).find(a => a.id === intent.targetId);
  if (!target || target.hp <= 0 || target.defeated) return false;
  return intent.kind === 'mend' ? target.enemy && target.hp < target.maxHp && actor.abilityUses > 0 : !target.enemy;
}
function planIntent(game: GameState, actor: Actor, exclude?: string): Intent | undefined {
  const heroes = standing(game).filter(h => h.id !== exclude);
  if (!heroes.length) return undefined;
  if (actor.role === 'mender' && actor.abilityUses > 0) {
    const hurt = foesOf(game).filter(a => a.hp < a.maxHp * 0.6).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.id.localeCompare(b.id))[0];
    if (hurt) return {kind: 'mend', targetId: hurt.id};
  }
  if (actor.role === 'caller' && actor.abilityUses > 0 && actor.intent?.kind !== 'call'
    && foesOf(game).filter(a => a.role === 'minion').length < (teamTactics(game)?1:2)) return {kind: 'call'};
  const near = (a: Actor, b: Actor) => manhattan(actor, a) - manhattan(actor, b) || a.hp - b.hp || a.id.localeCompare(b.id);
  const order = actor.role === 'skirmisher' ? (a: Actor, b: Actor) => a.hp / a.maxHp - b.hp / b.maxHp || near(a, b)
    : actor.role === 'archer' ? (a: Actor, b: Actor) => armorOf(a) - armorOf(b) || a.hp / a.maxHp - b.hp / b.maxHp || near(a, b) : near;
  return {kind: 'strike', targetId: [...heroes].sort(order)[0].id};
}
/** Give every ordinary foe on the board a plan it can still carry out. */
function refreshIntents(game: GameState) {
  if (!tactical(game)) return;
  for (const foe of foesOf(game)) {
    if (!foe.role) continue;
    if (!foe.intent || !validIntent(game, foe, foe.intent)) {
      const intent = planIntent(game, foe);
      if (intent) foe.intent = intent; else delete foe.intent;
    }
  }
}

/** Push an actor straight away from a point. Returns true if it slammed into something before going the full distance. */
function push(game: GameState, target: Actor, from: { x: number; y: number }, squares: number) {
  const path=pushPath(game,target,from,squares);
  target.x=path.x;target.y=path.y;
  if(path.wall){
    breakWall(game,path.wall);
    event(game,'action',`${target.name} crashes through the cracked obstacle. The way is open.`,target.id);
  }
  if(path.thorns){
    event(game,'action',`Thorns catch ${target.name} for ${THORN_DAMAGE} damage.`,target.id);
    wound(game,target,THORN_DAMAGE);
  }
  return path.slammed;
}
function wound(game: GameState, target: Actor, damage: number) {
  target.hp = Math.max(0, target.hp - damage);
  afterDamage(game,target);
}

function foeTurn(game: GameState, actor: Actor, observe?: FrameObserver) {
  // Roots also stop a skirmisher's free retreat. Preserve earlier replays.
  const canRetreat = !hasLandmarks(game) || actor.movement>0;
  const intent = actor.intent && validIntent(game, actor, actor.intent) ? actor.intent : planIntent(game, actor);
  if (intent?.kind === 'mend') {
    const ally = localActors(game).find(a => a.id === intent.targetId)!;
    if (manhattan(actor, ally) > MEND_RANGE) approach(game, actor, ally, MEND_RANGE, observe);
    if (manhattan(actor, ally) <= MEND_RANGE) {
      const amount = Math.min(ally.maxHp - ally.hp, die(game, 6) + 2);
      ally.hp += amount; actor.abilityUses--; actor.actionUsed = true;
      event(game, 'action', `${actor.name} mends ${ally.id === actor.id ? 'itself' : ally.name} for ${amount} health.`, actor.id);
    }
  } else if (intent?.kind === 'call') {
    const spot = neighbors(actor.x, actor.y).find(c => walkable(game, c.x, c.y) && !occupied(game, c.x, c.y));
    if (spot) {
      const called = 2 - actor.abilityUses, base = actor.name.replace(/ \d+$/, '');
      const minion = makeEnemy(`${actor.id}-called-${called}`, `Called ${base}`, spot, {hp: enemyHealth(game,2 + game.scene * 2,true), ac: actor.ac - 2, speed: 4,
        heroClass: 'knight', color: actor.color, role: 'minion', ...(actor.realmArt ? {realmArt: actor.realmArt} : {}), ...(actor.portrait ? {portrait: actor.portrait} : {})});
      minion.intent = planIntent(game, minion);
      game.actors.push(minion);
      game.turnOrder.splice(game.turnOrder.indexOf(actor.id) + 1, 0, minion.id);
      actor.abilityUses--; actor.actionUsed = true;
      event(game, 'action', `${actor.name} calls a helper into the fight.`, actor.id);
      observe?.(structuredClone(game));
    }
  }
  if (!actor.actionUsed) {
    const marked = intent?.kind === 'strike' ? localActors(game).find(a => a.id === intent.targetId) : undefined;
    const target = marked ?? standing(game).sort((a, b) => manhattan(actor, a) - manhattan(actor, b) || a.hp - b.hp)[0];
    if (target) {
      approach(game, actor, target, CLASS[actor.heroClass].range, observe);
      const valid = getValidTargets(game, actor);
      const chosen = valid.find(a => a.id === target.id) ?? valid.sort((a, b) => a.hp - b.hp)[0];
      if (chosen) {
        const struck = strike(game, actor, chosen, false);
        if (struck && actor.role === 'brute' && struck.hp > 0 && !push(game, struck, actor, 1)) {
          event(game, 'action', `${actor.name} knocks ${struck.name} back a square.`, struck.id);
          observe?.(structuredClone(game));
        }
        if (actor.role === 'skirmisher' && canRetreat) {
          const away = search(game, actor, 2).positions.sort((a, b) => manhattan(b, chosen) - manhattan(a, chosen) || manhattan(actor, a) - manhattan(actor, b))[0];
          if (away && (away.x !== actor.x || away.y !== actor.y)) {
            observe?.(structuredClone(game));
            actor.x = away.x; actor.y = away.y;
            event(game, 'action', `${actor.name} darts away.`, actor.id);
          }
        }
      } else if (!actor.actionUsed) perform(game, actor, { type: 'guard' });
    }
  }
  const next = planIntent(game, actor);
  if (next) actor.intent = next; else delete actor.intent;
}

/* Tactics edition chapter goals (RULES.md › Chapter goals). A middle chapter's board carries one goal, chosen by seed:
   rifts that spill helpers until sealed, a lantern stone to hold, or a captive to free in time. */
function freeCellNear(game: GameState, p: Cell, taken: Cell[] = []): Cell | undefined {
  const blocked = (c: Cell) => taken.some(t => t.x === c.x && t.y === c.y) || (c.x === game.chest.x && c.y === game.chest.y) || (c.x === game.exit.x && c.y === game.exit.y);
  return game.tiles.filter(t => walkable(game, t.x, t.y) && !occupied(game, t.x, t.y) && !blocked(t) && !isRefuge(game, t.x, t.y))
    .sort((a, b) => manhattan(a, p) - manhattan(b, p) || a.y - b.y || a.x - b.x).map(t => ({x: t.x, y: t.y}))[0];
}
function placeGoal(game: GameState) {
  // Use all three objectives once on a long road, with six possible orders.
  const seed = game.options.seed;
  const first = hash(`${seed}|goal|1`) % GOAL_KINDS.length;
  const stride = 1 + hash(`${seed}|order`) % 2;
  const kind = hasWaystones(game) ? GOAL_KINDS[(first + stride * (game.scene - 1)) % GOAL_KINDS.length]
    : GOAL_KINDS[hash(`${seed}|goal|${game.scene}`) % GOAL_KINDS.length];
  const wanted = kind === 'rifts' ? [{x: 15, y: 3}, {x: 15, y: 11}] : kind === 'hold' ? [{x: 12, y: game.chest.y}] : [{x: 13, y: game.chest.y + 2}];
  const at: Cell[] = [];
  for (const p of wanted) { const c = freeCellNear(game, p, at); if (c) at.push(c); }
  if (!at.length) return;
  game.goal = {kind, at, progress: 0, need: kind === 'hold' ? 3 : kind === 'rescue' ? 5 : at.length, done: false, ...(kind === 'rifts' ? {sealed: at.map(() => false), spawned: 0} : {})};
  game.objective = kind==='rifts'&&teamTactics(game)
    ? 'Rifts replace fallen helpers each round. Stand beside each rift and use your action to seal it.'
    : GOAL_TEXT[kind].objective;
}
const goalLive = (game: GameState) => !!game.goal && !game.goal.done && !game.goal.failed && !currentRoom(game);

export function activeChapterGoal(game: GameState) {
  return goalLive(game) && !isEncounterClear(game) ? game.goal : undefined;
}

/** The goal cell a hero stands beside and can act on (a rift to seal, the captive to free), by index. */
function goalTarget(game: GameState, actor: Actor): number | undefined {
  const goal = activeChapterGoal(game);
  if (!goal || actor.enemy || actor.hp <= 0 || goal.kind === 'hold') return undefined;
  const i = goal.at.findIndex((c, i) => manhattan(actor, c) <= 1 && !goal.sealed?.[i]);
  return i < 0 ? undefined : i;
}
function rewardLight(game: GameState) {
  if ((game.lantern ?? 0) >= 90) return '';
  game.lantern = (game.lantern ?? 0) + 1;
  return ` The lantern gains a light (${game.lantern}).`;
}
function actOnGoal(game: GameState, actor: Actor, index: number) {
  const goal = game.goal!;
  actor.actionUsed = true;
  if (goal.kind === 'rifts') {
    goal.sealed![index] = true; goal.progress++;
    goal.done = goal.sealed!.every(Boolean);
    event(game, 'action', goal.done ? `${actor.name} seals the last rift.${rewardLight(game)}` : `${actor.name} seals a rift. ${goal.need - goal.progress} left open.`, actor.id);
  } else {
    goal.done = true;
    for (const hero of game.actors.filter(a => !a.enemy)) hero.potions = Math.min(3, hero.potions + 1);
    event(game, 'story', `${actor.name} frees the captive, who presses a potion into every hand before slipping away.${rewardLight(game)}`, actor.id);
  }
  if (goal.done) game.objective = 'Defeat the guardians, collect the lantern shard, then reach the gateway.';
}
/** At each new round: rifts spill helpers, the stone counts a round held, the captive's time runs down. */
function goalRound(game: GameState) {
  const goal = game.goal;
  if (!goalLive(game) || isEncounterClear(game)) return;
  if (goal!.kind === 'hold') {
    const stone = goal!.at[0], holder = standing(game).find(h => h.x === stone.x && h.y === stone.y);
    if (!holder) return;
    goal!.progress++;
    if (goal!.progress < goal!.need) { event(game, 'action', `${holder.name} holds the lantern stone: ${goal!.progress} of ${goal!.need} rounds.`, holder.id); return; }
    goal!.done = true;
    event(game, 'story', `The lantern stone blazes under ${holder.name}. Its light scorches every guardian for 6.`, holder.id);
    for (const foe of foesOf(game)) wound(game, foe, 6);
    evaluate(game);
  } else if (goal!.kind === 'rescue') {
    goal!.progress++;
    if (goal!.progress >= goal!.need) {
      goal!.failed = true;
      game.objective = 'Defeat the guardians, collect the lantern shard, then reach the gateway.';
      event(game, 'story', 'The captive is dragged away into the dark. They could not be freed in time.');
    } else if (goal!.progress === goal!.need - 1) event(game, 'story', 'The captive cries out: there is one round left to free them.');
  } else {
    goal!.at.forEach((rift, i) => {
      if (goal!.sealed![i] || foesOf(game).length >= 8) return;
      const spot = neighbors(rift.x, rift.y).find(c => walkable(game, c.x, c.y) && !occupied(game, c.x, c.y));
      if (!spot) return;
      if(teamTactics(game)&&foesOf(game).some(a=>a.role==='minion'))return;
      const helper = makeEnemy(`rift-${game.scene}-${goal!.spawned}`, 'Rift-spawn', spot, {hp: enemyHealth(game,2 + game.scene * 2,true), ac: profileOf(game).enemyAc[game.options.rules] - 2, speed: 4, heroClass: 'knight', color: '#ab769d', role: 'minion'});
      goal!.spawned = (goal!.spawned ?? 0) + 1;
      helper.intent = planIntent(game, helper);
      game.actors.push(helper); game.turnOrder.push(helper.id);
      event(game, 'action', 'A rift spills a Rift-spawn into the fight.', helper.id);
    });
  }
}
/** Scripted heroes pursue the goal: the nearest companion to an open rift, the captive or the stone goes to it. */
function botGoal(game: GameState, actor: Actor, observe?: FrameObserver): boolean {
  const goal = game.goal;
  if (!goalLive(game) || isEncounterClear(game) || !actor.bot) return false;
  const open = goal!.at.filter((_, i) => !goal!.sealed?.[i]);
  const cell = open.sort((a, b) => manhattan(actor, a) - manhattan(actor, b))[0];
  if (!cell) return false;
  const closest = standing(game).filter(h => h.bot).sort((a, b) => manhattan(a, cell) - manhattan(b, cell) || a.id.localeCompare(b.id))[0];
  if (closest?.id !== actor.id) return false;
  if (goal!.kind === 'hold') {
    if (actor.x !== cell.x || actor.y !== cell.y) approach(game, actor, cell, 0, observe);
    if (actor.x === cell.x && actor.y === cell.y) actor.movement = 0;   // stay on the stone this turn
    return false;
  }
  if (manhattan(actor, cell) > 1) approach(game, actor, cell, 1, observe);
  const index = goalTarget(game, actor);
  if (index === undefined || actor.actionUsed) return false;
  actOnGoal(game, actor, index);
  return true;
}

/** Between chapters each hero is offered three gifts; companions take theirs at once. */
function offerBoons(game: GameState, actor: Actor) {
  const pool = BOON_IDS.filter(b => b !== 'light' || (game.lantern ?? 0) < 90);
  const offer = [...pool].sort((a, b) => hash(`${game.options.seed}|boon|${game.scene}|${actor.id}|${a}`) - hash(`${game.options.seed}|boon|${game.scene}|${actor.id}|${b}`)).slice(0, 3);
  if (actor.bot) applyBoon(game, actor, offer.find(b => b !== 'light') ?? offer[0], true);
  else actor.boonOffer = offer;
}
function applyBoon(game: GameState, actor: Actor, boon: BoonId, quiet = false) {
  delete actor.boonOffer;
  actor.boons = [...(actor.boons ?? []), boon];
  if (boon === 'vigor') { actor.maxHp += 4; actor.hp = Math.min(actor.maxHp, Math.max(0, actor.hp) + 4); }
  else if (boon === 'bulwark') actor.ac += 1;
  else if (boon === 'stride') { actor.speed += 1; actor.movement += 1; }
  else if (boon === 'tonic') actor.potions = Math.min(3, actor.potions + 1);
  else if (boon === 'focus') actor.abilityUses += 1;
  else if (boon === 'light') game.lantern = (game.lantern ?? 0) + 1;
  if (!quiet) event(game, 'action', `${actor.name} takes the lantern's gift: ${BOON[boon].name}.`, actor.id);
}

/** Foes or allies a hero's technique can be aimed at. Untargeted techniques have none. */
export function techniqueTargets(game: GameState, actor: Actor): Actor[] {
  const t = TECHNIQUE[actor.heroClass];
  if (t.target === 'enemy') return foesOf(game).filter(a => manhattan(actor, a) <= t.range && (t.range === 1 || hasLineOfSight(game, actor, a)));
  if (t.target === 'ally') return localActors(game).filter(a => !a.enemy && !a.defeated && manhattan(actor, a) <= t.range);
  return [];
}
export function canUseTechnique(game: GameState, actor: Actor) {
  return tactical(game) && !actor.enemy && !actor.techniqueUsed && actor.hp > 0 && !isEncounterClear(game);
}

/** Only these area techniques depend entirely on enemies in the radius.
 * Taunt also guards the actor and Rally can heal the caster. */
export function areaTechniqueFoes(game: GameState, actor: Actor) {
  if (actor.heroClass !== 'mage' && actor.heroClass !== 'druid') return null;
  return foesOf(game).filter(a => manhattan(actor, a) <= TECHNIQUE[actor.heroClass].range);
}

function performTechnique(game: GameState, actor: Actor, target?: Actor) {
  const t = TECHNIQUE[actor.heroClass], name = actor.name;
  actor.techniqueUsed = true;
  if (actor.heroClass === 'knight' && target) {
    const slammed = push(game, target, actor, 2), damage = slammed ? die(game, 6) : 0;
    event(game, 'action', `${name} shoves ${target.name} back${slammed ? ` into the way for ${damage} damage` : ''}.`, actor.id);
    if (damage&&target.hp>0) wound(game, target, damage);
  } else if (actor.heroClass === 'ranger' && target) {
    const damage = die(game, 4);
    target.rooted = true;
    event(game, 'action', `${name}'s pinning shot hits ${target.name} for ${damage} damage and pins it in place.`, actor.id);
    wound(game, target, damage);
  } else if (actor.heroClass === 'mage') {
    const caught = areaTechniqueFoes(game, actor)!.sort((a, b) => manhattan(actor, b) - manhattan(actor, a));
    event(game, 'action', caught.length ? `${name} repels ${caught.map(a => a.name).join(', ')}.` : `${name}'s repel finds no one close.`, actor.id);
    for (const foe of caught) { push(game, foe, actor, 2); if(foe.hp>0)wound(game, foe, 2); }
  } else if (actor.heroClass === 'cleric' && target) {
    const amount = Math.min(target.maxHp - Math.max(0, target.hp), die(game, 4) + 2);
    target.hp = Math.max(0, target.hp) + amount; target.deathSuccesses = 0; target.deathFailures = 0;
    for (const foe of foesOf(game)) if (foe.intent?.targetId === target.id && foe.intent.kind === 'strike') {
      const intent = planIntent(game, foe, target.id);
      if (intent) foe.intent = intent; else delete foe.intent;
    }
    event(game, 'action', `${name} wraps ${target.id === actor.id ? 'themself' : target.name} in sanctuary: ${amount} health, and the foes look elsewhere.`, actor.id);
  } else if (actor.heroClass === 'guardian') {
    actor.guarding = true;
    const taunted = foesOf(game).filter(a => !a.keeper && a.role && manhattan(actor, a) <= t.range);
    for (const foe of taunted) foe.intent = {kind: 'strike', targetId: actor.id};
    event(game, 'action', taunted.length ? `${name} taunts ${taunted.map(a => a.name).join(', ')}. They turn on ${name}, who raises a guard.` : `${name} raises a guard and roars a challenge.`, actor.id);
  } else if (actor.heroClass === 'rogue' && target) {
    target.exposed = true;
    event(game, 'action', `${name} feints. ${target.name} is exposed until its next turn.`, actor.id);
  } else if (actor.heroClass === 'bard') {
    const party = localActors(game).filter(a => !a.enemy && !a.defeated && manhattan(actor, a) <= t.range);
    for (const ally of party) { const amount = Math.min(ally.maxHp - Math.max(0, ally.hp), die(game, 4) + 1); ally.hp = Math.max(0, ally.hp) + amount; }
    event(game, 'action', `${name} rallies ${party.length > 1 ? 'the party' : 'themself'}: everyone close regains a little health.`, actor.id);
  } else if (actor.heroClass === 'druid') {
    const caught = areaTechniqueFoes(game, actor)!;
    for (const foe of caught) foe.rooted = true;
    event(game, 'action', caught.length ? `Brambles burst around ${name}, rooting ${caught.map(a => a.name).join(', ')}.` : `Brambles burst around ${name}, but no foe is close.`, actor.id);
  }
}

/** Scripted heroes use their technique when it clearly helps. Returns nothing; the turn continues. */
function botTechnique(game: GameState, actor: Actor) {
  if (!canUseTechnique(game, actor)) return;
  const foes = foesOf(game), heroes = standing(game), cls = actor.heroClass;
  const marks = (h: Actor) => foes.filter(f => f.intent?.kind === 'strike' && f.intent.targetId === h.id).length;
  const near = (r: number) => foes.filter(f => manhattan(actor, f) <= r);
  const targets = techniqueTargets(game, actor);
  let target: Actor | undefined, go = false;
  if (cls === 'guardian') go = actor.hp > actor.maxHp * 0.5 && near(5).filter(f => f.role && f.intent?.targetId !== actor.id).length >= 2;
  else if (cls === 'cleric') { target = targets.filter(a => a.hp < a.maxHp * 0.5 && marks(a) > 0).sort((a, b) => a.hp - b.hp)[0]; go = !!target; }
  else if (cls === 'bard') go = heroes.filter(h => manhattan(actor, h) <= 4 && h.hp < h.maxHp * 0.7).length >= 2;
  else if (cls === 'druid') go = near(2).length >= 2;
  else if (cls === 'mage') go = near(1).length >= 1;
  else if (cls === 'knight') { target = targets.find(f => f.intent?.kind === 'strike' && f.intent.targetId !== actor.id); go = !!target; }
  else if (cls === 'ranger') { target = targets.find(f => { const mark = heroes.find(h => h.id === f.intent?.targetId); return !!mark && mark.hp < mark.maxHp * 0.5; }); go = !!target; }
  else if (cls === 'rogue') { target = targets.sort((a, b) => a.hp - b.hp)[0]; go = !!target && !actor.actionUsed; }
  if (go) performTechnique(game, actor, target);
}

/** Scripted use of the guardian, bard and druid abilities. Returns true when the turn's action was spent. */
function supportTurn(game: GameState, actor: Actor, observe?: FrameObserver): boolean {
  const cls = actor.heroClass, enemies = localActors(game).filter(a => a.enemy && a.hp > 0 && !a.defeated);
  if (!enemies.length) return false;
  if (cls === 'guardian') {
    const ward = getValidTargets(game, actor, true).filter(a => a.hp < a.maxHp * 0.7 && enemies.some(e => manhattan(e, a) <= 2)).sort((a, b) => a.hp - b.hp)[0];
    if (ward) { perform(game, actor, { type: 'ability', targetId: ward.id }); return true; }
  } else if (cls === 'bard') {
    const ally = getValidTargets(game, actor, true).filter(a => enemies.some(e => manhattan(e, a) <= CLASS[a.heroClass].range + 1))[0];
    if (ally) { perform(game, actor, { type: 'ability', targetId: ally.id }); return true; }
  } else if (cls === 'druid') {
    const nearest = enemies.filter(e => !e.rooted).sort((a, b) => manhattan(actor, a) - manhattan(actor, b))[0];
    if (nearest && manhattan(actor, nearest) <= 3) {
      approach(game, actor, nearest, CLASS.druid.range, observe);
      if (getValidTargets(game, actor, true).some(a => a.id === nearest.id)) { perform(game, actor, { type: 'ability', targetId: nearest.id }); return true; }
    }
  }
  return false;
}

/** Run scripted turns without timers. This remains authoritative on the room server. */
export function runBots(game: GameState, observe?:FrameObserver): GameState {
  const copy = structuredClone(game);
  // In normal play this performs at most 17 turns. The larger bound accommodates
  // recovery when the human is down, without permitting an unbounded request.
  for (let i = 0; i < 240 && copy.status === 'playing'; i++) {
    const actor = copy.actors.find(a => a.id === copy.activeActorId);
    if (!actor) break;
    if (!actor.bot && !actor.enemy && actor.hp > 0 && !actor.defeated) break;
    const turnOrderBefore = copy.turnOrder;
    if (actor.hp > 0 && !actor.defeated) botTurn(copy, actor, observe);
    evaluate(copy);
    refreshIntents(copy);
    observe?.(structuredClone(copy));
    if (copy.status !== 'playing') break;
    // Advancing has already selected the new scene's first actor.
    if (copy.turnOrder === turnOrderBefore) {nextTurn(copy);observe?.(structuredClone(copy));}
  }
  return copy;
}
