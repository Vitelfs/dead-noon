/** Bot-versus-bot round robin. Prints how often each weapon wins; use it after changing numbers. */
import type { BotDifficulty, WeaponId } from '@dead-noon/shared-types';
import { WEAPON_IDS } from '@dead-noon/shared-types';
import { BotBrain, BOTS, MatchEngine } from '../src/index.ts';

function duel(a: WeaponId, b: WeaponId, level: BotDifficulty, seed: number) {
  const engine = new MatchEngine({ seed });
  const wins = { A: 0, B: 0 };
  let now = 1000;
  engine.addPlayer({ id: 'A', name: 'A', character: 'cowboy', weapon: a, isBot: true }, now);
  engine.addPlayer({ id: 'B', name: 'B', character: 'sheriff', weapon: b, isBot: true }, now);
  const bots = [
    new BotBrain(engine, 'A', BOTS[level], seed + 1),
    new BotBrain(engine, 'B', BOTS[level], seed + 2),
  ];
  let combatMs = 0;
  let rounds = 0;
  while (engine.phase !== 'MATCH_END' && now < 600_000) {
    now += 16;
    if (engine.phase === 'LOADING') engine.handle('A', { type: 'LOADED' }, { now });
    if (engine.phase === 'DRAW' || engine.phase === 'COMBAT') combatMs += 16;
    if (seed % 2) bots.reverse();
    for (const bot of bots) bot.tick(now);
    engine.tick(now);
    for (const e of engine.drainEvents()) {
      if (e.type !== 'ROUND_RESULT') continue;
      rounds += 1;
      if (e.winnerId === 'A') wins.A += 1;
      if (e.winnerId === 'B') wins.B += 1;
    }
  }
  return { ...wins, combatMs, rounds };
}

const GAMES = Number(process.argv[2] ?? 80);
for (const level of ['novice', 'gunslinger', 'legendary'] as const) {
  console.log(`\n${level}: % of rounds won by row against column`);
  console.log(''.padEnd(14) + WEAPON_IDS.map((w) => w.padStart(13)).join('') + '      average');
  let time = 0;
  let rounds = 0;
  for (const a of WEAPON_IDS) {
    let sum = 0;
    const cells = WEAPON_IDS.map((b) => {
      let won = 0;
      let lost = 0;
      for (let i = 0; i < GAMES; i++) {
        const r = duel(a, b, level, i * 977 + 13);
        won += r.A;
        lost += r.B;
        time += r.combatMs;
        rounds += r.rounds;
      }
      const pct = (100 * won) / (won + lost);
      if (a !== b) sum += pct;
      return pct.toFixed(0).padStart(13);
    });
    console.log(a.padEnd(14) + cells.join('') + (sum / (WEAPON_IDS.length - 1)).toFixed(1).padStart(13));
  }
  console.log(`average time from signal to result: ${(time / rounds / 1000).toFixed(2)} s`);
}
