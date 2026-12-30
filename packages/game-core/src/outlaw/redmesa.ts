import type { LootKind, MapSize } from '@dead-noon/shared-types';
import {
  closeMap,
  emptyMap,
  GROUND,
  narrow,
  type OutlawMap,
  Plan,
  putFence,
  putProp,
  putTower,
  STOREY,
  type Style,
  WALL,
} from './plan.ts';
import { cottage, putOutskirts, type Theme, WIDE } from './outskirts.ts';
import type { PropKind } from './objects.ts';

/**
 * A station in the desert at sunset. A stopped train splits the map in two: one goes through its
 * cars, between them, or over their roofs, which see everything and hide from nothing.
 */
const LOW = [0, STOREY] as const;
const HIGH = [STOREY, STOREY * 2] as const;
const UP = STOREY + WALL;
const TOP = STOREY * 2 + WALL;
const ANY: LootKind[] = ['weapon', 'ammo', 'bandage'];
const SUPPLIES: LootKind[] = ['ammo', 'bandage'];
const wood = (wall: string, trim: string, inner = '#a98a62'): Style => ({ wall, trim, inner });

const DECK = 1;
const CAR_ROOF = 3.7;

/** A car that lies along Z, from x -1.5 to 1.5, with steps up to its doors. */
function car(
  map: OutlawMap,
  region: string,
  z: number,
  length: number,
  wall: string,
  windows: boolean,
): void {
  const p = new Plan(map, region, 'east', 1.5, z, length, 3, wood(wall, '#4a3527', '#8d6c49'));
  const half = length / 2;
  const y = [DECK - WALL, CAR_ROOF - WALL] as const;
  p.block('floor', [-half, half], [0, 3], [DECK - WALL, DECK], { colors: ['#4a3527', '#8a6440'] });
  // Nobody crawls between the wheels.
  p.block('floor', [-half + 0.5, half - 0.5], [0.5, 2.5], [0, DECK - WALL], {
    colors: ['#2c2826', '#2c2826'],
    surface: 'metal',
  });
  const side = windows
    ? ([
        { kind: 'window', at: -half + 1.6, width: 1, height: 1 },
        { kind: 'door', at: 0, height: 2.1, width: 1.4 },
        { kind: 'window', at: half - 1.6, width: 1, height: 1 },
      ] as const)
    : ([{ kind: 'barn', at: 0, width: 2.4, height: 2.1 }] as const);
  p.storey(y, { front: side, back: side });
  p.block('roof', [-half, half], [0, 3], [CAR_ROOF - WALL, CAR_ROOF], { colors: ['#5b4632', '#6b5a48'] });
  for (const [from, to] of [
    [-0.9, 0],
    [3.9, 3],
  ] as const)
    p.stairs('v', from, to, [-0.7, 0.7], 0, DECK);
  p.ladder(half - 0.6, CAR_ROOF);
  if (windows) {
    p.against('sofa', 'left', 1.5, DECK);
    p.against('sofa', 'right', 1.5, DECK);
    p.prop('rug', 0, 1.5, DECK);
    for (const s of [-1, 1]) p.against('painting', 'back', s * 1.6, DECK + 1.6);
  } else {
    p.prop('crate', -half + 0.8, 0.8, DECK, 0, 0.9);
    p.prop('barrel', half - 0.7, 2.3, DECK);
    p.prop('sacks', half - 0.8, 0.65, DECK);
    p.prop('gold', -half + 0.6, 2.4, DECK);
  }
  map.landmarks.push({ kind: 'wheels', at: [0, 0, z - half], turn: 0, length });
  p.room(DECK - WALL, CAR_ROOF);
  p.loot(-half + 1.6, 1.6, DECK, ...ANY);
}

function station(map: OutlawMap): void {
  const p = new Plan(map, 'station', 'east', -8, -4, 18, 10, wood('#b5653f', '#efe0b8', '#c0a274'));
  const stairs = { u: [7.6, 8.8], v: [5.4, 8.7] } as const;
  p.storey(LOW, {
    front: [
      { kind: 'window', at: -6.6, width: 1.5 },
      { kind: 'door', at: -2.6, leaf: 'wood', width: 1.5 },
      { kind: 'door', at: 2.6, leaf: 'wood', width: 1.5 },
      { kind: 'window', at: 6.4, width: 1.5 },
    ],
    back: [
      { kind: 'door', at: 0, leaf: 'wood', width: 1.5 },
      { kind: 'window', at: -5.6 },
    ],
    left: [{ kind: 'window', at: 4 }],
    right: [{ kind: 'window', at: 2.6 }],
  });
  p.floor(GROUND);
  p.wall('v', -4.8, [WALL, 9.8], LOW, [{ kind: 'door', at: 3.6 }]);
  p.block('counter', [-4.7, -1.6], [6.4, 7], [GROUND, GROUND + 1.1], { colors: ['#5a3a24', '#7d5631'] });
  p.prop('pew', 0.4, 3.4, GROUND);
  p.prop('pew', 4.2, 3.4, GROUND);
  p.prop('pew', 0.4, 5.6, GROUND);
  p.prop('pew', 4.2, 5.6, GROUND);
  p.prop('rug', 2.4, 4.5, GROUND);
  p.against('clock', 'front', 0, GROUND);
  p.against('chest', 'right', 4.4, GROUND);
  p.against('sacks', 'back', 3, GROUND);
  p.prop('plant', 8.3, 0.7, GROUND);
  for (const u of [-1, 1]) p.against('poster', 'front', u, 1.8);
  p.against('painting', 'back', -2.6, 2);
  p.against('trophy', 'back', 4.4, 2.4);
  p.prop('stove', 5.2, 9.2, GROUND);
  p.prop('desk', -7, 1, GROUND);
  p.prop('chair', -7, 1.9, GROUND, 180);
  p.against('bookcase', 'left', 6.6, GROUND);
  p.prop('rug', -6.8, 5, GROUND);
  p.against('sofa', 'back', -6.2, GROUND);
  p.against('safe', 'left', 9, GROUND);
  p.stairs('v', stairs.v[1], stairs.v[0], stairs.u, GROUND, UP);

  p.floor(UP, stairs);
  p.storey(HIGH, {
    front: [
      { kind: 'window', at: -7 },
      { kind: 'door', at: -3, leaf: 'wood' },
      { kind: 'window', at: 1 },
      { kind: 'window', at: 5.6 },
    ],
    back: [
      { kind: 'window', at: -5 },
      { kind: 'window', at: 2 },
    ],
    left: [{ kind: 'window', at: 3 }],
  });
  p.wall('u', 4.8, [-8.8, 8.8], HIGH, [
    { kind: 'door', at: -6, leaf: 'wood' },
    { kind: 'door', at: 3 },
    { kind: 'door', at: 8.1, width: 1.2 },
  ]);
  p.wall('v', -1, [WALL, 4.7], HIGH, [{ kind: 'door', at: 3 }]);
  p.rail('v', 7.55, stairs.v, UP);
  p.rail('u', stairs.v[1] + 0.05, stairs.u, UP);
  p.prop('bed', -7.8, 1.8, UP);
  p.prop('nightstand', -6.9, 0.45, UP);
  p.prop('wardrobe', -1.45, 1.2, UP, -90);
  p.prop('dresser', -3.4, 4.42, UP, 180);
  p.prop('rug', -5, 2.6, UP);
  p.prop('desk', 3.4, 0.9, UP);
  p.prop('chair', 3.4, 1.8, UP, 180);
  p.against('bookcase', 'right', 1.6, UP);
  p.prop('sofa', 5.5, 4.3, UP, 180);
  p.prop('rug', 3.6, 2.8, UP);
  p.prop('poker', 0, 7.4, UP);
  p.prop('chair', 1.1, 7.4, UP, -90);
  p.prop('chair', -1.1, 7.6, UP, 90);
  p.prop('rug', 0, 7.2, UP);
  p.against('sofa', 'back', -1.6, UP);
  p.against('bookcase', 'back', 4.4, UP);
  p.prop('bunk', -8.2, 8.6, UP);
  p.prop('painting', -1.6, 4.94, UP + 1.7);
  p.gable(TOP, 2.4, 'u', '#74452f');
  p.porch(3, { open: 'right' });
  p.sign('RED MESA', TOP + 0.55);
  p.room(0, TOP);
  p.stairs('u', 12.6, 9, [-2.4, -1.2], 0, UP);
  p.loot(-6.6, 4, GROUND, ...ANY);
  p.loot(2.4, 6.6, GROUND, ...SUPPLIES);
  p.loot(-5, 7.4, UP, ...ANY);
  p.loot(5.4, 3, UP, ...SUPPLIES);
}

function warehouse(map: OutlawMap): void {
  const p = new Plan(map, 'warehouse', 'west', 8, -15, 17, 12.5, wood('#7f5a3c', '#cdb588', '#93724c'));
  p.storey(LOW, {
    front: [
      { kind: 'barn', at: -4 },
      { kind: 'barn', at: 4 },
    ],
    back: [
      { kind: 'door', at: 5.6, leaf: 'wood' },
      { kind: 'window', at: -3 },
    ],
    left: [{ kind: 'door', at: 9, leaf: 'wood' }],
    right: [{ kind: 'window', at: 4 }],
  });
  p.floor(GROUND);
  // Stacks that make lanes, and a gallery over the far half.
  for (const [u, v] of [
    [-0.6, 3],
    [0.5, 3],
    [-6.4, 5.4],
    [-1.6, 6],
  ] as const) {
    p.prop('crate', u, v, GROUND, 0, 1.1);
    p.prop('crate', u, v, GROUND + 1.1, 0, 0.95);
  }
  p.prop('barrel', 7.6, 1, GROUND);
  p.prop('barrel', 7.6, 1.9, GROUND);
  p.prop('hay', 3.4, 6.2, GROUND);
  p.against('workbench', 'right', 10.8, GROUND);
  p.against('sacks', 'back', 1.6, GROUND);
  p.against('sacks', 'back', 2.6, GROUND);
  p.against('chest', 'left', 6.6, GROUND);
  p.prop('desk', -5.4, 10.8, GROUND, 180);
  p.against('wheel', 'front', 0.6, GROUND);
  p.against('poster', 'front', -0.6, 1.8);
  p.against('bookcase', 'back', -1.4, UP);
  p.prop('sacks', 5.6, 11.8, UP);
  p.stairs('v', 3.6, 7.2, [6.9, 8.3], GROUND, UP);
  p.floor(UP, undefined, { u: [-8.3, 8.3], v: [7.2, 12.3] });
  p.rail('u', 7.25, [-8.3, 6.9], UP);
  p.storey(HIGH, {
    front: [
      { kind: 'window', at: -4 },
      { kind: 'window', at: 4 },
    ],
    back: [
      { kind: 'window', at: -5 },
      { kind: 'window', at: 2 },
    ],
  });
  p.prop('crate', -4.6, 9, UP);
  p.prop('crate', 1.4, 11.4, UP);
  p.gable(TOP, 2.8, 'v', '#5f4431');
  p.sign('FREIGHT', STOREY + 0.6);
  p.room(0, TOP);
  p.loot(-3.8, 3.6, GROUND, ...SUPPLIES);
  p.loot(0.6, 9.4, GROUND, ...ANY);
  p.loot(-6.4, 11, UP, ...ANY);
}

function telegraph(map: OutlawMap): void {
  const p = new Plan(map, 'telegraph', 'west', 8, 4, 8, 8, wood('#6f8791', '#e6d8b2'));
  p.storey(LOW, {
    front: [
      { kind: 'door', at: -1.8, leaf: 'wood' },
      { kind: 'window', at: 1.8 },
    ],
    back: [{ kind: 'door', at: 1.6, leaf: 'wood' }],
    right: [{ kind: 'window', at: 4 }],
    left: [{ kind: 'window', at: 3 }],
  });
  p.floor(GROUND);
  p.block('counter', [-3.8, 0.6], [4.1, 4.6], [GROUND, GROUND + 1.08], { colors: ['#5a3a24', '#7d5631'] });
  p.against('desk', 'right', 4.8, GROUND);
  p.prop('stool', 2.6, 4.8, GROUND);
  p.against('shelf', 'back', -2.4, GROUND);
  p.against('clock', 'front', 0, GROUND);
  p.against('sofa', 'left', 2, GROUND);
  p.against('wardrobe', 'right', 7, GROUND);
  p.prop('rug', -0.6, 2.4, GROUND);
  p.prop('plant', 3.4, 0.6, GROUND);
  p.against('painting', 'right', 1.8, 1.9);
  p.against('poster', 'back', -0.2, 1.7);
  p.flatRoof(UP, 1.2, 0.85, { side: 'back', u: [-2.6, -1.2] });
  p.ladder(-1.9, UP);
  p.prop('crate', 1.4, 3.4, UP);
  p.porch(2);
  p.sign('TELEGRAPH', UP + 0.5);
  p.room(0, STOREY);
  p.loot(-1.6, 6, GROUND, ...ANY);
  p.loot(-1.8, 2.4, UP, ...SUPPLIES);
}

function inn(map: OutlawMap): void {
  const p = new Plan(map, 'inn', 'west', 8, 20, 14, 11, wood('#8d7440', '#efe0b8', '#b39a6c'));
  const stairs = { u: [5.6, 6.8], v: [6.4, 9.7] } as const;
  p.storey(LOW, {
    front: [
      { kind: 'window', at: -4.6, width: 1.5 },
      { kind: 'batwing', at: 0 },
      { kind: 'window', at: 4.4, width: 1.5 },
    ],
    back: [
      { kind: 'door', at: 2, leaf: 'wood' },
      { kind: 'window', at: -3.4 },
    ],
    left: [{ kind: 'door', at: 8, leaf: 'wood' }],
    right: [{ kind: 'window', at: 3 }],
  });
  p.floor(GROUND);
  p.block('counter', [-4.4, -3.7], [3.2, 8.4], [GROUND, GROUND + 1.08], { colors: ['#6d4024', '#8d5a34'] });
  p.against('shelf', 'left', 5.4, GROUND);
  for (const v of [3.8, 5, 6.2, 7.4]) p.prop('stool', -3.2, v, GROUND);
  p.prop('poker', 1.6, 3.4, GROUND);
  p.prop('chair', 2.7, 3.4, GROUND, -90);
  p.prop('chair', 0.5, 3.6, GROUND, 90);
  p.prop('poker', 0.4, 7.4, GROUND);
  p.prop('chair', -0.7, 7.4, GROUND, 90);
  p.prop('chair', 1.5, 7.2, GROUND, -90);
  p.prop('rug', 1, 5.4, GROUND);
  p.against('piano', 'right', 4.5, GROUND);
  p.against('clock', 'back', 0.4, GROUND);
  p.against('trophy', 'back', -1.6, 2.3);
  p.prop('plant', 6.3, 0.7, GROUND);
  p.against('poster', 'front', 2, 1.8);
  p.stairs('v', stairs.v[1], stairs.v[0], stairs.u, GROUND, UP);
  p.floor(UP, stairs);
  p.storey(HIGH, {
    front: [
      { kind: 'window', at: -4.4 },
      { kind: 'door', at: 0.6, leaf: 'wood' },
      { kind: 'window', at: 4.4 },
    ],
    back: [
      { kind: 'window', at: -3 },
      { kind: 'window', at: 2.4 },
    ],
  });
  p.wall('u', 5.4, [-6.8, 6.8], HIGH, [
    { kind: 'door', at: -4, leaf: 'wood' },
    { kind: 'door', at: 2 },
    { kind: 'door', at: 6.1, width: 1.2 },
  ]);
  p.wall('v', -1.6, [WALL, 5.3], HIGH);
  p.rail('v', 5.55, stairs.v, UP);
  p.rail('u', stairs.v[1] + 0.05, stairs.u, UP);
  p.prop('bed', -6, 1.6, UP);
  p.prop('nightstand', -5.05, 0.45, UP);
  p.against('wardrobe', 'left', 4, UP);
  p.prop('dresser', -2, 3.6, UP, -90);
  p.prop('rug', -4, 2.6, UP);
  p.prop('bed', 5.9, 1.6, UP);
  p.prop('nightstand', 4.95, 0.45, UP);
  p.against('wardrobe', 'right', 3.25, UP);
  p.prop('armchair', -0.9, 4.6, UP, 90);
  p.prop('rug', 2.4, 2.8, UP);
  p.prop('bed', -6, 9.6, UP, 180);
  p.against('bookcase', 'left', 6.8, UP);
  p.prop('bathtub', -4.2, 9.8, UP);
  p.against('sofa', 'back', -0.4, UP);
  p.prop('table', 1.4, 8.4, UP);
  p.prop('chair', 2.4, 8.4, UP, -90);
  p.prop('rug', 0.4, 8, UP);
  p.prop('painting', 0, 5.54, UP + 1.7);
  p.flatRoof(TOP, 1.3);
  p.porch(2, { open: 'left' });
  p.sign('LAST STOP INN', TOP + 0.35);
  p.room(0, TOP);
  p.stairs('u', -10.6, -7, [-1.6, -0.4], 0, UP);
  p.loot(-5.4, 7.4, GROUND, ...ANY);
  p.loot(3.6, 5.6, GROUND, ...SUPPLIES);
  p.loot(-3.4, 2.6, UP, ...ANY);
}

function shed(map: OutlawMap): void {
  const p = new Plan(map, 'shed', 'east', -9, 20, 12, 9, wood('#6a5a4a', '#b59d74', '#8b7355'));
  p.storey(LOW, {
    front: [
      { kind: 'barn', at: -2 },
      { kind: 'window', at: 3.8 },
    ],
    back: [{ kind: 'barn', at: 1.4 }],
    left: [{ kind: 'door', at: 4 }],
  });
  p.floor(GROUND);
  p.prop('hay', 4.8, 7.8, GROUND);
  p.prop('hay', 4.8, 7.8, GROUND + 0.8, 0, 0.9);
  p.prop('cart', 0.8, 3.8, GROUND);
  p.prop('barrel', 5.4, 1, GROUND);
  p.prop('crate', -5, 7.6, GROUND);
  p.against('workbench', 'right', 4.2, GROUND);
  p.prop('anvil', -2.6, 5.8, GROUND);
  p.against('wheel', 'back', -2.2, GROUND);
  p.against('sacks', 'front', 1.2, GROUND);
  p.against('gunrack', 'left', 1.9, GROUND);
  p.gable(UP, 2, 'u', '#54412f');
  p.room(0, STOREY);
  p.loot(3.4, 6, GROUND, ...ANY);
  p.loot(-4.4, 5.4, GROUND, ...SUPPLIES);
}

function outdoors(map: OutlawMap): void {
  const put = (kind: PropKind, x: number, z: number, turn = 0, scale = 1) =>
    putProp(map, kind, [x, 0, z], turn, scale);
  map.landmarks.push(
    { kind: 'rails', at: [0, 0, -42], turn: 0, length: 84 },
    { kind: 'locomotive', at: [0, 0, -23], turn: 0, length: 9 },
    { kind: 'windmill', at: [-16, 0, -27], turn: 0, length: 0 },
  );
  const box = (min: [number, number, number], max: [number, number, number]) =>
    map.solids.push({ min, max, surface: 'metal', shots: true });
  // Chassis, boiler, cab and chimney, in the same places where they are drawn.
  box([-1.25, 0, -27.6], [1.25, 1.25, -18.4]);
  box([-0.95, 1.25, -27.2], [0.95, 3, -21]);
  box([-1.4, 1.25, -21], [1.4, 3.9, -18.6]);
  box([-0.35, 3, -26.6], [0.35, 4.3, -25.9]);
  for (const x of [-0.9, 0.9])
    for (const z of [-0.9, 0.9])
      map.solids.push({
        min: [-16 + x - 0.2, 0, -27 + z - 0.2],
        max: [-16 + x + 0.2, 5, -27 + z + 0.2],
        surface: 'wood',
        shots: true,
      });
  put('crate', -5.6, -15.4);
  put('crate', -5.6, -14.3, 0, 0.8);
  put('barrel', -4.2, -8.4);
  put('barrel', -4, 3.2);
  put('hay', -3.6, 10.4, 90);
  put('crate', -4.6, 14.6);
  put('wagon', -4.6, 25.8, 0);
  put('wagon', 4.4, -9.6, 0);
  put('crate', 4, 1.4);
  put('barrel', 4.4, 9.6);
  put('barrel', 4.6, 10.4);
  put('trough', 4.4, 15.4, 90);
  put('wagon', 4.2, 26.6, 0);
  put('hay', 4.4, -24.6, 90);
  put('horse', 4, 20.2);
  put('hitching', 5.2, 20.2, 90);
  put('crate', 2.6, -30.6);
  put('barrel', -3.2, -32);
  put('rock', -10, -20.4);
  put('rock', -19.4, -14, 0, 1.2);
  put('rock', 14, 34, 0, 1.2);
  put('rock', -14.6, 33.6);
  put('boulder', 12.4, -31.6);
  put('cactus', -13, -36);
  put('cactus', 18.4, 11.4);
  put('cactus', -19.6, 11);
  put('outhouse', -20.4, -6);
  put('outhouse', 21.2, 26);
  put('crate', 21, 1.4);
  put('hay', -20.6, 22.8, 90);
  put('coffin', 5, 33);
  put('barrel', 21.8, -8.6);
  put('campfire', 11.6, 34.6);
  put('skull', -13, -39, 40);
  put('skull', 18.4, 31.6, 210);
  put('chest', -5.4, 17.6, 90);
  put('sacks', -4.2, -5.4, 90);
  put('wheel', 6.2, 28.4, 90);
  putTower(map, -4.6, -21.6);
  putFence(map, [-20, 31], [-9, 31]);
  putFence(map, [15.6, -25], [21, -25]);
  putFence(map, [-6.4, 8.4], [-6.4, 13]);

  const loot = (region: string, x: number, z: number, ...kinds: LootKind[]) =>
    map.loot.push({ at: [x, 0, z], region, kinds });
  loot('track-north', 0.2, -33, ...ANY);
  loot('track-south', 0.4, 31.4, ...SUPPLIES);
  loot('mill', -16, -24.6, ...SUPPLIES);
  loot('back-west', -20.4, 3, ...SUPPLIES);
  loot('back-east', 21.2, 7.4, ...SUPPLIES);
  loot('rocks', 14.6, -28.6, ...ANY);

  for (const [x, z] of [
    [-20.6, -36],
    [-21, -20],
    [-21.4, -1.6],
    [-21.2, 15.4],
    [-20, 27.6],
    [-20.4, 37],
    [-6, 37.4],
    [9, 38],
    [20.8, 35.4],
    [21.4, 16.6],
    [21.4, -3],
    [21.4, -16.6],
    [20.6, -36],
    [6, -37.4],
  ] as const)
    map.spawns.push({ at: [x, 0, z], yaw: Math.atan2(x, z) });
}

const OUTSKIRTS: Theme = {
  styles: [
    wood('#8d7440', '#efe0b8'),
    wood('#6a5a4a', '#b59d74'),
    { ...wood('#b5653f', '#efe0b8'), brick: true },
    wood('#7f5a3c', '#cdb588'),
    wood('#6f8791', '#e6d8b2'),
  ],
  signs: [
    'RAILROAD HOTEL',
    'WHISTLE STOP',
    'CATTLE SHED',
    'GRAIN',
    'ENGINE WORKS',
    'SWITCH HOUSE',
    'TICKETS',
    'STATION MASTER',
  ],
  clutter: ['wagon', 'hay', 'rock', 'trough', 'barrel'],
};

export function buildRedmesa(size: MapSize): OutlawMap {
  const map = emptyMap(
    'redmesa',
    'Red Mesa',
    { min: [-23.5, 0, -40], max: [23.5, 14, 40] },
    { x: -3.4, z: 6 },
  );
  station(map);
  if (size !== 'small') warehouse(map);
  telegraph(map);
  inn(map);
  shed(map);
  car(map, 'car-north', -12.4, 9, '#8c3f2c', false);
  car(map, 'car-middle', -1.6, 9.5, '#3f5a4c', true);
  if (size !== 'small') car(map, 'car-south', 9.6, 9, '#7c5a34', false);
  outdoors(map);
  if (size === 'small') {
    // The warehouse would not fit, so somebody lives there.
    cottage(map, {
      region: 'keeper',
      facing: 'west',
      x: 9,
      z: -10,
      style: wood('#7f5a3c', '#cdb588'),
      sign: 'KEEPER',
    });
    narrow(
      map,
      [-23, 0, -17.6],
      [22.6, 14, 12.6],
      [
        [-20.6, -15.8],
        [-21, 11],
        [20.6, 11],
        [5.6, -16.2],
      ],
    );
  }
  if (size === 'large') {
    map.size = size;
    map.bounds = { min: [-WIDE, 0, -44], max: [WIDE, 14, 44] };
    putOutskirts(map, OUTSKIRTS);
  }
  return closeMap(map);
}
