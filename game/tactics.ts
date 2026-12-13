/* Tactics edition: the harder, more tactical rules (RULES.md › Difficulty). A game created from this edition carries
   `tactics` and plays by these rules; saves and replays made before it keep the earlier rules exactly. */
import type {BoonId, Difficulty, FoeRole, GameState, GoalKind, HeroClass} from './types.ts';

export const TACTICS_EDITION = 7;
export const hasTrials=(game:Pick<GameState,'tactics'>)=>(game.tactics??0)>=7;
export const fieldTactics = (game: Pick<GameState,'tactics'>) => (game.tactics ?? 0) >= 6;
export const teamTactics = (game: Pick<GameState,'tactics'>) => (game.tactics ?? 0) >= 5;
export const hasLandmarks = (game: Pick<GameState, 'tactics'>) => (game.tactics ?? 0) >= 4;
/** Earlier games must retain their goal order, gift timing and map contents. */
export const hasWaystones = (game: Pick<GameState, 'tactics'>) => (game.tactics ?? 0) >= 3;
export const DIFFICULTIES: readonly Difficulty[] = ['story', 'adventurer', 'heroic'];

export interface DifficultyProfile {
  /** Streamlined attacks by heroes hit on anything but a natural 1 (the gentle rule), rather than rolling against Armor Class. */
  sureHits: boolean;
  /** Enemy Armor Class in streamlined and classic rules. */
  enemyAc: {simple: number; classic: number};
  /** Enemy attack bonus and damage (one die plus this). */
  enemyBonus: {simple: number; classic: number}; enemyDie: number; enemyPlus: number;
  /** Extra enemy health over the base for the chapter. */
  enemyHp: number;
  /** Ordinary guardians per hero (the final chapter adds its Keeper). */
  enemiesPerHero: number;
  /** Lantern light: revivals at the end of a fight. Without light a fallen hero rises with 1 health. */
  lantern: number;
  /** Share of maximum health restored on reaching a new chapter. */
  recovery: number;
  /** Potions are topped up to the Game Master's minimum on reaching a new chapter. */
  potionTopUp: boolean;
}

export const DIFFICULTY: Record<Difficulty, DifficultyProfile> = {
  story: {sureHits: true, enemyAc: {simple: 10, classic: 12}, enemyBonus: {simple: 3, classic: 3}, enemyDie: 4, enemyPlus: 1, enemyHp: 0, enemiesPerHero: 0.75, lantern: 99, recovery: 0.35, potionTopUp: true},
  adventurer: {sureHits: false, enemyAc: {simple: 10, classic: 12}, enemyBonus: {simple: 5, classic: 5}, enemyDie: 6, enemyPlus: 2, enemyHp: 3, enemiesPerHero: 1, lantern: 2, recovery: 0.25, potionTopUp: false},
  heroic: {sureHits: false, enemyAc: {simple: 11, classic: 12}, enemyBonus: {simple: 6, classic: 5}, enemyDie: 6, enemyPlus: 3, enemyHp: 6, enemiesPerHero: 1.1, lantern: 1, recovery: 0.2, potionTopUp: false},
};

/** True for games created under the tactics edition. */
export const tactical = (game: Pick<GameState, 'tactics'>) => (game.tactics ?? 0) >= 1;
export const difficultyOf = (game: Pick<GameState, 'tactics' | 'options'>): Difficulty => tactical(game) ? game.options.difficulty ?? 'adventurer' : 'story';
export const profileOf = (game: Pick<GameState, 'tactics' | 'options'>) => DIFFICULTY[difficultyOf(game)];

/** How a fight is sized to the party: ordinary guardians' toughness, the share of a Keeper's extra health, and how much softer blows are. */
export function fightScale(heroes: number) {
  return {toughness: Math.min(1.4, Math.max(0.8, 0.7 + heroes * 0.1)), keeperShare: Math.min(1.4, Math.max(0.6, 0.4 + heroes * 0.2)),
    /** Small parties take softer blows: −2 damage for a lone hero, −1 for two. */ softer: heroes <= 1 ? 2 : heroes === 2 ? 1 : 0};
}

/** What each kind of foe does (RULES.md › Foes). Health and speed adjust the chapter's base. */
export const FOE_ROLE: Record<FoeRole, {name: string; text: string; health: number; speed: number}> = {
  brute: {name: 'Brute', text: 'Slow and tough. A hit knocks its target back a square.', health: 1.3, speed: -1},
  skirmisher: {name: 'Skirmisher', text: 'Goes for the most wounded hero, then darts two squares away.', health: 1, speed: 1},
  archer: {name: 'Archer', text: 'Shoots from range at the easiest hero to hit.', health: 1, speed: 0},
  mender: {name: 'Mender', text: 'Heals a wounded ally instead of attacking.', health: 1, speed: 0},
  caller: {name: 'Caller', text: 'Calls small helpers into the fight.', health: 1, speed: 0},
  minion: {name: 'Called helper', text: 'Light armour. Its regular blows deal half damage.', health: 1, speed: 0},
};

export type TechniqueTarget = 'enemy' | 'ally' | 'none';
/** Once per fight each hero has a technique. It is free: it does not use the turn's action. */
export const TECHNIQUE: Record<HeroClass, {name: string; text: string; target: TechniqueTarget; range: number}> = {
  knight: {name: 'Shove', text: 'Push a foe next to you 2 squares away. If it slams into something it takes 1d6.', target: 'enemy', range: 1},
  ranger: {name: 'Pinning shot', text: 'A foe in sight takes 1d4 and is pinned: it cannot move on its next turn.', target: 'enemy', range: 5},
  mage: {name: 'Repel', text: 'Every foe within 2 squares is thrown 2 squares away and takes 2 damage.', target: 'none', range: 2},
  cleric: {name: 'Sanctuary', text: 'An ally within 4 squares heals 1d4 + 2, and foes that marked them choose someone else.', target: 'ally', range: 4},
  guardian: {name: 'Taunt', text: 'Every foe within 5 squares turns on you, and you guard until your next turn.', target: 'none', range: 5},
  rogue: {name: 'Feint', text: 'A foe next to you is exposed: −3 Armor Class until its next turn.', target: 'enemy', range: 1},
  bard: {name: 'Rally', text: 'You and every ally within 4 squares heal 1d4 + 1.', target: 'none', range: 4},
  druid: {name: 'Bramble burst', text: 'Every foe within 2 squares is rooted and cannot move on its next turn.', target: 'none', range: 2},
};

/** A middle chapter's goal, by seed (RULES.md › Chapter goals). */
export const GOAL_TEXT: Record<GoalKind, {name: string; objective: string; action?: string}> = {
  rifts: {name: 'Seal the rifts', objective: 'Two rifts spill helpers into the fight each round. Stand beside one and seal it (your action); defeat the guardians.', action: 'Seal rift'},
  hold: {name: 'Hold the lantern stone', objective: 'End three rounds with a hero on the lantern stone and its light scorches every guardian; defeat the guardians.'},
  rescue: {name: 'Free the captive', objective: 'Stand beside the captive and free them (your action) before the end of round 5; defeat the guardians.', action: 'Free captive'},
};
export const GOAL_KINDS: readonly GoalKind[] = ['rifts', 'hold', 'rescue'];

/** Gifts offered between chapters: each hero chooses one of three. */
export const BOON: Record<BoonId, {name: string; text: string}> = {
  vigor: {name: 'Vigor', text: '+4 maximum health, and 4 health now.'},
  aim: {name: 'True aim', text: '+1 to your attack rolls.'},
  bulwark: {name: 'Bulwark', text: '+1 Armor Class.'},
  stride: {name: 'Long stride', text: '+1 square of movement each turn.'},
  tonic: {name: 'Tonic', text: 'A potion now, and your potions heal 3 more.'},
  focus: {name: 'Focus', text: 'One more class-power use now and in every later chapter.'},
  light: {name: 'Kindled light', text: 'One more lantern light for the party.'},
};
export const BOON_IDS = Object.keys(BOON) as BoonId[];
