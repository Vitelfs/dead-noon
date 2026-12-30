/**
 * Plays Outlaw matches between the bots of the game and reports how they go:
 * `pnpm balance:outlaw [matches] [map] [level]`.
 */
import {
  BOT_LEVELS,
  type BotLevel,
  GUN_IDS,
  type KillTool,
  MELEE_IDS,
  OUTLAW_MAP_IDS,
  type MapSize,
  type OutlawMapId,
  type RoomSize,
} from '@dead-noon/shared-types';
import { defaultSettings, OUTLAW_DT, OutlawEngine } from '../src/outlaw/index.ts';

const MATCHES = Number(process.argv[2] ?? 4);
const MAPS = OUTLAW_MAP_IDS.filter((id) => !process.argv[3] || id === process.argv[3]);
const LEVEL = BOT_LEVELS.find((l) => l === process.argv[4]);
const MINUTES = 5;

const CROWDS: [RoomSize, MapSize][] = [
  [2, 'small'],
  [4, 'small'],
  [6, 'medium'],
  [8, 'medium'],
  [8, 'large'],
  [16, 'large'],
];
const table: Record<string, string | number>[] = [];
const cases = MAPS.flatMap((id) => CROWDS.map((c) => [id, ...c] as [OutlawMapId, RoomSize, MapSize]));
for (const [mapId, count, size] of cases) {
  const kills: Partial<Record<KillTool, number>> = {};
  const levels: Record<BotLevel, number> = { easy: 0, medium: 0, hard: 0 };
  const picked = { weapon: 0, ammo: 0, bandage: 0, dynamite: 0 };
  let [total, dry, twins, alive, quick, spawnKills, crates, backs, wanted] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const started = performance.now();
  let ticks = 0;
  for (let m = 0; m < MATCHES; m++) {
    const engine = new OutlawEngine({
      seed: 100 * count + m,
      settings: { ...defaultSettings('ffa', mapId), size, players: count },
      limits: { pointLimit: 9999, timeLimitMs: MINUTES * 60_000 },
    });
    for (let i = 0; i < count; i++) engine.addBot('', LEVEL ?? BOT_LEVELS[i % 3]!, 0);
    const born = new Map<string, number>();
    const living = new Set<string>();
    for (let now = 0; engine.phase !== 'ENDED'; ticks++) {
      now += OUTLAW_DT * 1000;
      engine.tick(now);
      const { players } = engine.snapshot();
      for (const p of players) {
        if (p.alive && !living.has(p.id)) born.set(p.id, now);
        if (p.alive) living.add(p.id);
        else living.delete(p.id);
        if (engine.phase !== 'PLAYING' || !p.alive) continue;
        alive++;
        if (engine.ammunition(p.id) === 0) dry++;
        if (p.pose & 256) twins++;
      }
      for (const e of engine.drainEvents()) {
        if (e.type === 'PICKUP') picked[e.kind]++;
        if (e.type === 'SUPPLY' && e.state === 'opened') crates++;
        if (e.type !== 'KILL') continue;
        if (e.backstab) backs++;
        if (e.bounty) wanted++;
        kills[e.gun] = (kills[e.gun] ?? 0) + 1;
        const killer = players.find((p) => p.id === e.killerId);
        if (killer?.bot && e.killerId !== e.victimId) levels[killer.bot]++;
        total++;
        const life = now - born.get(e.victimId)!;
        if (life < 5_000) quick++;
        if (life < 2_500) spawnKills++;
      }
    }
  }
  const minutes = MATCHES * MINUTES;
  const perMinute = (n: number) => Number((n / minutes).toFixed(1));
  const share = (n: number, of: number) => Number(((100 * n) / Math.max(1, of)).toFixed(1));
  table.push({
    map: mapId,
    size,
    players: count,
    'kills/min': perMinute(total),
    'easy/med/hard': Object.values(levels).join('/'),
    'dry %': share(dry, alive),
    'twin %': share(twins, alive),
    'dead <5s %': share(quick, total),
    'dead <2.5s': spawnKills,
    'guns/min': perMinute(picked.weapon),
    'boxes/min': perMinute(picked.ammo),
    'sticks/min': perMinute(picked.dynamite),
    crates,
    backstabs: backs,
    bounties: wanted,
    'ms/tick': Number(((performance.now() - started) / ticks).toFixed(2)),
    ...Object.fromEntries(
      [...GUN_IDS, ...MELEE_IDS, 'dynamite' as const, 'keg' as const].map((g) => [g, kills[g] ?? 0]),
    ),
  });
}
console.table(table);
