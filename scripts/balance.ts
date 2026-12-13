// Prints a balance report: node --experimental-strip-types scripts/balance.ts [games] [partySize]
import {simulate} from '../game/balance.ts';
const games = Number(process.argv[2] ?? 40), size = Number(process.argv[3] ?? 3);
const pct = (n: number) => `${Math.round(n * 100)}%`;
for (const rules of ['simple', 'classic'] as const) for (const duration of ['short', 'standard'] as const) {
  const r = simulate(games, {rules, duration}, size);
  const wins = r.games > r.unfinished ? pct(r.winRate) : 'n/a';
  const downs = r.keeperFights ? pct(r.keeperDownRate) : 'n/a';
  console.log(`${rules} ${duration} · ${r.oneHitDefeats}/${r.fullHealthHits} one-hit defeats against fresh enemies · ${r.followUps} follow-up attempts`);
  console.log(`${rules.padEnd(7)} ${duration.padEnd(8)} party ${size} · win ${wins} · unfinished ${r.unfinished} · health left per chapter ${pct(r.meanHealthLeft)} · downs per chapter ${r.downsPerChapter.toFixed(2)} · rounds ${r.meanRounds.toFixed(1)} · hero down in ${downs} of ${r.keeperFights} Keeper fights`);
}
