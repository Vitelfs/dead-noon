/**
 * Plays Outlaw matches between simple bots and reports how scarce things really are:
 * `pnpm balance:outlaw [matches] [map]`. Bots walk the map, look for what they lack and shoot at whom they see.
 */
import {
  GUN_IDS,
  type GunId,
  type KillTool,
  OUTLAW_MAP_IDS,
  type OutlawMapId,
  type Point,
} from '@dead-noon/shared-types';
import { createRng, gaussian } from '../src/rng.ts';
import {
  type Actor,
  BUTTON,
  defaultSettings,
  eyePoint,
  gunIn,
  GUNS,
  heldGun,
  OUTLAW_DT,
  OutlawEngine,
  reserveOf,
  roundsIn,
  spreadOf,
  STARTER,
} from '../src/outlaw/index.ts';
import { Nav } from './outlaw-nav.ts';

const MATCHES = Number(process.argv[2] ?? 4);
const MAPS = OUTLAW_MAP_IDS.filter((id) => !process.argv[3] || id === process.argv[3]);

/** A long gun for an empty hand, or a better pistol than the one everybody has. */
const wantsGun = (a: Actor, id: GunId) =>
  GUNS[id].slot === 0 ? !gunIn(a, 0) : id !== STARTER && gunIn(a, 1) === STARTER;

class Bot {
  seq = 0;
  yaw = 0;
  pitch = 0;
  path: Point[] = [];
  stuck = 0;
  seenFor = 0;
  last: Point = [0, 0, 0];
  wanted = -1;
  constructor(
    readonly id: string,
    private readonly rng: () => number,
  ) {}

  think(engine: OutlawEngine, nav: Nav, tick: number): void {
    const a = engine.self(this.id)!.actor;
    const snap = engine.snapshot();
    const me = snap.players.find((p) => p.id === this.id)!;
    if (!me.alive) {
      this.path = [];
      return;
    }
    let buttons = 0;
    const eye = eyePoint(a);
    const enemy = snap.players
      .filter((p) => p.alive && p.id !== this.id)
      .map((p) => ({ p, d: Math.hypot(p.x - a.x, p.z - a.z) }))
      .filter(({ p, d }) => d < 55 && engine.world.sees(eye, [p.x, p.y + 1.2, p.z]))
      .sort((x, y) => x.d - y.d)[0];
    const armed = this.arm(a, enemy?.d ?? 20);
    buttons |= armed;
    if (enemy) {
      this.seenFor++;
      const { p, d } = enemy;
      const wantYaw = Math.atan2(-(p.x - a.x), -(p.z - a.z)) + gaussian(this.rng) * 0.03;
      const wantPitch = Math.atan2(p.y + 1.15 - eye[1], d) + gaussian(this.rng) * 0.03 - a.kick;
      this.turn(wantYaw, 0.13);
      this.pitch += (wantPitch - this.pitch) * 0.13;
      if (d > 9) buttons |= BUTTON.aim;
      const size = Math.atan2(0.3, d);
      const off = Math.abs(Math.atan2(Math.sin(wantYaw - this.yaw), Math.cos(wantYaw - this.yaw)));
      if (
        this.seenFor > 24 &&
        off < size * 1.6 &&
        spreadOf(a, engine.rules) < size * 1.5 + (heldGun(a).pellets > 1 ? 0.06 : 0.004) &&
        tick % 2
      )
        buttons |= BUTTON.fire;
      if (d > 8 && d < 18 && a.dynamite && this.seenFor === 50 && this.rng() < 0.35)
        buttons |= BUTTON.dynamite;
      buttons |= Math.floor((tick + this.seq) / 50) % 2 ? BUTTON.left : BUTTON.right;
      if (d > heldGun(a).range[1] * 0.7) buttons |= BUTTON.forward;
    } else {
      this.seenFor = 0;
      if (a.health < 76 && a.bandages && !a.heal && tick % 20 === 0) buttons |= BUTTON.heal;
      if (roundsIn(a, a.slot) < heldGun(a).capacity && !a.reload && tick % 30 === 0) buttons |= BUTTON.reload;
      if (!this.path.length) this.goal(engine, nav, a);
      const next = this.path[0];
      if (next && !a.heal) {
        const d = Math.hypot(next[0] - a.x, next[2] - a.z);
        if (d < 0.35) this.path.shift();
        this.turn(Math.atan2(-(next[0] - a.x), -(next[2] - a.z)), 0.35);
        this.pitch *= 0.9;
        buttons |= BUTTON.forward;
        if (a.stamina > 45 && !a.reload && d > 0.2) buttons |= BUTTON.run;
      }
      // Whatever lies at the end of the way, or a closed door on it.
      const item = snap.items.find(
        (i) => i.id === this.wanted && Math.hypot(i.x - a.x, i.z - a.z) < 1.6 && Math.abs(i.y - a.y) < 1.6,
      );
      if (item && this.path.length < 3) {
        this.yaw = Math.atan2(-(item.x - a.x), -(item.z - a.z));
        this.pitch = Math.atan2(item.y + 0.1 - eye[1], Math.hypot(item.x - a.x, item.z - a.z));
        if (tick % 12 === 0) buttons |= BUTTON.interact;
      }
      if (Math.hypot(a.x - this.last[0], a.z - this.last[2]) < 0.005) {
        if (++this.stuck % 30 === 15) buttons |= BUTTON.interact;
        if (this.stuck > 90) {
          this.path = [];
          this.stuck = 0;
        }
      } else this.stuck = 0;
      this.last = [a.x, a.y, a.z];
    }
    engine.enqueue(
      this.id,
      [
        {
          seq: ++this.seq,
          buttons,
          yaw: Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw)),
          pitch: this.pitch,
        },
      ],
      snap.time - 60,
    );
  }

  turn(to: number, k: number) {
    this.yaw += Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw)) * k;
  }

  /** Picks the gun that suits the distance and still has something in it. */
  arm(a: Actor, d: number): number {
    const worth = (slot: number) => {
      const gun = gunIn(a, slot);
      if (!gun) return -1;
      const g = heldGun({ ...a, slot });
      if (roundsIn(a, slot) + reserveOf(a, g.ammo) === 0) return 0;
      return g.pellets > 1 ? (d < g.range[1] ? 3 : 0.5) : g.slot === 0 ? 2 : 1;
    };
    const best = worth(0) > worth(1) ? 0 : 1;
    return best === a.slot ? 0 : best ? BUTTON.slot2 : BUTTON.slot1;
  }

  goal(engine: OutlawEngine, nav: Nav, a: Actor): void {
    const from = nav.nearest([a.x, a.y, a.z]);
    if (from < 0) return;
    const hurt = a.health < 60 && !a.bandages;
    const dry = engine.ammunition(this.id) < 9;
    // People do not know where things are, only what is around them.
    const wanted = engine.loot.items
      .filter((i) => Math.hypot(i.x - a.x, i.z - a.z) < 26)
      .filter((i) =>
        i.kind === 'weapon' ? wantsGun(a, i.type as GunId) : i.kind === 'ammo' ? dry : hurt || a.bandages < 1,
      )
      .sort((x, y) => Math.hypot(x.x - a.x, x.z - a.z) - Math.hypot(y.x - a.x, y.z - a.z))[0];
    this.wanted = wanted?.id ?? -1;
    const points = engine.map.loot;
    const at: Point = wanted
      ? [wanted.x, wanted.y, wanted.z]
      : points[Math.floor(this.rng() * points.length)]!.at;
    const to = nav.nearest(at, 2);
    if (to >= 0) this.path = nav.path(from, to);
  }
}

const table: Record<string, string | number>[] = [];
const cases: [OutlawMapId, number][] = MAPS.flatMap((id) =>
  [2, 4, 8].map((n) => [id, n] as [OutlawMapId, number]),
);
for (const [mapId, count] of cases) {
  const kills: Partial<Record<KillTool, number>> = {};
  const shots: Partial<Record<GunId, number>> = {};
  const picked = { weapon: 0, ammo: 0, bandage: 0 };
  let [total, dry, alive, minutes, quick, spawnKills] = [0, 0, 0, 0, 0, 0];
  for (let m = 0; m < MATCHES; m++) {
    const engine = new OutlawEngine({
      seed: 100 * count + m,
      settings: defaultSettings('ffa', mapId),
      limits: { killLimit: 9999, timeLimitMs: 6 * 60_000 },
    });
    const nav = new Nav(engine.world, engine.map.spawns[0]!.at);
    const rng = createRng(m * 7 + count);
    const bots = Array.from({ length: count }, (_, i) => new Bot(`b${i}`, rng));
    const born = new Map<string, number>();
    for (const b of bots) {
      engine.addPlayer({ id: b.id, name: b.id, character: 'cowboy' }, 0);
      engine.setReady(b.id, true);
    }
    let now = 0;
    const living = new Set<string>();
    for (let tick = 0; engine.phase !== 'ENDED'; tick++) {
      now += OUTLAW_DT * 1000;
      if (engine.phase === 'PLAYING') for (const b of bots) b.think(engine, nav, tick);
      engine.tick(now);
      for (const p of engine.snapshot().players) {
        if (p.alive && !living.has(p.id)) born.set(p.id, now);
        if (p.alive) living.add(p.id);
        else living.delete(p.id);
        if (engine.phase !== 'PLAYING' || !p.alive) continue;
        alive++;
        if (engine.ammunition(p.id) === 0) dry++;
      }
      for (const e of engine.drainEvents()) {
        if (e.type === 'SHOT') shots[e.gun] = (shots[e.gun] ?? 0) + 1;
        if (e.type === 'PICKUP') picked[e.kind]++;
        if (e.type !== 'KILL') continue;
        kills[e.gun] = (kills[e.gun] ?? 0) + 1;
        total++;
        const life = now - born.get(e.victimId)!;
        if (life < 5_000) quick++;
        if (life < 2_500) spawnKills++;
      }
    }
    minutes += 6;
  }
  const perMinute = (n: number) => Number((n / minutes).toFixed(1));
  table.push({
    map: mapId,
    players: count,
    'kills/min': perMinute(total),
    'dry %': Number(((100 * dry) / alive).toFixed(1)),
    'dead <5s %': Number(((100 * quick) / total).toFixed(1)),
    'dead <2.5s': spawnKills,
    'guns/min': perMinute(picked.weapon),
    'boxes/min': perMinute(picked.ammo),
    'bandages/min': perMinute(picked.bandage),
    ...Object.fromEntries(GUN_IDS.map((g) => [g, `${kills[g] ?? 0}/${shots[g] ?? 0}`])),
  });
}
console.table(table);
