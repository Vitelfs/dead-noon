import {
  MAP_SIZES,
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
  LOADOUT_GUNS,
  MELEES,
  PANES,
  DOORS,
  OutlawEngine,
  MAP_CROWDS,
  outlawMap,
  packActor,
  reloadTimeOf,
  roundsIn,
  setGun,
  MATERIALS,
  OBJECTS,
  pelletDamage,
  putProp,
  World,
  type PropKind,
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

const PLACES = OUTLAW_MAP_IDS.flatMap((id) => MAP_SIZES.map((size) => ({ id, size })));
describe.each(PLACES)('map $id, $size', ({ id, size }) => {
  const map = outlawMap(id, size);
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

  it('has room for everybody it is made for', () => {
    const { min, max } = map.bounds;
    const area = (max[0] - min[0]) * (max[2] - min[2]);
    const most = MAP_CROWDS[size][1];
    expect(area / most).toBeGreaterThan(320);
    expect(area / most).toBeLessThan(560);
    expect(map.spawns.length).toBeGreaterThanOrEqual(Math.min(most * 1.5, 7));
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
    expect(shots).toBe(GUNS.revolver.capacity * (1 + GUNS.revolver.magazines));
    expect(hold(a, BUTTON.reload, 1) & ACT.reloadStart).toBe(0);
  });

  it('remembers a reload asked right after a shot, without making it faster', () => {
    const a = actor();
    const gun = GUNS.revolver;
    expect(hold(a, BUTTON.fire, OUTLAW_DT) & ACT.shot).toBeTruthy();
    expect(hold(a, BUTTON.reload, OUTLAW_DT) & ACT.reloadStart).toBeTruthy();
    hold(a, 0, gun.cooldown + gun.reloadStart + gun.reloadTime - 0.1);
    expect(a.rounds1).toBe(gun.capacity - 1);
    hold(a, 0, 0.2);
    expect(a.rounds1).toBe(gun.capacity);
  });

  it('lets a shot interrupt the reload', () => {
    const a = actor();
    a.rounds1 = 2;
    hold(a, BUTTON.reload, 0.5);
    expect(a.rounds1).toBe(2);
    expect(hold(a, BUTTON.fire, 0.3) & ACT.shot).toBeTruthy();
    expect([a.reload, a.rounds1]).toEqual([0, 1]);
  });

  it('come in pairs that fire faster, load for longer and aim worse', () => {
    const [one, two] = [actor(), actor()];
    setGun(two, 1, 'revolver', GUNS.revolver.capacity * 2, true);
    expect(capacityOf(two)).toBe(GUNS.revolver.capacity * 2);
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
    two.rounds1 = 8;
    const left = [0, 1].map(() => {
      two.rounds1 -= 1;
      return firedLeft(two);
    });
    expect(left[0]).not.toBe(left[1]);
  });

  it('kill with one shot in the head up to a distance of their own', () => {
    for (const g of LOADOUT_GUNS.map((id) => GUNS[id])) {
      expect(pelletDamage(g, 'head', g.headKill)).toBeGreaterThanOrEqual(R.maxHealth);
      expect(pelletDamage(g, 'head', 200)).toBeLessThan(R.maxHealth);
      expect(pelletDamage(g, 'torso', 1)).toBeLessThan(R.maxHealth);
      // What went through a wall is not worth as much.
      expect(pelletDamage(g, 'head', 1, 0.3)).toBeLessThan(R.maxHealth);
    }
    expect(GUNS.revolver.headKill).toBe(7);
  });

  it('are each the best at something', () => {
    const list = LOADOUT_GUNS.map((id) => GUNS[id]);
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
    const body = { x: 0, y: 0, z: -10, yaw: 0.7, eye: 1.62, pose: 0, speed: 0 };
    expect(castBody([0, 1.67, 0], [0, 0, -1], body, 50)?.zone).toBe('head');
    expect(castBody([0, 1.15, 0], [0, 0, -1], { ...body, yaw: Math.PI / 2 }, 50)?.distance).toBeCloseTo(
      9.7,
      0,
    );
    expect(castBody([0, 1.67, 0], [0, 0, -1], { ...body, eye: 1.05 }, 50)).toBeNull();
    expect(castBody([0, 1.67, 0], [0, 0, 1], body, 50)).toBeNull();
  });

  it('follow the pose: nobody has legs where a roll has none', () => {
    const body = { x: 0, y: 0, z: -10, yaw: 0, eye: 1.62, pose: 0, speed: 0 };
    const chest = { from: [0, 1.3, 0] as Point, to: [0, 0, -1] as Point };
    expect(castBody(chest.from, chest.to, body, 50)).not.toBeNull();
    expect(castBody(chest.from, chest.to, { ...body, eye: 0.7, pose: POSE.rolling }, 50)).toBeNull();
    expect(castBody([0, 0.6, 0], chest.to, { ...body, eye: 0.7, pose: POSE.rolling }, 50)).not.toBeNull();
  });
});

describe('objects', () => {
  const place = (kind: PropKind, turn = 0) => {
    const town = { ...map, props: [], solids: [] } as unknown as typeof map;
    putProp(town, kind, [0, 0, 0], turn);
    return new World(town.solids, []);
  };
  const cost = (kind: PropKind, y = 0.5) =>
    place(kind)
      .trace([0, y, 6], [0, 0, -1], 12)
      .reduce((sum, c) => sum + c.cost, 0);

  it('let bullets through by what they are made of', () => {
    expect(cost('crate')).toBeGreaterThan(0);
    expect(cost('crate')).toBeLessThan(GUNS.revolver.power);
    expect(cost('barrel')).toBeLessThan(GUNS.revolver.power);
    expect(cost('tent')).toBeLessThan(GUNS.derringer.power);
    for (const kind of Object.keys(OBJECTS) as PropKind[]) {
      const { size, material } = OBJECTS[kind];
      if (size && MATERIALS[material].resistance === Infinity && kind !== 'grave')
        expect(cost(kind, size[1] * 0.4), kind).toBe(Infinity);
    }
  });

  it('are as thin for bullets as they look, and still whole for people', () => {
    const table = place('table');
    // Under the top and beside the leg there is only air.
    expect(table.trace([0.4, 0.4, 6], [0, 0, -1], 12)).toEqual([]);
    expect(table.trace([0.4, 0.75, 6], [0, 0, -1], 12)).toHaveLength(1);
    expect(table.isFree(0.4, 0.1, 0, 0.2, 1.7)).toBe(false);
    // A cylinder has no corners.
    expect(place('barrel').trace([0.32, 0.5, 6], [0, 0, -1], 12)[0]?.distance).toBeGreaterThan(5.7);
  });

  it('are no longer there once broken', () => {
    const town = place('crate');
    town.broken.add(0);
    expect(town.trace([0, 0.5, 6], [0, 0, -1], 12)).toEqual([]);
    expect(town.isFree(0, 0.1, 0, 0.3, 1.7)).toBe(true);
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
    expect(loot.count('dynamite')).toBe(0);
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
      GUNS.revolver.capacity,
      GUNS.revolver.capacity * GUNS.revolver.magazines,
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
    m.run(0.1, { b: {} });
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
    expect([gunIn(a, 1), roundsIn(a, 1), a.reserve0]).toEqual(['heavy', 5, 36]);
    expect(m.engine.loot.items).toMatchObject([{ type: 'revolver', amount: 6, dropped: true }]);
  });

  it('makes a pair out of two equal guns, and takes it apart again', () => {
    const m = new Match();
    m.face();
    m.engine.loot.clear();
    const pick = () => m.run(OUTLAW_DT, { a: { pitch: -0.9, buttons: BUTTON.interact } });
    m.engine.loot.drop('revolver', 4, [-1, 0, -1.2], m.now);
    pick();
    const a = m.actor('a');
    expect([isTwin(a), a.rounds1]).toEqual([true, 10]);
    expect(m.engine.snapshot().players[0]!.pose & POSE.twin).toBeTruthy();
    m.run(0.1, { a: {} });
    // A third one only gives its rounds.
    m.engine.loot.drop('revolver', 6, [-1, 0, -1.2], m.now);
    pick();
    expect([isTwin(a), a.rounds1, a.reserve0]).toEqual([true, 10, 42]);
    m.run(0.1, { a: {} });
    m.run(OUTLAW_DT, { a: { buttons: BUTTON.drop } });
    expect([isTwin(a), a.rounds1]).toEqual([false, 5]);
    expect(m.engine.loot.items).toMatchObject([{ type: 'revolver', amount: 5 }]);
  });

  it('leaves a stick of dynamite in the town every forty seconds', () => {
    const m = new Match();
    m.face();
    const sticks = () => m.engine.loot.items.filter((i) => i.kind === 'dynamite');
    for (let s = 0; s < 34; s++) m.run(1);
    expect(sticks()).toHaveLength(0);
    m.run(8);
    expect(sticks()).toHaveLength(1);
    m.run(40);
    expect(sticks()).toHaveLength(2);
    const a = m.actor('a');
    const [s] = sticks();
    Object.assign(a, { x: s!.x, y: s!.y, z: s!.z + 0.9, dynamite: 2 });
    const take = () => {
      m.run(0.1, { a: {} });
      m.run(OUTLAW_DT, { a: { pitch: -1, buttons: BUTTON.interact } });
    };
    take();
    expect([a.dynamite, sticks().length]).toEqual([3, 1]);
  });

  it('breaks what a bullet goes through, hits whoever is behind, and mends it for the next round', () => {
    const m = new Match({}, ['a', 'b'], { rounds: 3 });
    // A crate of the map, with room on both sides.
    const { props, solids } = m.engine.map;
    const free = (id: number) => {
      const s = solids.find((x) => x.object === id);
      const { kind, at } = props[id]!;
      if (kind !== 'crate' || !s || at[1] > 0.01) return false;
      return [-1, 1].every((k) => m.engine.world.isFree(at[0], 0.1, at[2] + k * 1.4, 0.5, 1.8));
    };
    const id = props.findIndex((_, i) => free(i));
    expect(id).toBeGreaterThanOrEqual(0);
    const [x, , z] = props[id]!.at;
    m.run(3);
    const [a, b] = [m.actor('a'), m.actor('b')];
    Object.assign(a, { x, y: 0, z: z + 1.4, slot: 1, aim: 1 });
    Object.assign(b, { x, y: 0, z: z - 1.4 });
    m.run(0.1, { a: {}, b: { buttons: BUTTON.crouch } });
    const before = b.health;
    for (let i = 0; i < 12 && b.health > 0 && !m.of('BREAK').length; i++) {
      m.run(OUTLAW_DT, { a: { pitch: -0.45, buttons: BUTTON.fire }, b: { buttons: BUTTON.crouch } });
      m.run(0.4, { a: { pitch: -0.45 }, b: { buttons: BUTTON.crouch } });
    }
    expect(b.health).toBeLessThan(before);
    expect(m.of('SHOT').some((e) => e.impacts.some((p) => p.through && p.surface === 'wood'))).toBe(true);
    expect(m.of('BREAK').map((e) => e.object)).toContain(id);
    expect(m.engine.snapshot().broken).toContain(id);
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
      GUNS.rifle.capacity,
      GUNS.rifle.capacity * GUNS.rifle.magazines,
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
    const m = new Match({ pointLimit: 1 });
    m.kill();
    expect(m.engine.phase).toBe('ENDED');
    expect(m.engine.winnerId).toBe('a');
    m.run(R.endedMs / 1000 + 0.1);
    expect(m.engine.phase).toBe('LOBBY');
    expect(m.engine.snapshot().players.every((p) => !p.ready)).toBe(true);
  });

  it('plays rounds until nobody can catch up, and counts the match apart', () => {
    const m = new Match({ pointLimit: 1 }, ['a', 'b'], { rounds: 3 });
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
    const m = new Match({ pointLimit: 1 }, ['a', 'b', 'c', 'd'], { mode: 'tdm', rounds: 1 });
    expect(m.engine.snapshot().players.map((p) => p.team)).toEqual([1, 2, 1, 2]);
    m.face();
    // A friend in between is neither hurt nor in the way of the bullet.
    Object.assign(m.actor('c'), { x: -1, y: 0, z: -5 });
    m.actor('b').health = 1;
    m.run(OUTLAW_DT, { a: { pitch: -0.03, buttons: BUTTON.fire } });
    expect(m.actor('c').health).toBe(100);
    expect(m.engine.snapshot()).toMatchObject({ phase: 'ENDED', winnerTeam: 1, teamPoints: [1, 0] });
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

  it('forgets what was pressed by who dies, and what is held down by who is born', () => {
    const m = new Match();
    m.face();
    m.actor('b').health = 1;
    const held = { buttons: BUTTON.fire | BUTTON.dynamite | BUTTON.forward };
    m.run(OUTLAW_DT, { a: { pitch: -0.03, buttons: BUTTON.fire }, b: held });
    m.events = [];
    m.run(5, { a: {}, b: held });
    expect(m.engine.snapshot().players[1]!.alive).toBe(true);
    expect(m.of('SHOT').filter((e) => e.playerId === 'b')).toHaveLength(0);
    expect(m.engine.snapshot().sticks).toHaveLength(0);
    // Let go and pressed again, it is an order like any other.
    m.run(0.1, { b: {} });
    m.run(OUTLAW_DT, { b: { buttons: BUTTON.fire } });
    expect(m.of('SHOT').filter((e) => e.playerId === 'b')).toHaveLength(1);
  });

  it('does not fire at the signal what was held down before it', () => {
    const engine = new OutlawEngine({ seed: 5 });
    for (const id of ['a', 'b']) {
      engine.addPlayer({ id, name: id, character: 'cowboy' }, 0);
      engine.setReady(id, true);
    }
    const shots = [];
    for (let seq = 1; seq < 420; seq++) {
      engine.enqueue('a', [{ seq, buttons: BUTTON.fire, yaw: 0, pitch: 0 }], seq * 16.7);
      engine.tick(seq * 16.7);
      shots.push(...engine.drainEvents().filter((e) => e.type === 'SHOT'));
    }
    expect(engine.phase).toBe('PLAYING');
    expect(shots).toHaveLength(0);
  });

  /** One blow of `a`, with the blade already in hand. */
  const stab = (m: Match, input = {}) => {
    m.run(0.5, { a: { buttons: BUTTON.slot3, ...input } });
    m.run(OUTLAW_DT, { a: { buttons: BUTTON.fire, ...input } });
    m.run(0.5, { a: input });
  };

  it('cuts whoever is within reach, and kills at once from behind', () => {
    for (const [yaw, back] of [
      [Math.PI, false],
      [0, true],
    ] as const) {
      const m = new Match();
      m.face(1.3);
      m.run(0.1, { b: { yaw } });
      stab(m);
      expect(m.of('SWING')).toMatchObject([{ playerId: 'a', tool: 'knife', back }]);
      expect(m.of('STRIKE')).toMatchObject([{ impact: { surface: 'body' } }]);
      if (back) expect(m.of('KILL')).toMatchObject([{ gun: 'knife', backstab: true, victimId: 'b' }]);
      else expect(m.actor('b').health).toBeLessThan(100);
      expect(m.of('KILL')).toHaveLength(back ? 1 : 0);
    }
    const far = new Match();
    far.face(3);
    stab(far);
    expect(far.actor('b').health).toBe(100);
  });

  it('has blades that differ: the axe hits hardest and the switchblade soonest', () => {
    const all = Object.values(MELEES);
    expect(all.toSorted((x, y) => y.damage - x.damage)[0]!.id).toBe('axe');
    expect(all.toSorted((x, y) => x.cooldown - y.cooldown)[0]!.id).toBe('switchblade');
    for (const b of all) expect(b.damage * 1.25 < R.maxHealth || b.id === 'axe').toBe(true);
    const m = new Match();
    m.engine.chooseGun('a', 'axe');
    m.engine.chooseGun('a', 'sharps');
    expect(m.engine.snapshot().players[0]).toMatchObject({ blade: 'axe', loadout: 'revolver' });
    // It stays with its owner.
    m.run(0.1, { a: { buttons: BUTTON.slot3 } });
    m.run(OUTLAW_DT, { a: { buttons: BUTTON.drop } });
    expect(m.of('REFUSED').at(-1)).toMatchObject({ reason: 'blade' });
  });

  it('goes back to the gun without waiting for the end of a blow', () => {
    const m = new Match();
    m.run(0.5, { a: { buttons: BUTTON.slot3 } });
    m.run(OUTLAW_DT, { a: { buttons: BUTTON.fire } });
    expect(m.actor('a')).toMatchObject({ slot: 2 });
    expect(m.actor('a').swing).toBeGreaterThan(0);
    m.run(OUTLAW_DT, { a: { buttons: BUTTON.slot2 } });
    expect(m.actor('a')).toMatchObject({ slot: 1, swing: 0 });
  });

  it('breaks the glass of the windows and the doors that somebody insists on', () => {
    const m = new Match();
    m.run(3);
    const front = map.doors.find((d) => Math.abs(d.hinge[0] + 7.1) < 0.01 && Math.abs(d.hinge[2] + 27) < 1)!;
    m.engine.chooseGun('a', 'axe');
    Object.assign(m.actor('a'), { x: -5.9, y: 0.2, z: -27, blade: 4 });
    for (let i = 0; i < 4; i++) {
      stab(m, { yaw: Math.PI / 2 });
      m.run(0.6, { a: { yaw: Math.PI / 2 } });
    }
    expect(m.of('BREAK').map((e) => e.object)).toContain(DOORS + front.id);
    expect(m.engine.world.isOpen(front.id)).toBe(true);
    // Through the window of the sheriff.
    Object.assign(m.actor('a'), { x: 6.2, y: 0.2, z: -15.8, slot: 1 });
    m.run(0.5, { a: { yaw: -Math.PI / 2, buttons: BUTTON.forward } });
    m.run(1, { a: { yaw: -Math.PI / 2, buttons: BUTTON.forward | BUTTON.jump } });
    expect(m.of('BREAK').some((e) => e.object >= PANES && e.object < DOORS)).toBe(true);
  });

  it('blows up kegs, and whoever stands beside them', () => {
    const m = new Match();
    m.run(3);
    const { props, solids } = m.engine.map;
    const kegs = props.flatMap((p, i) => (p.kind === 'keg' && solids.some((s) => s.object === i) ? [i] : []));
    expect(kegs.length).toBeGreaterThan(1);
    const id = kegs.find((i) => {
      const [x, , z] = props[i]!.at;
      return (
        m.engine.world.isFree(x, 0.1, z + 5, 0.5, 1.8) &&
        m.engine.world.sees([x, 0.5, z + 5], [x, 0.5, z + 0.4])
      );
    })!;
    const [x, , z] = props[id]!.at;
    Object.assign(m.actor('a'), { x, y: 0, z: z + 5, slot: 1 });
    Object.assign(m.actor('b'), { x: x + 0.8, y: 0, z: z + 0.8 });
    for (let i = 0; i < 4; i++) {
      m.run(OUTLAW_DT, { a: { pitch: -0.22, buttons: BUTTON.fire } });
      m.run(0.6, { a: { pitch: -0.22 } });
    }
    expect(m.of('BLAST').length).toBeGreaterThan(0);
    expect(m.of('KILL')).toMatchObject([{ killerId: 'a', victimId: 'b', gun: 'keg' }]);
  });

  it('puts a price on whoever does not stop killing, and pays it', () => {
    const m = new Match({ pointLimit: 99 });
    for (let i = 0; i < 3; i++) {
      m.kill();
      m.run(4.5, { a: {}, b: {} });
    }
    expect(m.of('WANTED')).toEqual([{ type: 'WANTED', playerId: 'a', bounty: 1 }]);
    expect(m.engine.snapshot().players[0]).toMatchObject({ roundKills: 3, roundPoints: 3, bounty: 1 });
    m.run(1, { a: { buttons: BUTTON.fire }, b: {} });
    m.face();
    m.actor('a').health = 1;
    m.run(OUTLAW_DT, { b: { yaw: Math.PI, pitch: -0.03, buttons: BUTTON.fire } });
    expect(m.of('KILL').at(-1)).toMatchObject({ killerId: 'b', bounty: 1 });
    const [a, b] = m.engine.snapshot().players;
    expect([a!.bounty, b!.roundKills, b!.roundPoints]).toEqual([0, 1, 2]);
  });

  it('brings a crate that opens for whoever holds the key for long enough', () => {
    const m = new Match();
    for (let s = 0; s < 46; s++) m.run(1);
    expect(m.of('SUPPLY')).toMatchObject([{ state: 'coming' }]);
    const [crate] = m.engine.snapshot().supplies;
    const beside = () => Object.assign(m.actor('a'), { x: crate!.x, y: crate!.y, z: crate!.z + 1.05 });
    const prying = { pitch: -0.9, buttons: BUTTON.interact };
    beside();
    m.run(1, { a: prying });
    expect(m.engine.snapshot().supplies[0]!.progress).toBe(0);
    m.run(10, { a: {} });
    beside();
    m.run(1.5, { a: prying });
    const half = m.engine.snapshot().supplies[0]!;
    expect(half.by).toBe('a');
    expect(half.progress).toBeGreaterThan(0.4);
    // Letting go loses it little by little.
    m.run(1, { a: {} });
    expect(m.engine.snapshot().supplies[0]!.progress).toBeLessThan(half.progress);
    beside();
    m.run(3, { a: prying });
    expect(m.of('SUPPLY').at(-1)).toMatchObject({ state: 'opened', playerId: 'a' });
    expect(m.engine.snapshot().supplies).toHaveLength(0);
    expect(m.engine.loot.items.filter((i) => i.dropped).length).toBeGreaterThan(1);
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

  it('come and go by order of the host only, like people, up to a full town', () => {
    const engine = lobby();
    engine.addBot('b', 'easy', 0);
    expect(bots(engine)).toHaveLength(0);
    for (let i = 0; i < 9; i++) engine.addBot('a', 'hard', 0);
    expect(bots(engine)).toHaveLength(6);
    expect(bots(engine).every((p) => p.ready && p.bot === 'hard')).toBe(true);
    expect(new Set(bots(engine).map((p) => p.name)).size).toBe(6);
    expect(engine.kick('b', bots(engine)[0]!.id, 0)).toBe(false);
    expect(engine.kick('a', 'a', 0)).toBe(false);
    expect(engine.snapshot().players).toHaveLength(8);
    expect(engine.kick('a', bots(engine)[0]!.id, 0)).toBe(true);
    expect(engine.kick('a', 'b', 0)).toBe(true);
    expect(bots(engine)).toHaveLength(5);
    expect(engine.snapshot().players.some((p) => p.id === 'b')).toBe(false);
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

  it('fill a room of sixteen, and leave when it becomes smaller', () => {
    const engine = new OutlawEngine({
      seed: 4,
      settings: { ...defaultSettings(), size: 'large', players: 16 },
    });
    for (const id of ['a', 'b', 'c']) engine.addPlayer({ id, name: id, character: 'cowboy' }, 0);
    for (let i = 0; i < 20; i++) engine.addBot('a', 'easy', 0);
    expect(engine.snapshot().players).toHaveLength(16);
    expect(engine.snapshot().players.every((p) => p.character)).toBe(true);
    engine.changeSettings('a', { ...engine.settings, players: 2 });
    expect(engine.settings.players).toBe(16);
    engine.changeSettings('a', { ...engine.settings, players: 4, size: 'small' });
    expect(
      engine
        .snapshot()
        .players.map((p) => p.id)
        .slice(0, 3),
    ).toEqual(['a', 'b', 'c']);
    expect(bots(engine)).toHaveLength(1);
    expect(engine.map.size).toBe('small');
  });

  it.each(OUTLAW_MAP_IDS)(
    'fight in %s, and the better ones win',
    (id) => {
      const engine = new OutlawEngine({
        seed: 11,
        settings: defaultSettings('ffa', id),
        limits: { pointLimit: 999, timeLimitMs: 240_000 },
      });
      for (let i = 0; i < 8; i++) engine.addBot('', i % 2 ? 'hard' : 'easy', 0);
      for (let now = 0; engine.phase !== 'ENDED';) engine.tick((now += OUTLAW_DT * 1000));
      const kills = (level: string) =>
        bots(engine).reduce((sum, p) => sum + (p.bot === level ? p.kills : 0), 0);
      expect(kills('easy') + kills('hard')).toBeGreaterThan(15);
      expect(kills('hard')).toBeGreaterThan(kills('easy') * 1.5);
    },
    30_000,
  );
});
