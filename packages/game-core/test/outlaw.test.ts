import {
  OUTLAW_MAP_IDS,
  type OutlawEvent,
  type OutlawMatchSettings,
  type Point,
  POSE,
} from '@dead-noon/shared-types';
import { describe, expect, it } from 'vitest';
import {
  ACT,
  type Actor,
  BUTTON,
  capacityOf,
  createActor,
  createWorld,
  firedLeft,
  GUNS,
  gunIn,
  isTwin,
  OUTLAW_DT,
  OUTLAW_RULES,
  Nav,
  OutlawEngine,
  outlawMap,
  packActor,
  reloadTimeOf,
  roundsIn,
  setGun,
  spreadOf,
  stepActor,
  unpackActor,
} from '../src/outlaw/index.ts';
import { defaultSettings } from '../src/outlaw/modes.ts';
import { LootSystem } from '../src/outlaw/loot.ts';
import { castBody } from '../src/outlaw/body.ts';
import { createRng } from '../src/rng.ts';

const R = OUTLAW_RULES;
const map = outlawMap();

/** Holds buttons for some seconds and collects everything that happened. */
function hold(a: Actor, buttons: number, seconds: number, world = createWorld(), yaw = a.yaw): number {
  let acts = 0;
  for (let t = 0; t < seconds - 1e-9; t += OUTLAW_DT)
    acts |= stepActor(a, { buttons, yaw, pitch: a.pitch }, world, R);
  return acts;
}
/** In the open street, looking south. */
const actor = (x = 0, z = -5, y = 0, yaw = Math.PI) => createActor(R, x, y, z, yaw);

describe('movement', () => {
  it('walks, runs faster, and stops without sliding away', () => {
    const [walker, runner] = [actor(), actor()];
    hold(walker, BUTTON.forward, 1);
    hold(runner, BUTTON.forward | BUTTON.run, 1);
    expect(walker.z + 5).toBeGreaterThan(3.7);
    expect(walker.z + 5).toBeLessThan(R.move.walk);
    expect(runner.z).toBeGreaterThan(walker.z + 1.5);
    const { z } = walker;
    hold(walker, 0, 0.5);
    expect(walker.z - z).toBeLessThan(0.4);
    expect(Math.hypot(walker.vx, walker.vz)).toBeLessThan(0.01);
  });

  it('gives the same result for the same input, also after a trip over the network', () => {
    const world = createWorld();
    const rng = createRng(9);
    const a = actor();
    let b = actor();
    for (let i = 0; i < 1200; i++) {
      const command = { buttons: Math.floor(rng() * 65_536), yaw: rng() * 6 - 3, pitch: rng() - 0.5 };
      stepActor(a, command, world, R);
      stepActor(b, command, world, R);
      b = unpackActor(packActor(b));
    }
    expect(b).toEqual(a);
  });

  it('runs out of breath, and has to recover before running again', () => {
    const a = actor(-21.4, 40, 0, 0);
    a.stamina = 20;
    hold(a, BUTTON.forward | BUTTON.run, 20 / R.stamina.run - 0.1);
    expect(a.stamina).toBeLessThan(2);
    hold(a, BUTTON.forward | BUTTON.run, 0.3);
    expect(a.running).toBe(0);
    hold(a, 0, 3);
    expect(a.stamina).toBeGreaterThan(R.stamina.recovered);
  });

  it('rolls in the chosen direction, with a cost, a wait and no shooting', () => {
    const a = actor();
    expect(hold(a, BUTTON.right | BUTTON.roll, OUTLAW_DT) & ACT.roll).toBeTruthy();
    expect(a.stamina).toBe(100 - R.stamina.roll);
    expect(hold(a, BUTTON.right | BUTTON.fire, 0.4) & ACT.shot).toBe(0);
    expect(a.x).toBeLessThan(-2);
    hold(a, 0, 0.3);
    expect(hold(a, BUTTON.right | BUTTON.roll, OUTLAW_DT) & ACT.roll).toBe(0);
  });

  it('cannot cross walls or closed doors, and passes through open ones', () => {
    const world = createWorld();
    const door = map.doors[0]!;
    // Hotel façade: the door of its lobby is in the middle.
    const front = map.doors.find((d) => Math.abs(d.hinge[0] + 7.1) < 0.01 && Math.abs(d.hinge[2] + 27) < 1)!;
    expect(door).toBeDefined();
    const a = actor(-6, -27, 0.2, Math.PI / 2);
    hold(a, BUTTON.forward, 1.5, world);
    expect(a.x).toBeGreaterThan(-6.8);
    world.doors |= 1 << front.id;
    hold(a, BUTTON.forward, 0.8, world);
    expect(a.x).toBeLessThan(-7.6);
    const wall = actor(-6, -24.9, 0.2, Math.PI / 2);
    wall.z = -25.2;
    hold(wall, BUTTON.forward | BUTTON.run, 2, world);
    expect(wall.x).toBeGreaterThan(-6.9);
  });

  it('climbs the stairs of the saloon and the ladder of the bank', () => {
    // Base of the stairs in saloon coordinates: u -6.2, v 11.3.
    const a = actor(-18.3, -15.7, 0.2, -Math.PI / 2);
    hold(a, BUTTON.forward, 1.3);
    expect(a.y).toBeCloseTo(3.5, 1);
    const ladder = map.ladders.find((l) => l.max[1] > 5)!;
    const b = actor((ladder.min[0] + ladder.max[0]) / 2 + 0.4, (ladder.min[2] + ladder.max[2]) / 2);
    hold(b, BUTTON.forward, 3.2, createWorld(), Math.atan2(-ladder.toward[0], -ladder.toward[1]));
    expect(b.y).toBeCloseTo(6.8, 1);
    expect(b.grounded).toBe(1);
  });

  it('jumps through a window', () => {
    // Front window of the sheriff, from the porch.
    const a = actor(6.2, -15.8, 0.2, -Math.PI / 2);
    hold(a, BUTTON.forward, 0.5);
    expect(a.x).toBeLessThan(6.8);
    const acts = hold(a, BUTTON.forward | BUTTON.jump, 0.9);
    expect(acts & ACT.vault).toBeTruthy();
    hold(a, BUTTON.forward, 0.3);
    expect(a.x).toBeGreaterThan(7.6);
    expect(a.y).toBeCloseTo(0.2, 2);
  });

  it('never leaves the map nor sinks, whatever is pressed', () => {
    const world = createWorld();
    const rng = createRng(4);
    for (const { at } of map.spawns) {
      const a = actor(at[0], at[2]);
      for (let i = 0; i < 60; i++) hold(a, Math.floor(rng() * 256), 0.25, world, rng() * 6 - 3);
      expect(Math.abs(a.x)).toBeLessThan(24);
      expect(Math.abs(a.z)).toBeLessThan(45);
      expect(a.y).toBeGreaterThanOrEqual(0);
      expect(a.y).toBeLessThan(12);
    }
  });
});

describe.each(OUTLAW_MAP_IDS)('map %s', (id) => {
  const map = outlawMap(id);
  const world = createWorld(map);
  const nav = new Nav(world, map.spawns[0]!.at);

  it('has every spawn free and connected to the rest', () => {
    for (const { at } of map.spawns) {
      expect(world.isFree(at[0], at[1], at[2], 0.4, 1.8), String(at)).toBe(true);
      expect(nav.nearest(at), String(at)).toBeGreaterThanOrEqual(0);
    }
  });

  it('has every item point in reach, and none inside something solid', () => {
    for (const { at, region } of map.loot) {
      expect(nav.nearest(at, 1.9), `${region} ${at}`).toBeGreaterThanOrEqual(0);
      const p: Point = [at[0], at[1] + 0.15, at[2]];
      expect(
        map.solids.some((s) => [0, 1, 2].every((k) => p[k]! > s.min[k]! && p[k]! < s.max[k]!)),
        `${region} ${at}`,
      ).toBe(false);
    }
  });

  it('fits its doors in 31 bits and keeps loot away from the spawns', () => {
    expect(map.doors.length).toBeLessThan(31);
    for (const s of map.spawns)
      for (const l of map.loot) expect(Math.hypot(s.at[0] - l.at[0], s.at[2] - l.at[2])).toBeGreaterThan(2.5);
  });
});

describe('guns', () => {
  it('spends ammunition and never makes any', () => {
    const a = actor();
    let shots = 0;
    for (let i = 0; i < 60 * 60; i++) {
      const buttons = i % 2 ? BUTTON.fire : 0;
      if (stepActor(a, { buttons, yaw: 0, pitch: 0 }, createWorldOnce, R) & ACT.shot) shots++;
    }
    expect(shots).toBe(GUNS.revolver.capacity + R.start.rounds);
    expect(hold(a, BUTTON.reload, 1) & ACT.reloadStart).toBe(0);
  });

  it('remembers a reload asked right after a shot, without making it faster', () => {
    const a = actor();
    const gun = GUNS.revolver;
    expect(hold(a, BUTTON.fire, OUTLAW_DT) & ACT.shot).toBeTruthy();
    expect(hold(a, BUTTON.reload, OUTLAW_DT) & ACT.reloadStart).toBeTruthy();
    hold(a, 0, gun.cooldown + gun.reloadStart + gun.reloadTime - 0.1);
    expect(a.rounds1).toBe(59);
    hold(a, 0, 0.2);
    expect(a.rounds1).toBe(60);
  });

  it('hold sixty rounds, and a shot interrupts the reload', () => {
    for (const g of Object.values(GUNS)) expect(g.capacity).toBe(60);
    const a = actor();
    a.rounds1 = 2;
    hold(a, BUTTON.reload, 0.5);
    expect(a.rounds1).toBe(2);
    expect(hold(a, BUTTON.fire, 0.3) & ACT.shot).toBeTruthy();
    expect([a.reload, a.rounds1]).toEqual([0, 1]);
  });

  it('come in pairs that fire faster, load for longer and aim worse', () => {
    const [one, two] = [actor(), actor()];
    setGun(two, 1, 'revolver', 120, true);
    expect(capacityOf(two)).toBe(120);
    expect(reloadTimeOf(two)).toBeGreaterThan(reloadTimeOf(one));
    const shots = (a: Actor) => {
      for (let i = 0; i < 180; i++)
        stepActor(a, { buttons: i % 2 ? BUTTON.fire : 0, yaw: 0, pitch: 0 }, createWorldOnce, R);
      return a.shots;
    };
    expect(shots(two)).toBeGreaterThan(shots(one) * 1.5);
    for (const aim of [0, 1]) {
      one.aim = two.aim = aim;
      one.bloom = two.bloom = 0;
      expect(spreadOf(two, R)).toBeGreaterThan(spreadOf(one, R) * 1.7);
    }
    const left = [0, 1].map(() => {
      two.rounds1 -= 1;
      return firedLeft(two);
    });
    expect(left[0]).not.toBe(left[1]);
  });

  it('are each the best at something', () => {
    const list = Object.values(GUNS);
    const best = (value: (g: (typeof list)[number]) => number) =>
      list.toSorted((x, y) => value(y) - value(x))[0]!.id;
    const winners = new Set([
      best((g) => g.damage * g.pellets),
      best((g) => g.range[1]),
      best((g) => -g.equipTime),
      best((g) => (g.damage * g.pellets * g.capacity) / (g.cooldown * g.capacity + g.reloadTime)),
      best((g) => g.damage * (g.slot === 1 ? 1 : 0)),
    ]);
    expect(winners.size).toBeGreaterThanOrEqual(4);
  });

  it('heals slowly, only once per bandage, and stops when shooting', () => {
    const a = actor();
    a.health = 40;
    a.bandages = 1;
    hold(a, BUTTON.heal, 1);
    hold(a, BUTTON.fire, 0.1);
    expect([a.health, a.bandages, a.heal]).toEqual([40, 1, 0]);
    hold(a, 0, 0.1);
    hold(a, BUTTON.heal, 3.1);
    expect([a.health, a.bandages]).toEqual([65, 0]);
  });
});
const createWorldOnce = createWorld();

describe('hitboxes', () => {
  it('finds the head of whoever stands, and air above whoever crouches', () => {
    const body = { x: 0, y: 0, z: -10, yaw: 0.7, eye: 1.62 };
    expect(castBody([0, 1.67, 0], [0, 0, -1], body, 50)?.zone).toBe('head');
    expect(castBody([0, 1.15, 0], [0, 0, -1], { ...body, yaw: Math.PI / 2 }, 50)?.distance).toBeCloseTo(
      9.7,
      0,
    );
    expect(castBody([0, 1.67, 0], [0, 0, -1], { ...body, eye: 1.05 }, 50)).toBeNull();
    expect(castBody([0, 1.67, 0], [0, 0, 1], body, 50)).toBeNull();
  });
});

describe('loot', () => {
  const nobody = { positions: [], held: [] };

  it('never goes over its limits and refills only after the interval', () => {
    const loot = new LootSystem(map.loot, R, createRng(3));
    const demand = { players: 8, ...nobody };
    loot.reset(demand);
    const counts = () => (['weapon', 'ammo', 'bandage'] as const).map((k) => loot.count(k));
    expect(counts()).toEqual([12, 6, 3]);
    // Every gun can be found.
    expect(new Set(loot.items.filter((i) => i.kind === 'weapon').map((i) => i.type)).size).toBe(6);
    for (let t = 0; t < 600_000; t += 1000) {
      loot.update(t, demand);
      const [w, a, b] = counts() as [number, number, number];
      expect(w <= 12 && a <= 6 && b <= 3).toBe(true);
    }
    const box = loot.items.find((i) => i.kind === 'ammo')!;
    loot.remove(box.id);
    loot.update(600_000, demand);
    loot.update(621_000, demand);
    expect(loot.count('ammo')).toBe(5);
    loot.update(637_000, demand);
    expect(loot.count('ammo')).toBe(6);
  });

  it('shrinks with the match but never to nothing', () => {
    const loot = new LootSystem(map.loot, R, createRng(3));
    expect((['weapon', 'ammo', 'bandage'] as const).map((k) => loot.limit(k, 2))).toEqual([6, 3, 1]);
  });

  it('spreads over the town and stays away from players', () => {
    for (let seed = 0; seed < 40; seed++) {
      const loot = new LootSystem(map.loot, R, createRng(seed));
      const at = map.loot[seed % map.loot.length]!.at;
      loot.reset({ players: 8, positions: [at], held: [] });
      const regions = new Map<string, number>();
      for (const i of loot.items) {
        const region = map.loot.find((p) => p.at[0] === i.x && p.at[2] === i.z)!.region;
        regions.set(region, (regions.get(region) ?? 0) + 1);
        expect(Math.hypot(i.x - at[0], (i.y - at[1]) * 2, i.z - at[2])).toBeGreaterThan(8.9);
      }
      expect(Math.max(...regions.values())).toBeLessThanOrEqual(R.loot.perRegion);
    }
  });
});

describe('match', () => {
  class Match {
    now = 1000;
    seq = 0;
    events: OutlawEvent[] = [];
    readonly engine: OutlawEngine;
    constructor(limits = {}, ids = ['a', 'b'], settings: Partial<OutlawMatchSettings> = {}) {
      this.engine = new OutlawEngine({
        seed: 5,
        limits,
        settings: { ...defaultSettings(settings.mode), ...settings },
      });
      for (const id of ids) {
        this.engine.addPlayer({ id, name: id, character: 'cowboy' }, this.now);
        this.engine.setReady(id, true);
      }
      this.run(5.2);
    }
    run(
      seconds: number,
      input: Record<string, Partial<{ buttons: number; yaw: number; pitch: number }>> = {},
    ) {
      for (let t = 0; t < seconds - 1e-9; t += OUTLAW_DT) {
        this.seq++;
        for (const [id, i] of Object.entries(input))
          this.engine.enqueue(id, [{ seq: this.seq, buttons: 0, yaw: 0, pitch: 0, ...i }], this.now);
        this.now += OUTLAW_DT * 1000;
        this.engine.tick(this.now);
        this.events.push(...this.engine.drainEvents());
      }
    }
    actor(id: string) {
      return this.engine.self(id)!.actor;
    }
    /** Both in the street, `b` ten metres ahead of `a`. */
    face(distance = 10) {
      Object.assign(this.actor('a'), { x: -1, y: 0, z: 0, slot: 1 });
      Object.assign(this.actor('b'), { x: -1, y: 0, z: -distance });
      this.run(3);
    }
    of<T extends OutlawEvent['type']>(type: T) {
      return this.events.filter((e): e is Extract<OutlawEvent, { type: T }> => e.type === type);
    }
    kill() {
      this.face();
      this.actor('b').health = 1;
      this.run(OUTLAW_DT, { a: { pitch: -0.03, buttons: BUTTON.fire } });
      this.run(0.05, { a: {} });
    }
  }

  it('starts when everyone is ready, with the starting kit and nothing else', () => {
    const m = new Match();
    expect(m.engine.phase).toBe('PLAYING');
    const a = m.actor('a');
    expect([gunIn(a, 0), gunIn(a, 1), a.rounds1, a.reserve0, a.bandages]).toEqual([
      null,
      'revolver',
      60,
      60,
      0,
    ]);
  });

  it('decides hits, scores, and brings the dead back with a clean kit', () => {
    const m = new Match();
    m.face();
    setGun(m.actor('b'), 0, 'rifle', 4);
    m.actor('b').slot = 0;
    m.actor('b').bandages = 2;
    m.kill();
    expect(m.of('KILL')).toMatchObject([{ killerId: 'a', victimId: 'b', gun: 'revolver' }]);
    expect(m.engine.snapshot().players.map((p) => [p.kills, p.deaths])).toEqual([
      [1, 0],
      [0, 1],
    ]);
    const rifles = () => m.engine.loot.items.filter((i) => i.type === 'rifle' && i.dropped);
    expect(rifles()).toMatchObject([{ amount: 4 }]);
    m.run(4.1);
    const b = m.actor('b');
    expect([b.health, gunIn(b, 0), gunIn(b, 1), b.bandages]).toEqual([100, null, 'revolver', 0]);
    expect(m.engine.snapshot().players[1]).toMatchObject({ alive: true, shielded: true });
    expect(Math.hypot(b.x + 1, b.z + 10)).toBeGreaterThan(15);
  });

  it('protects who has just come back until they shoot', () => {
    const m = new Match();
    m.kill();
    m.run(4.1);
    const [a, b] = [m.actor('a'), m.actor('b')];
    Object.assign(a, { x: -1, y: 0, z: 0, equip: 0 });
    Object.assign(b, { x: -1, y: 0, z: -10 });
    m.run(OUTLAW_DT, { a: { pitch: -0.055, buttons: BUTTON.fire } });
    expect(b.health).toBe(100);
    m.run(OUTLAW_DT, { b: { buttons: BUTTON.fire } });
    m.run(0.5, { a: {}, b: {} });
    m.run(OUTLAW_DT, { a: { pitch: -0.055, buttons: BUTTON.fire } });
    expect(m.of('HIT').length).toBeGreaterThan(1);
  });

  it('judges a shot by what the shooter saw, within limits', () => {
    const hits = (delay: number) => {
      const m = new Match();
      m.face(12);
      m.engine.setPing('a', 80);
      // The target leaves the line of fire; the shooter still saw it there.
      m.run(0.25, { b: { buttons: BUTTON.right }, a: { pitch: -0.03 } });
      m.engine.enqueue('a', [{ seq: ++m.seq, buttons: BUTTON.fire, yaw: 0, pitch: -0.03 }], m.now - delay);
      m.engine.tick((m.now += 16));
      return m.engine.drainEvents().some((e) => e.type === 'HIT');
    };
    expect(hits(0)).toBe(false);
    expect(hits(200)).toBe(true);
  });

  it('gives an item to one player only', () => {
    const m = new Match();
    m.face();
    m.engine.loot.clear();
    m.engine.loot.drop('shotgun', 2, [-1, 0, -1.2], m.now);
    Object.assign(m.actor('b'), { z: -2.4 });
    const down = { pitch: -0.9, buttons: BUTTON.interact };
    m.run(OUTLAW_DT, { a: down, b: { ...down, yaw: Math.PI } });
    expect(m.of('PICKUP')).toHaveLength(1);
    const guns = ['a', 'b'].map((id) => gunIn(m.actor(id), 0));
    expect(guns.filter((g) => g === 'shotgun')).toHaveLength(1);
    expect(m.engine.loot.items).toHaveLength(0);
  });

  it('swaps guns without creating rounds, and keeps the last one', () => {
    const m = new Match();
    m.face();
    m.engine.loot.clear();
    m.run(OUTLAW_DT, { a: { buttons: BUTTON.drop } });
    expect(m.of('REFUSED')).toMatchObject([{ to: 'a', reason: 'last-gun' }]);
    m.engine.loot.drop('heavy', 5, [-1, 0, -1.2], m.now);
    m.run(OUTLAW_DT, { a: { pitch: -0.9, buttons: BUTTON.interact } });
    const a = m.actor('a');
    expect([gunIn(a, 1), roundsIn(a, 1), a.reserve0]).toEqual(['heavy', 5, 60]);
    expect(m.engine.loot.items).toMatchObject([{ type: 'revolver', amount: 60, dropped: true }]);
  });

  it('makes a pair out of two equal guns, and takes it apart again', () => {
    const m = new Match();
    m.face();
    m.engine.loot.clear();
    const pick = () => m.run(OUTLAW_DT, { a: { pitch: -0.9, buttons: BUTTON.interact } });
    m.engine.loot.drop('revolver', 40, [-1, 0, -1.2], m.now);
    pick();
    const a = m.actor('a');
    expect([isTwin(a), a.rounds1]).toEqual([true, 100]);
    expect(m.engine.snapshot().players[0]!.pose & POSE.twin).toBeTruthy();
    m.run(0.1, { a: {} });
    // A third one only gives its rounds.
    m.engine.loot.drop('revolver', 30, [-1, 0, -1.2], m.now);
    pick();
    expect([isTwin(a), a.rounds1, a.reserve0]).toEqual([true, 100, 90]);
    m.run(0.1, { a: {} });
    m.run(OUTLAW_DT, { a: { buttons: BUTTON.drop } });
    expect([isTwin(a), a.rounds1]).toEqual([false, 50]);
    expect(m.engine.loot.items).toMatchObject([{ type: 'revolver', amount: 50 }]);
  });

  it('comes back with the gun chosen while dead, and never changes it in life', () => {
    const m = new Match();
    m.engine.chooseGun('a', 'shotgun');
    expect(gunIn(m.actor('a'), 0)).toBeNull();
    m.kill();
    m.engine.chooseGun('b', 'rifle');
    expect(m.engine.snapshot().players[1]!.loadout).toBe('rifle');
    m.run(4.1);
    const b = m.actor('b');
    expect([gunIn(b, 0), gunIn(b, 1), b.slot, b.rounds0, b.reserve1]).toEqual([
      'rifle',
      'revolver',
      0,
      60,
      60,
    ]);
  });

  it('removes what is left on the ground after a while, and limits how much there is', () => {
    const m = new Match();
    m.engine.loot.clear();
    for (let i = 0; i < 12; i++) m.engine.loot.drop('rifle', 1, [0, 0, 0], m.now);
    expect(m.engine.loot.items).toHaveLength(R.loot.maxDropped);
    m.run(R.loot.droppedMs / 1000 + 0.1);
    expect(m.engine.loot.items.some((i) => i.dropped)).toBe(false);
  });

  it('does not let a client live faster than the clock', () => {
    const m = new Match();
    m.face();
    const { z } = m.actor('a');
    for (let i = 0; i < 60; i++) {
      const burst = Array.from({ length: 6 }, () => ({
        seq: ++m.seq,
        buttons: BUTTON.back,
        yaw: 0,
        pitch: 0,
      }));
      m.engine.enqueue('a', burst, m.now);
      m.engine.tick((m.now += OUTLAW_DT * 1000));
    }
    expect(Math.abs(m.actor('a').z - z)).toBeLessThan(R.move.walk * 1.35);
  });

  it('ends by eliminations and goes back to the lobby', () => {
    const m = new Match({ killLimit: 1 });
    m.kill();
    expect(m.engine.phase).toBe('ENDED');
    expect(m.engine.winnerId).toBe('a');
    m.run(R.endedMs / 1000 + 0.1);
    expect(m.engine.phase).toBe('LOBBY');
    expect(m.engine.snapshot().players.every((p) => !p.ready)).toBe(true);
  });

  it('plays rounds until nobody can catch up, and counts the match apart', () => {
    const m = new Match({ killLimit: 1 }, ['a', 'b'], { rounds: 3 });
    m.kill();
    expect(m.engine.phase).toBe('ROUND_END');
    expect(m.engine.winnerId).toBe('a');
    m.run(R.roundEndMs / 1000 + 0.05);
    expect([m.engine.phase, m.engine.round]).toEqual(['COUNTDOWN', 2]);
    expect(m.engine.snapshot().players[0]).toMatchObject({ kills: 1, roundKills: 0, roundsWon: 1 });
    m.run(5.1);
    m.kill();
    // Two of three: the last round is not needed.
    expect([m.engine.phase, m.engine.winnerId]).toEqual(['ENDED', 'a']);
    expect(m.engine.snapshot().players[0]).toMatchObject({ kills: 2, roundsWon: 2 });
  });

  it('divides people in gangs that cannot hurt their own', () => {
    const m = new Match({ killLimit: 1 }, ['a', 'b', 'c', 'd'], { mode: 'tdm', rounds: 1 });
    expect(m.engine.snapshot().players.map((p) => p.team)).toEqual([1, 2, 1, 2]);
    m.face();
    // A friend in between is neither hurt nor in the way of the bullet.
    Object.assign(m.actor('c'), { x: -1, y: 0, z: -5 });
    m.actor('b').health = 1;
    m.run(OUTLAW_DT, { a: { pitch: -0.03, buttons: BUTTON.fire } });
    expect(m.actor('c').health).toBe(100);
    expect(m.engine.snapshot()).toMatchObject({ phase: 'ENDED', winnerTeam: 1, teamKills: [1, 0] });
  });

  it('starts only with someone on each side, and lets only the host decide', () => {
    const engine = new OutlawEngine({ seed: 1 });
    for (const id of ['a', 'b']) engine.addPlayer({ id, name: id, character: 'cowboy' }, 0);
    const tdm = defaultSettings('tdm', 'boothill');
    engine.changeSettings('b', tdm);
    expect(engine.settings.mode).toBe('ffa');
    engine.changeSettings('a', tdm);
    expect(engine.map.id).toBe('boothill');
    engine.chooseTeam('b', 1);
    for (const id of ['a', 'b']) engine.setReady(id, true);
    engine.tick(16);
    expect(engine.phase).toBe('LOBBY');
    engine.setReady('b', false);
    engine.chooseTeam('b', 2);
    engine.setReady('b', true);
    engine.tick(32);
    expect(engine.phase).toBe('COUNTDOWN');
    engine.removePlayer('b', 50);
    expect(engine.phase).toBe('LOBBY');
  });

  it('gives three sticks of dynamite per round, which kill, dismember and spare who hides', () => {
    const m = new Match({}, ['a', 'b', 'c']);
    m.face(12);
    expect(m.actor('a').dynamite).toBe(3);
    Object.assign(m.actor('c'), { x: -1, z: 14 });
    m.run(OUTLAW_DT, { a: { buttons: BUTTON.dynamite } });
    m.run(0.5, { a: {} });
    expect(m.engine.snapshot().sticks).toHaveLength(1);
    expect(m.actor('a').dynamite).toBe(2);
    m.run(1);
    // It is lying in the street now; one player stands on it and another behind the bank.
    const [stick] = m.engine.snapshot().sticks;
    expect(stick!.y).toBeLessThan(0.2);
    expect(stick!.z).toBeLessThan(-6);
    Object.assign(m.actor('b'), { x: stick!.x + 1, y: 0, z: stick!.z });
    m.run(2);
    expect(m.engine.snapshot().sticks).toHaveLength(0);
    expect(m.of('BLAST')).toHaveLength(1);
    const [kill] = m.of('KILL');
    expect(kill).toMatchObject({ killerId: 'a', victimId: 'b', gun: 'dynamite' });
    expect(kill!.severed.length).toBeGreaterThan(1);
    expect(m.actor('c').health).toBe(100);
    // Death does not refill the pocket.
    m.actor('b').dynamite = 1;
    m.run(4.1);
    expect(m.actor('b').dynamite).toBe(1);
  });

  it('does not reward who blows themselves up', () => {
    const m = new Match();
    m.face(30);
    m.actor('a').health = 20;
    m.run(OUTLAW_DT, { a: { pitch: -1.4, buttons: BUTTON.dynamite } });
    m.run(3, { a: { pitch: -1.4 } });
    expect(m.of('KILL')).toMatchObject([{ killerId: 'a', victimId: 'a' }]);
    expect(m.engine.snapshot().players[0]).toMatchObject({ kills: 0, deaths: 1 });
  });

  it('opens and closes doors for everyone, but not on top of someone', () => {
    const m = new Match();
    const door = map.doors.find((d) => Math.abs(d.hinge[0] + 7.1) < 0.01 && Math.abs(d.hinge[2] + 27) < 1)!;
    Object.assign(m.actor('a'), { x: -5.9, y: 0.2, z: -27 });
    const press = () => {
      m.run(OUTLAW_DT, { a: { yaw: Math.PI / 2, pitch: -0.1 } });
      m.run(OUTLAW_DT, { a: { yaw: Math.PI / 2, pitch: -0.1, buttons: BUTTON.interact } });
    };
    press();
    expect(m.engine.world.isOpen(door.id)).toBe(true);
    Object.assign(m.actor('b'), { x: -7.1, y: 0.2, z: -27 });
    // Looks at the open leaf, by its hinge.
    const yaw = Math.atan2(5.9 - 7.1, 0) + 0;
    expect(yaw).toBeLessThan(0);
    m.run(OUTLAW_DT, { a: { yaw: Math.PI / 2 - 0.4, pitch: -0.1 } });
    m.run(OUTLAW_DT, { a: { yaw: Math.PI / 2 - 0.4, pitch: -0.1, buttons: BUTTON.interact } });
    expect(m.engine.world.isOpen(door.id)).toBe(true);
    expect(m.of('REFUSED').at(-1)).toMatchObject({ reason: 'blocked' });
    Object.assign(m.actor('b'), { x: 0 });
    m.run(OUTLAW_DT, { a: { yaw: Math.PI / 2 - 0.4, pitch: -0.1 } });
    m.run(OUTLAW_DT, { a: { yaw: Math.PI / 2 - 0.4, pitch: -0.1, buttons: BUTTON.interact } });
    expect(m.engine.world.isOpen(door.id)).toBe(false);
  });
});

describe('bots', () => {
  const lobby = (map: OutlawMatchSettings['map'] = 'dustfall') => {
    const engine = new OutlawEngine({ seed: 5, settings: defaultSettings('ffa', map) });
    engine.addPlayer({ id: 'a', name: 'a', character: 'cowboy' }, 0);
    engine.addPlayer({ id: 'b', name: 'b', character: 'cowboy' }, 0);
    return engine;
  };
  const bots = (engine: OutlawEngine) => engine.snapshot().players.filter((p) => p.bot);

  it('come and go by order of the host only, up to a full town', () => {
    const engine = lobby();
    engine.addBot('b', 'easy', 0);
    expect(bots(engine)).toHaveLength(0);
    for (let i = 0; i < 9; i++) engine.addBot('a', 'hard', 0);
    expect(bots(engine)).toHaveLength(6);
    expect(bots(engine).every((p) => p.ready && p.bot === 'hard')).toBe(true);
    expect(new Set(bots(engine).map((p) => p.name)).size).toBe(6);
    engine.removeBot('b', bots(engine)[0]!.id, 0);
    engine.removeBot('a', 'b', 0);
    expect(engine.snapshot().players).toHaveLength(8);
    engine.removeBot('a', bots(engine)[0]!.id, 0);
    expect(bots(engine)).toHaveLength(5);
  });

  it('give their place to people, and never become the host', () => {
    const engine = lobby();
    for (let i = 0; i < 6; i++) engine.addBot('a', 'easy', 0);
    engine.addPlayer({ id: 'c', name: 'c', character: 'cowboy' }, 0);
    expect(engine.snapshot().players).toHaveLength(8);
    expect(bots(engine)).toHaveLength(5);
    engine.removePlayer('a', 0);
    engine.removePlayer('b', 0);
    expect(engine.hostId).toBe('c');
  });

  it('let one person play alone against them', () => {
    const engine = lobby();
    engine.removePlayer('b', 0);
    engine.addBot('a', 'medium', 0);
    engine.tick(10);
    expect(engine.phase).toBe('LOBBY');
    engine.setReady('a', true);
    engine.tick(20);
    expect(engine.phase).toBe('COUNTDOWN');
  });

  it.each(OUTLAW_MAP_IDS)('fight in %s, and the better ones win', (id) => {
    const engine = new OutlawEngine({
      seed: 11,
      settings: defaultSettings('ffa', id),
      limits: { killLimit: 999, timeLimitMs: 240_000 },
    });
    for (let i = 0; i < 8; i++) engine.addBot('', i % 2 ? 'hard' : 'easy', 0);
    for (let now = 0; engine.phase !== 'ENDED';) engine.tick((now += OUTLAW_DT * 1000));
    const kills = (level: string) =>
      bots(engine).reduce((sum, p) => sum + (p.bot === level ? p.kills : 0), 0);
    expect(kills('easy') + kills('hard')).toBeGreaterThan(15);
    expect(kills('hard')).toBeGreaterThan(kills('easy') * 1.5);
  });
});
