// Prints a balance report: node --experimental-strip-types scripts/balance.ts [games] [partySize]
import {simulate} from '../game/balance.ts';
const games = Number(process.argv[2] ?? 40), size = Number(process.argv[3] ?? 3);
const pct = (n: number) => `${Math.round(n * 100)}%`;
for (const rules of ['simple', 'classic'] as const) for (const duration of ['short', 'standard'] as const) {
  const r = simulate(games, {rules, duration}, size);
  console.log(`${rules.padEnd(7)} ${duration.padEnd(8)} party ${size}: win ${pct(r.winRate)} · health left per chapter ${pct(r.meanHealthLeft)} · downs per chapter ${r.downsPerChapter.toFixed(2)} · rounds ${r.meanRounds.toFixed(1)} · a hero down in the final fight ${pct(r.keeperDownRate)}`);
}
