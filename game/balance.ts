/* Balance simulation: whole adventures played by the scripted companions (every hero a bot), reported as numbers a
   designer can tune against. Pure and seeded like the engine, so a report is reproducible. Used by game/balance.test.ts
   (bounds that keep difficulty from drifting) and by `node --experimental-strip-types scripts/balance.ts` (a full report). */
import {createGame,runBots} from './engine.ts';
import {localActors} from './travel.ts';
import type {GameOptions,GameState,HeroClass,PlayerSpec} from './types.ts';
import {DEFAULT_OPTIONS} from './types.ts';

export interface ChapterRecord { scene: number; rounds: number; healthLeft: number; downs: number; keeper: boolean; }
interface CombatSample { fullHealthHits:number; oneHitDefeats:number; followUps:number; }
export interface AdventureRecord { seed: string; status: GameState['status']; chaptersReached: number; chapters: ChapterRecord[]; combat?: CombatSample; }
export interface BalanceReport extends CombatSample { games: number; unfinished: number; winRate: number; meanHealthLeft: number; downsPerChapter: number; meanRounds: number; keeperFights: number; keeperDownRate: number; }

const PARTIES: HeroClass[][] = [['knight','cleric','ranger'],['guardian','mage','rogue'],['knight','bard','druid'],['ranger','cleric','mage']];

export function simulatedParty(size: number, index: number): PlayerSpec[] {
  const classes = PARTIES[index % PARTIES.length];
  return Array.from({length: size}, (_, i) => ({id: `p${i}`, name: `Hero ${i + 1}`, heroClass: classes[i % classes.length], color: '#9dc3e6', bot: true}));
}

const partyHealth = (game: GameState) => {
  const heroes = game.actors.filter(a => !a.enemy);
  return heroes.reduce((sum, a) => sum + Math.max(0, a.hp), 0) / heroes.reduce((sum, a) => sum + a.maxHp, 0);
};

/** One adventure, all bots, until victory, defeat or a step limit. */
export function simulateAdventure(options: GameOptions, party: PlayerSpec[]): AdventureRecord {
  let game = createGame(party, options);
  const chapters: ChapterRecord[] = [];
  let scene = game.scene, startRound = game.round, downs = 0;
  const down = new Set<string>();
  const combat={fullHealthHits:0,oneHitDefeats:0,followUps:0};
  let previous=game;
  // A chapter is measured the moment its fight is won, before the lantern revives anyone or the road heals them.
  const track = (state: GameState) => {
    // Compare with the previous observed frame. A free technique can share a
    // frame with a strike, so only count damage sufficient to defeat a fresh foe.
    for(const event of state.events){
      if(event.id<=previous.eventSequence||!event.attack)continue;
      const attack=event.attack;
      if(attack.assistedBy)combat.followUps++;
      const foe=previous.actors.find(a=>a.id===attack.targetId);
      if(!attack.hit||!foe?.enemy||foe.hp!==foe.maxHp)continue;
      combat.fullHealthHits++;
      if(attack.damage>=foe.maxHp)combat.oneHitDefeats++;
    }
    previous=state;
    if (state.scene !== scene) { scene = state.scene; startRound = state.round; downs = 0; down.clear(); }
    if (chapters.some(c => c.scene === scene)) return;
    for (const hero of localActors(state).filter(a => !a.enemy)) {
      if (hero.hp <= 0 && !down.has(hero.id)) { down.add(hero.id); downs++; }
      if (hero.hp > 0) down.delete(hero.id);
    }
    const foes = localActors(state).filter(a => a.enemy);
    if (state.status === 'defeat' || (foes.length && foes.every(a => a.hp <= 0)))
      chapters.push({scene, rounds: state.round - startRound + 1, healthLeft: partyHealth(state), downs, keeper: foes.some(a=>!!a.keeper)});
  };
  for (let guard = 0; guard < 60 && game.status === 'playing'; guard++) {
    const before = game.eventSequence;
    game = runBots(game, track);
    if (game.eventSequence === before) break;
  }
  return {seed: options.seed, status: game.status, chaptersReached: game.scene + 1, chapters, combat};
}

export function balanceReport(records: AdventureRecord[]): BalanceReport {
  const chapters = records.flatMap(r => r.chapters);
  const finished = records.filter(r => r.status !== 'playing');
  const finals = chapters.filter(c => c.keeper);
  const total=(key:keyof CombatSample)=>records.reduce((sum,r)=>sum+(r.combat?.[key]??0),0);
  const mean = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  return {games: records.length, unfinished: records.length - finished.length, winRate: mean(finished.map(r => Number(r.status === 'victory'))),
    fullHealthHits:total('fullHealthHits'),oneHitDefeats:total('oneHitDefeats'),followUps:total('followUps'),
    meanHealthLeft: mean(chapters.map(c => c.healthLeft)), downsPerChapter: mean(chapters.map(c => c.downs)),
    meanRounds: mean(chapters.map(c => c.rounds)), keeperFights: finals.length, keeperDownRate: mean(finals.map(c => Number(c.downs > 0)))};
}

export function simulate(games: number, overrides: Partial<GameOptions> = {}, partySize = 3): BalanceReport {
  const records = Array.from({length: games}, (_, i) =>
    simulateAdventure({...DEFAULT_OPTIONS, companions: partySize - 1, ...overrides, seed: `balance-${overrides.rules ?? 'simple'}-${i}`}, simulatedParty(partySize, i)));
  return balanceReport(records);
}
