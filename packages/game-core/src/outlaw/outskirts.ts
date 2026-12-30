import type { LootKind } from '@dead-noon/shared-types';
import {
  GROUND,
  type Opening,
  type OutlawMap,
  Plan,
  putFence,
  putProp,
  putTower,
  STOREY,
  type Style,
  WALL,
} from './plan.ts';
import type { PropKind } from './objects.ts';

/**
 * What surrounds a town when many people play in it: a row of buildings on each side, with a lane
 * in front and an alley behind. They are the same kinds of building everywhere, in other colours.
 */
const LOW = [0, STOREY] as const;
const HIGH = [STOREY, STOREY * 2] as const;
const UP = STOREY + WALL;
const TOP = STOREY * 2 + WALL;
const ANY: LootKind[] = ['weapon', 'ammo', 'bandage'];
const SUPPLIES: LootKind[] = ['ammo', 'bandage'];
/** Doors travel in the bits of one number. Past this many, doorways are just open. */
const MAX_DOORS = 30;

export interface Lot {
  region: string;
  facing: 'east' | 'west';
  x: number;
  z: number;
  style: Style;
  sign: string;
}

function door(map: OutlawMap, at: number): Opening {
  return { kind: 'door', at, ...(map.doors.length < MAX_DOORS && { leaf: 'wood' as const }) };
}
const plan = (map: OutlawMap, lot: Lot, width: number, depth: number) =>
  new Plan(map, lot.region, lot.facing, lot.x, lot.z, width, depth, lot.style);

/** One room, 8 by 7. */
export function cottage(map: OutlawMap, lot: Lot): void {
  const p = plan(map, lot, 8, 7);
  p.storey(LOW, {
    front: [door(map, -1.8), { kind: 'window', at: 1.8 }],
    back: [door(map, 2)],
    left: [{ kind: 'window', at: 4.6 }],
    right: [{ kind: 'window', at: 2.4 }],
  });
  p.floor(GROUND);
  p.prop('bed', -3, 5.6, GROUND, 180);
  p.against('dresser', 'left', 2.4, GROUND);
  p.against('cupboard', 'right', 4.9, GROUND);
  p.prop('rug', 0, 3.4, GROUND);
  p.against('bookcase', 'back', -0.9, GROUND);
  p.prop('table', 2, 2.6, GROUND);
  p.prop('chair', 1, 2.8, GROUND, 90);
  p.prop('plant', 3.4, 0.6, GROUND);
  p.against('painting', 'back', 0.4, 2);
  p.gable(UP, 1.7, 'u', '#5f4431');
  p.porch(1.6);
  if (lot.sign) p.sign(lot.sign, STOREY + 0.75, -1.7);
  p.room(0, STOREY);
  p.loot(-1.4, 5, GROUND, ...ANY);
  p.loot(2.8, 5.8, GROUND, ...SUPPLIES);
}

/** Two storeys, 14 by 10, with a balcony that has stairs of its own at the left end. */
export function lodge(map: OutlawMap, lot: Lot): void {
  const p = plan(map, lot, 14, 10);
  const stairs = { u: [5.6, 6.8], v: [4.6, 7.9] } as const;
  p.storey(LOW, {
    front: [
      { kind: 'window', at: -4.6, width: 1.5 },
      { kind: 'batwing', at: -0.6 },
      { kind: 'window', at: 3.6 },
    ],
    back: [door(map, 1.6), { kind: 'window', at: -4 }],
    left: [{ kind: 'window', at: 3 }],
    right: [{ kind: 'door', at: 2 }],
  });
  p.floor(GROUND);
  p.block('counter', [-4.6, -3.9], [3.2, 7.6], [GROUND, GROUND + 1.08], { colors: ['#5a3a24', '#7d5631'] });
  p.against('shelf', 'left', 5.6, GROUND);
  for (const v of [3.8, 5.2, 6.6]) p.prop('stool', -3.4, v, GROUND);
  p.prop('poker', 1.4, 3.6, GROUND);
  p.prop('chair', 2.5, 3.6, GROUND, -90);
  p.prop('chair', 0.3, 3.8, GROUND, 90);
  p.prop('rug', 1.2, 6.2, GROUND);
  p.against('cupboard', 'back', 3.8, GROUND);
  p.against('clock', 'back', -1, GROUND);
  p.stairs('v', stairs.v[1], stairs.v[0], stairs.u, GROUND, UP);
  p.floor(UP, stairs);
  p.storey(HIGH, {
    front: [{ kind: 'window', at: -5 }, { kind: 'window', at: -1.4 }, door(map, 2.4)],
    back: [
      { kind: 'window', at: -4 },
      { kind: 'window', at: 1 },
    ],
    left: [{ kind: 'window', at: 6 }],
  });
  p.wall('u', 4.3, [-6.8, 6.8], HIGH, [
    { kind: 'door', at: -4 },
    { kind: 'door', at: 1.6 },
    { kind: 'door', at: 6.1, width: 1.2 },
  ]);
  p.wall('v', 0.3, [WALL, 4.2], HIGH);
  p.rail('v', 5.55, stairs.v, UP);
  p.rail('u', stairs.v[1] + 0.05, stairs.u, UP);
  p.prop('bed', -6.1, 1.4, UP);
  p.against('wardrobe', 'left', 3.4, UP);
  p.prop('rug', -3, 2.2, UP);
  p.against('desk', 'right', 1.8, UP);
  p.prop('bed', -0.6, 8.6, UP, 180);
  p.prop('bed', -6.1, 8.4, UP, 180);
  p.against('dresser', 'back', -2.4, UP);
  p.flatRoof(TOP, 1);
  p.porch(2, { open: 'left' });
  if (lot.sign) p.sign(lot.sign, TOP + 0.3);
  p.room(0, TOP);
  p.stairs('u', -10.6, -7, [-1.6, -0.4], 0, UP);
  p.loot(3.6, 8.4, GROUND, ...ANY);
  p.loot(-5.4, 8.6, GROUND, ...SUPPLIES);
  p.loot(-3, 2, UP, ...ANY);
  p.loot(2.6, 7.6, UP, ...SUPPLIES);
}

/** Large and open, 13 by 13, with a loft over one half. */
export function barn(map: OutlawMap, lot: Lot): void {
  const p = plan(map, lot, 13, 13);
  p.storey(LOW, {
    front: [{ kind: 'barn', at: -1 }],
    back: [{ kind: 'barn', at: -1 }],
    left: [{ kind: 'door', at: 4 }],
    right: [{ kind: 'window', at: 9 }],
  });
  p.floor(GROUND);
  p.prop('hay', -5.4, 11.6, GROUND);
  p.prop('hay', -5.4, 10.4, GROUND);
  p.prop('hay', 4.6, 10.6, GROUND);
  p.prop('crate', -4.8, 1.2, GROUND);
  p.prop('barrel', 2.4, 0.9, GROUND);
  p.prop('cart', -4.6, 7.4, GROUND);
  p.against('workbench', 'right', 6, GROUND);
  p.against('wheel', 'right', 3.4, GROUND);
  p.prop('crate', 3.4, 12, GROUND);
  p.stairs('v', 4, 7.3, [0.1, 1.3], GROUND, UP);
  p.floor(UP, undefined, { u: [1.5, 6.3], v: [WALL, 12.8] });
  p.floor(UP, undefined, { u: [0.1, 1.5], v: [7.3, 9] });
  p.rail('v', 1.55, [WALL, 7.3], UP);
  p.rail('v', 0.15, [7.3, 9], UP);
  p.rail('u', 8.95, [0.1, 1.5], UP);
  p.rail('v', 1.55, [9, 12.8], UP);
  p.storey(HIGH, {
    front: [{ kind: 'window', at: 4, width: 1.6, sill: 0.35, height: 1.9 }],
    back: [{ kind: 'window', at: 4, width: 1.6, sill: 0.35, height: 1.9 }],
  });
  p.prop('hay', 5.3, 3.4, UP);
  p.gable(TOP, 2.6, 'v', '#5f4431');
  if (lot.sign) p.sign(lot.sign, 5.75);
  p.room(0, TOP);
  p.loot(3.4, 11.4, UP, ...ANY);
  p.loot(5.2, 4.2, GROUND, ...SUPPLIES);
  p.loot(-4.8, 4.4, GROUND, ...ANY);
}

/** Walls that somebody left standing, 12 by 9, open to the sky. */
export function ruin(map: OutlawMap, lot: Lot): void {
  const p = plan(map, lot, 12, 9);
  const gap = (at: number): Opening => ({ kind: 'hole', at, sill: 0.8, height: 1.2, width: 1.5 });
  const way = (at: number): Opening => ({ kind: 'hole', at, width: 1.8 });
  p.storey([0, 2.7], {
    front: [gap(-3.8), way(0.4)],
    back: [way(-2.6), gap(3)],
    left: [way(5.6)],
    right: [gap(3)],
  });
  p.floor(GROUND);
  p.wall('u', 4.6, [-2.2, 3.4], [0, 1.4]);
  p.wall('v', 3.4, [4.6, 7], [0, 2.3]);
  p.prop('crate', -4.8, 1.2, GROUND);
  p.prop('barrel', 4.9, 7.9, GROUND);
  p.prop('sacks', 1.6, 5.2, GROUND);
  p.prop('crate', 5.2, 1, GROUND, 0, 0.9);
  p.loot(0.6, 6.4, GROUND, ...ANY);
  p.loot(-4.6, 3.6, GROUND, ...SUPPLIES);
}

/** A roof on posts with one wall, 10 by 7: cover from above and from behind. */
export function forge(map: OutlawMap, lot: Lot): void {
  const p = plan(map, lot, 10, 7);
  p.floor(GROUND);
  p.wall('u', 6.9, [-5, 5], LOW, [{ kind: 'door', at: 2.8 }], 1);
  for (const u of [-4.8, 0, 4.8])
    for (const v of [0.2, 3.6]) p.block('post', [u - 0.1, u + 0.1], [v - 0.1, v + 0.1], [GROUND, STOREY]);
  p.prop('anvil', -1.6, 3, GROUND);
  p.against('workbench', 'back', -1.4, GROUND);
  p.prop('barrel', -4.2, 5.8, GROUND);
  p.prop('crate', 3.8, 1.4, GROUND);
  p.prop('crate', 3.8, 1.4, GROUND + 1, 0, 0.8);
  p.prop('trough', -2.8, 1, GROUND);
  p.gable(STOREY + WALL, 1.5, 'u', '#4f4035');
  if (lot.sign) p.sign(lot.sign, STOREY - 0.2);
  p.room(0, STOREY);
  p.loot(1, 5, GROUND, ...ANY);
}

/** A platform with a ladder: it sees the whole lane, and the whole lane sees it. */
export function lookout(map: OutlawMap, lot: Lot): void {
  const p = plan(map, lot, 4.4, 4.4);
  for (const u of [-2, 2])
    for (const v of [0.2, 4.2]) p.block('post', [u - 0.14, u + 0.14], [v - 0.14, v + 0.14], [0, UP - WALL]);
  p.floor(UP, undefined, { u: [-2.2, 2.2], v: [0, 4.4] });
  p.rail('u', 0.05, [-2.2, 2.2], UP);
  for (const s of [-1, 1]) {
    p.rail('v', s * 2.15, [0.1, 4.4], UP);
    p.rail('u', 4.35, s < 0 ? [-2.1, -0.7] : [0.7, 2.1], UP);
  }
  p.ladder(0, UP);
  p.prop('crate', 1.4, 1, UP, 0, 0.8);
  p.loot(-1, 1.4, UP, ...SUPPLIES);
}

export interface Theme {
  /** Walls and trims, one after the other. */
  styles: readonly Style[];
  /** Names over the doors: two lodges, two barns, two forges and two cottages. */
  signs: readonly [string, string, string, string, string, string, string, string];
  /** What lies around, besides crates. */
  clutter: readonly PropKind[];
}

/** Half of the width of a town with its outskirts. */
export const WIDE = 44.5;

/** Both rows, for a town that ends at `min` and `max` along Z. */
export function putOutskirts(map: OutlawMap, { styles, signs, clutter }: Theme): void {
  let n = 0;
  const lot = (facing: Lot['facing'], z: number, sign = ''): Lot => ({
    region: `outskirts-${n}`,
    facing,
    x: facing === 'east' ? -28 : 28,
    z,
    style: styles[n++ % styles.length]!,
    sign,
  });
  const [lodge1, lodge2, barn1, barn2, forge1, forge2, home1, home2] = signs;
  lodge(map, lot('east', -30, lodge1));
  forge(map, lot('east', -15.4, forge1));
  ruin(map, lot('east', -1));
  barn(map, lot('east', 15.6, barn1));
  cottage(map, lot('east', 31, home1));
  barn(map, lot('west', -31, barn2));
  cottage(map, lot('west', -16, home2));
  lodge(map, lot('west', -1.4, lodge2));
  forge(map, lot('west', 18, forge2));
  ruin(map, lot('west', 32.4));
  lookout(map, { ...lot('east', 40), x: -33 });
  lookout(map, { ...lot('west', -41), x: 31 });

  const put = (kind: PropKind, x: number, z: number, turn = 0, scale = 1) =>
    putProp(map, kind, [x, 0, z], turn, scale);
  // The lanes: somewhere to stop every few steps.
  const thing = (i: number) => clutter[i % clutter.length]!;
  for (const [i, [x, z]] of (
    [
      [-24.6, -22],
      [-25, -7.4],
      [-24.4, 7],
      [-25.2, 24.4],
      [-24.6, 36.4],
      [24.6, -23.4],
      [25, -10.6],
      [24.4, 9.6],
      [25.2, 25],
      [24.6, 38.6],
    ] as const
  ).entries())
    if (i % 2) put('crate', x, z);
    else put(thing(i / 2), x, z, 90);
  // The alleys behind
  for (const [i, [x, z]] of (
    [
      [-37.6, -20.6],
      [-39.6, -8.4],
      [-38.2, 5.8],
      [-37.4, 25.4],
      [37.6, -22.6],
      [38.8, -10],
      [37.8, 9.6],
      [38.4, 24.6],
    ] as const
  ).entries())
    put(i % 3 ? thing(i) : 'barrel', x, z);
  putTower(map, -36.6, -40.4);
  putTower(map, 37.4, 40.6);
  putFence(map, [-41, 24], [-36, 24]);
  putFence(map, [36, 12.4], [41, 12.4]);

  const loot = (region: string, x: number, z: number, ...kinds: LootKind[]) =>
    map.loot.push({ at: [x, 0, z], region, kinds });
  loot('lane-west', -24.2, 1.8, ...SUPPLIES);
  loot('lane-east', 24.2, 14.2, ...SUPPLIES);
  loot('alley-west', -39.4, 23, ...ANY);
  loot('alley-east', 39, 11, ...ANY);

  for (const [x, z] of [
    [-42.8, -38],
    [-42.8, -18],
    [-42.8, 1],
    [-42.8, 27],
    [-40.6, 41.6],
    [42.8, 36],
    [42.8, 17],
    [42.8, 1],
    [42.8, -17],
    [41, -41.4],
  ] as const)
    map.spawns.push({ at: [x, 0, z], yaw: Math.atan2(x, z) });
}
