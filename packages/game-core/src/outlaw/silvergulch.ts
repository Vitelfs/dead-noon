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
import { putOutskirts, type Theme, WIDE } from './outskirts.ts';
import type { PropKind } from './objects.ts';

/**
 * A silver mine at the bottom of a canyon. The mill looks down the yard from one end, and the
 * galleries of the mine are a covered way around it: dark, narrow and with three mouths.
 */
const LOW = [0, STOREY] as const;
const HIGH = [STOREY, STOREY * 2] as const;
const UP = STOREY + WALL;
const TOP = STOREY * 2 + WALL;
const ANY: LootKind[] = ['weapon', 'ammo', 'bandage'];
const SUPPLIES: LootKind[] = ['ammo', 'bandage'];
const wood = (wall: string, trim: string, inner = '#a98a62'): Style => ({ wall, trim, inner });

function mill(map: OutlawMap): void {
  const p = new Plan(map, 'mill', 'south', 1, -17, 17, 13, wood('#84644a', '#c7ae82', '#94744f'));
  p.storey(LOW, {
    front: [
      { kind: 'window', at: -6.4 },
      { kind: 'barn', at: -1.4 },
      { kind: 'door', at: 5.4, leaf: 'wood' },
    ],
    back: [
      { kind: 'door', at: -5, leaf: 'wood' },
      { kind: 'window', at: 3 },
    ],
    left: [{ kind: 'barn', at: 8.6 }],
    right: [{ kind: 'window', at: 9 }],
  });
  p.floor(GROUND);
  p.stairs('v', 9, 5.4, [7.1, 8.3], GROUND, UP);
  // Upper level around an open middle, where the crusher used to stand.
  p.floor(UP, undefined, { u: [-8.3, 8.3], v: [WALL, 5.4] });
  p.floor(UP, undefined, { u: [-8.3, -4.6], v: [5.4, 12.8] });
  p.rail('u', 5.35, [-4.6, 7.1], UP);
  p.rail('v', -4.65, [5.4, 12.8], UP);
  p.storey(HIGH, {
    front: [
      { kind: 'window', at: -5.6 },
      { kind: 'door', at: 0, leaf: 'wood' },
      { kind: 'window', at: 5.6 },
    ],
    back: [{ kind: 'window', at: -6.4 }],
    left: [{ kind: 'window', at: 4 }],
    right: [{ kind: 'window', at: 3 }],
  });
  p.prop('cart', 1.4, 9.6, GROUND);
  p.prop('cart', -2.6, 10.8, GROUND, 90);
  p.prop('barrel', -7.6, 1, GROUND);
  p.prop('crate', -7.4, 2.4, GROUND);
  p.prop('crate', 3.6, 12, GROUND);
  p.prop('crate', 3.6, 12, GROUND + 1, 0, 0.8);
  p.against('workbench', 'right', 2.6, GROUND);
  p.prop('anvil', -6, 5.4, GROUND);
  p.against('sacks', 'left', 4.3, GROUND);
  p.against('wheel', 'back', -0.6, GROUND);
  p.against('poster', 'front', 3.6, 1.7);
  p.prop('bunk', -7.7, 9.8, UP);
  p.against('chest', 'front', -3.6, UP);
  p.against('bookcase', 'front', 3.4, UP);
  p.prop('rug', 5.2, 3.2, UP);
  p.prop('desk', 6.4, 1.6, UP);
  p.prop('chair', 6.4, 2.5, UP, 180);
  p.prop('crate', -6.4, 8, UP);
  p.gable(TOP, 2.8, 'u', '#6a4d36');
  p.porch(2, { open: 'right' });
  p.sign('SILVER MILL', TOP + 0.6);
  p.room(0, TOP);
  p.loot(-0.4, 8, GROUND, ...ANY);
  p.loot(6, 11.4, GROUND, ...SUPPLIES);
  p.loot(-6.4, 11, UP, ...ANY);
  p.loot(4, 2.4, UP, ...SUPPLIES);
  p.stairs('u', 12.1, 8.5, [-1.6, -0.4], 0, UP);
}

function mine(map: OutlawMap): void {
  const p = new Plan(map, 'mine', 'east', -9, 3, 20, 11, {
    wall: '#96684c',
    trim: '#7d5a39',
    inner: '#6b5142',
    brick: true,
  });
  p.storey(LOW, {
    front: [
      { kind: 'barn', at: -5.6, width: 2.6 },
      { kind: 'hole', at: 6.6, width: 1.7, height: 2.2 },
    ],
    back: [{ kind: 'hole', at: 1, width: 1.7, height: 2.2 }],
    left: [{ kind: 'hole', at: 8, width: 1.6, height: 2.2 }],
  });
  p.floor(GROUND);
  // Pillars of rock left standing between the galleries.
  const rock = { colors: ['#6b4f40', '#6b4f40'], surface: 'stone', brick: true } as const;
  p.block('wall', [-3.6, 1.6], [2.6, 6.6], LOW, rock);
  p.block('wall', [-7.6, -5.8], [4.6, 7.4], LOW, rock);
  p.block('wall', [4, 7.4], [3.6, 6], LOW, rock);
  p.block('wall', [3.2, 5], [8.2, 10.8], LOW, rock);
  p.prop('cart', -8.7, 2.4, GROUND);
  p.prop('cart', 2.7, 5, GROUND);
  p.prop('crate', 8.8, 9.6, GROUND);
  p.prop('barrel', 8.9, 8.4, GROUND);
  p.prop('barrel', -2.6, 10.1, GROUND);
  p.against('sacks', 'back', -4.4, GROUND);
  p.against('workbench', 'front', 2.6, GROUND);
  for (const [u, v] of [
    [-1.4, 7],
    [7.8, 5],
    [2.8, 7.8],
  ] as const)
    p.prop('gold', u, v, GROUND);
  // The top of the hill is a way too, from the slope behind.
  p.flatRoof(UP, 0.9, 0.7, { side: 'back', u: [-6, -4.6] });
  p.stairs('u', -1.4, -4.6, [11, 12.2], 0, UP);
  p.floor(UP, undefined, { u: [-6, -4.6], v: [11, 12.2] });
  p.prop('rock', -1, 4.6, UP);
  p.prop('rock', 5.6, 6.4, UP, 0, 0.9);
  p.prop('boulder', 2.8, 8.4, UP, 0, 0.7);
  p.sign('SHAFT No. 2', UP + 0.4);
  p.room(0, STOREY);
  p.loot(-0.6, 8.8, GROUND, ...ANY);
  p.loot(8.6, 2, GROUND, ...ANY);
  p.loot(-8.8, 9, GROUND, ...SUPPLIES);
  p.loot(-5.6, 5, UP, ...ANY);
}

function assay(map: OutlawMap): void {
  const style = { wall: '#a8795a', trim: '#e0cda4', inner: '#b59a78', brick: true };
  const p = new Plan(map, 'assay', 'west', 9, -4.5, 10, 9, style);
  p.storey(LOW, {
    front: [
      { kind: 'window', at: -3.2 },
      { kind: 'door', at: 0, leaf: 'wood' },
      { kind: 'window', at: 3.2 },
    ],
    back: [{ kind: 'door', at: 2.4, leaf: 'wood' }],
    right: [{ kind: 'window', at: 6 }],
  });
  p.floor(GROUND);
  p.block('counter', [-4.8, 1.4], [3.6, 4.1], [GROUND, GROUND + 1.08], { colors: ['#5a3a24', '#7d5631'] });
  p.wall('u', 5.8, [-4.8, -0.6], LOW, [{ kind: 'door', at: -2.4, leaf: 'vault' }]);
  p.wall('v', -0.6, [5.7, 8.8], LOW);
  p.prop('safe', -4.2, 8.2, GROUND, 180);
  p.prop('gold', -1.2, 8.3, GROUND);
  p.prop('gold', -4.3, 6.5, GROUND);
  p.against('shelf', 'right', 2.2, GROUND);
  p.against('sofa', 'left', 1.8, GROUND);
  p.against('clock', 'front', 1.6, GROUND);
  p.prop('rug', 0, 2, GROUND);
  p.against('bookcase', 'right', 7.9, GROUND);
  p.prop('desk', 0.8, 8.1, GROUND, 180);
  p.against('painting', 'back', 0.6, 2);
  p.against('poster', 'front', -1.4, 1.7);
  p.flatRoof(UP, 1.2, 0.85, { side: 'back', u: [-3.4, -2] });
  p.ladder(-2.7, UP);
  p.prop('crate', 1.6, 4, UP);
  p.porch(2);
  p.sign('ASSAY OFFICE', UP + 0.55);
  p.room(0, STOREY);
  p.loot(-2.4, 7.4, GROUND, ...ANY);
  p.loot(2.6, 6.8, GROUND, ...SUPPLIES);
  p.loot(3.4, 6, UP, ...SUPPLIES);
}

function bunkhouse(map: OutlawMap): void {
  const p = new Plan(map, 'bunkhouse', 'west', 9, 13, 14, 10, wood('#7d8a7a', '#ddd0a8', '#b39a72'));
  const stairs = { u: [5.6, 6.8], v: [4.6, 7.9] } as const;
  p.storey(LOW, {
    front: [
      { kind: 'window', at: -4.6 },
      { kind: 'door', at: -1, leaf: 'wood' },
      { kind: 'window', at: 3.4 },
    ],
    back: [
      { kind: 'door', at: 1.6, leaf: 'wood' },
      { kind: 'window', at: -4 },
    ],
    left: [{ kind: 'window', at: 3 }],
    right: [{ kind: 'door', at: 2 }],
  });
  p.floor(GROUND);
  for (const v of [1.6, 5.2, 8.4]) p.prop('bunk', -6.2, v, GROUND);
  p.prop('chest', -5.1, 5.2, GROUND, 90);
  p.prop('rug', -3.4, 4.2, GROUND);
  p.prop('poker', 1.4, 3.4, GROUND);
  p.prop('chair', 2.5, 3.4, GROUND, -90);
  p.prop('chair', 0.4, 3.6, GROUND, 90);
  p.prop('table', 1.2, 7, GROUND);
  p.prop('chair', 2.2, 7, GROUND, -90);
  p.prop('stool', 0.3, 6.8, GROUND);
  p.against('cupboard', 'back', 3.6, GROUND);
  p.against('trophy', 'back', -0.6, 2.2);
  p.against('gunrack', 'front', 1.4, GROUND);
  p.against('sacks', 'back', -2.7, GROUND);
  p.prop('stove', -1.8, 9.1, GROUND);
  p.stairs('v', stairs.v[1], stairs.v[0], stairs.u, GROUND, UP);
  p.floor(UP, stairs);
  p.storey(HIGH, {
    front: [
      { kind: 'window', at: -5 },
      { kind: 'window', at: -1.4 },
      { kind: 'door', at: 2.4, leaf: 'wood' },
    ],
    back: [
      { kind: 'window', at: -4 },
      { kind: 'window', at: 1 },
    ],
    left: [{ kind: 'window', at: 6 }],
  });
  p.wall('u', 4.3, [-6.8, 6.8], HIGH, [
    { kind: 'door', at: -4, leaf: 'wood' },
    { kind: 'door', at: 1.6 },
    { kind: 'door', at: 6.1, width: 1.2 },
  ]);
  p.wall('v', 0.3, [WALL, 4.2], HIGH);
  p.rail('v', 5.55, stairs.v, UP);
  p.rail('u', stairs.v[1] + 0.05, stairs.u, UP);
  p.prop('bed', -6.1, 1.4, UP);
  p.prop('nightstand', -5.2, 0.45, UP);
  p.against('wardrobe', 'left', 3.4, UP);
  p.prop('dresser', -0.1, 2.6, UP, -90);
  p.prop('rug', -3, 2.2, UP);
  p.against('desk', 'right', 1.8, UP);
  p.prop('chair', 5.4, 1.8, UP, 90);
  p.prop('bookcase', 3.6, 3.98, UP, 180);
  p.prop('rug', 3.4, 2.2, UP);
  p.prop('bed', -0.6, 8.6, UP, 180);
  p.prop('nightstand', 0.35, 9.5, UP, 180);
  p.prop('bed', -6.1, 8.4, UP, 180);
  p.against('dresser', 'back', -2.4, UP);
  p.prop('sofa', -1.6, 4.85, UP);
  p.prop('rug', -2.6, 6.6, UP);
  p.prop('bathtub', 3.6, 8.7, UP);
  p.prop('painting', 3.4, 4.44, UP + 1.7);
  p.flatRoof(TOP, 1);
  p.porch(2, { open: 'left' });
  p.sign('BUNKHOUSE', TOP + 0.3);
  p.room(0, TOP);
  p.stairs('u', -10.6, -7, [-1.6, -0.4], 0, UP);
  p.loot(3.6, 8.8, GROUND, ...ANY);
  p.loot(-4.2, 6.6, GROUND, ...SUPPLIES);
  p.loot(-3, 2, UP, ...ANY);
  p.loot(2.6, 7.6, UP, ...SUPPLIES);
}

function powder(map: OutlawMap): void {
  const style = { wall: '#8f8478', trim: '#6c4e31', inner: '#9a8f80', brick: true };
  const p = new Plan(map, 'powder', 'north', -4, 27, 9, 7, style);
  p.storey(LOW, {
    front: [
      { kind: 'door', at: -2, leaf: 'bars' },
      { kind: 'window', at: 2.2 },
    ],
    back: [{ kind: 'hole', at: 2.4 }],
    left: [{ kind: 'door', at: 4.6, leaf: 'wood' }],
  });
  p.floor(GROUND);
  for (const [u, v] of [
    [-3.6, 6.2],
    [-2.8, 6.2],
    [3.7, 1],
    [3.7, 1.8],
  ] as const)
    p.prop('barrel', u, v, GROUND);
  p.prop('crate', 0.2, 4.2, GROUND);
  p.against('workbench', 'right', 4.4, GROUND);
  p.against('sacks', 'back', 0.4, GROUND);
  p.against('chest', 'front', 0.3, GROUND);
  p.against('poster', 'front', -0.4, 1.8);
  p.gable(UP, 1.7, 'u', '#6a4d36');
  p.sign('POWDER', STOREY - 0.35);
  p.room(0, STOREY);
  p.loot(1.6, 5.2, GROUND, ...ANY);
}

function yard(map: OutlawMap): void {
  const put = (kind: PropKind, x: number, z: number, turn = 0, scale = 1) =>
    putProp(map, kind, [x, 0, z], turn, scale);
  map.landmarks.push(
    { kind: 'rails', at: [-3.4, 0, -13], turn: 0, length: 47 },
    { kind: 'rails', at: [-9, 0, -2.6], turn: 90, length: 5.6 },
    { kind: 'headframe', at: [1.8, 0, 3], turn: 0, length: 0 },
  );
  // Legs of the headframe over the main shaft, and its closed mouth.
  for (const x of [-2.6, 2.6])
    for (const z of [-2.6, 2.6])
      map.solids.push({
        min: [1.8 + x - 0.28, 0, 3 + z - 0.28],
        max: [1.8 + x + 0.28, 2.6, 3 + z + 0.28],
        surface: 'wood',
        shots: true,
      });
  put('crate', 1.8, 3, 0, 1.3);
  put('cart', -3.4, -6.4);
  put('cart', -3.4, 9.6);
  put('cart', -3.4, 11.4);
  put('wagon', 3.6, 16.4, 0);
  put('wagon', 5.2, -9.6, 90);
  put('crate', 6, 3.4);
  put('crate', 6, 4.5, 0, 0.8);
  put('barrel', 6.2, 6);
  put('barrel', -6.6, -7.8);
  put('crate', -7, 14.6);
  put('barrel', -7.6, 0.6);
  put('trough', 5.8, -2.6, 90);
  put('tent', 1, 22, 90);
  put('tent', 5.6, 28.4, 0);
  put('tent', 12.4, 27.4, 0);
  put('tent', -15.4, 20.6, 90);
  put('hay', -1.6, 19.4);
  put('campfire', 3.8, 24.4);
  put('stool', 4.8, 25);
  put('stool', 2.6, 23.6);
  put('skull', -18, -30, 70);
  put('skull', 16.4, 34.6, 200);
  put('sacks', 8.2, 26.8);
  put('chest', -13.2, 22.6, 90);
  put('wheel', 9.2, 33, 0);
  put('gold', -2.4, 9.6);
  put('barrel', 8.4, 24.4);
  put('crate', 9.2, 31.4);
  put('boulder', -14.6, -13.4);
  put('boulder', -16.8, -24);
  put('boulder', 18.6, 31.6);
  put('rock', -9.6, -20.6);
  put('rock', 17.6, -18.4, 0, 1.2);
  put('rock', -20.4, 26.4);
  put('rock', -11.6, 33.4);
  put('cactus', 13.4, -13.2);
  put('cactus', -12.4, 16.6);
  put('cactus', 16, -29);
  put('outhouse', 21, 3.4);
  put('hay', 21, 20.6, 90);
  putTower(map, 15.8, 23.4);
  putFence(map, [-8.6, 15.6], [-8.6, 21]);
  putFence(map, [20.4, -15], [20.4, -9.8]);
  putFence(map, [-2, 34], [6, 34]);

  const loot = (region: string, x: number, z: number, ...kinds: LootKind[]) =>
    map.loot.push({ at: [x, 0, z], region, kinds });
  loot('yard-north', 0.4, -8.2, ...SUPPLIES);
  loot('yard-south', -5.4, 12.6, ...SUPPLIES);
  loot('camp', 3.4, 25.2, ...ANY);
  loot('camp-east', 14.6, 29.4, ...SUPPLIES);
  loot('rocks-north', -13.4, -20.4, ...ANY);
  loot('back-east', 20.4, -4, ...SUPPLIES);
  loot('gulch', -13.6, 26.6, ...ANY);

  for (const [x, z] of [
    [-21, -34],
    [-21.4, -17.4],
    [-22, 5],
    [-21.4, 17],
    [-20.6, 34],
    [-6, 38],
    [9, 38],
    [21, 37],
    [21.4, 26.6],
    [21.6, 12],
    [21.4, -7.4],
    [21, -24],
    [12, -35.6],
    [-4, -35.6],
  ] as const)
    map.spawns.push({ at: [x, 0, z], yaw: Math.atan2(x, z) });
}

const OUTSKIRTS: Theme = {
  styles: [
    wood('#7d8a7a', '#ddd0a8'),
    wood('#6a4d36', '#c7ae82'),
    { ...wood('#a8795a', '#e0cda4'), brick: true },
    wood('#84644a', '#c7ae82'),
    wood('#9a7a4a', '#ddd0a8'),
  ],
  signs: [
    'MINERS HOTEL',
    'NUGGET SALOON',
    'ORE STORE',
    'MULE BARN',
    'DRILL SHARPENING',
    'CART REPAIR',
    'CLAIMS',
    'FOREMAN',
  ],
  clutter: ['cart', 'boulder', 'trough', 'hay', 'rock'],
};

export function buildSilvergulch(size: MapSize): OutlawMap {
  const map = emptyMap(
    'silvergulch',
    'Silver Gulch',
    { min: [-23.5, 0, -38], max: [23.5, 14, 40] },
    { x: 1.4, z: -12.4 },
  );
  mill(map);
  mine(map);
  assay(map);
  bunkhouse(map);
  powder(map);
  yard(map);
  if (size === 'small')
    narrow(
      map,
      [-23.5, 0, -14.6],
      [23.5, 14, 25.6],
      [
        [-21.4, -12.6],
        [17.4, -13],
        [21, 23.8],
        [-12, 23.8],
      ],
    );
  if (size === 'large') {
    map.size = size;
    map.bounds = { min: [-WIDE, 0, -44], max: [WIDE, 14, 44] };
    putOutskirts(map, OUTSKIRTS);
  }
  return closeMap(map);
}
