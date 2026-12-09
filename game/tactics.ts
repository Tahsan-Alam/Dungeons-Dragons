/* Tactics edition: the harder, more tactical rules (RULES.md › Difficulty). A game created from this edition carries
   `tactics` and plays by these rules; saves and replays made before it keep the earlier rules exactly. */
import type {Difficulty, GameState} from './types.ts';

export const TACTICS_EDITION = 1;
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
  adventurer: {sureHits: false, enemyAc: {simple: 10, classic: 12}, enemyBonus: {simple: 5, classic: 5}, enemyDie: 6, enemyPlus: 1, enemyHp: 3, enemiesPerHero: 1, lantern: 3, recovery: 0.25, potionTopUp: false},
  heroic: {sureHits: false, enemyAc: {simple: 11, classic: 12}, enemyBonus: {simple: 6, classic: 5}, enemyDie: 6, enemyPlus: 2, enemyHp: 4, enemiesPerHero: 1.2, lantern: 2, recovery: 0.2, potionTopUp: false},
};

/** True for games created under the tactics edition. */
export const tactical = (game: Pick<GameState, 'tactics'>) => (game.tactics ?? 0) >= TACTICS_EDITION;
export const difficultyOf = (game: Pick<GameState, 'tactics' | 'options'>): Difficulty => tactical(game) ? game.options.difficulty ?? 'adventurer' : 'story';
export const profileOf = (game: Pick<GameState, 'tactics' | 'options'>) => DIFFICULTY[difficultyOf(game)];

/** How a fight is sized to the party: ordinary guardians' toughness and the share of a Keeper's extra health. */
export function fightScale(heroes: number) {
  return {toughness: Math.min(1.4, Math.max(0.8, 0.7 + heroes * 0.1)), keeperShare: Math.min(1.4, Math.max(0.6, 0.4 + heroes * 0.2))};
}
