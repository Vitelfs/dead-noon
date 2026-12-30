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
  STOREY,
  type Style,
  WALL,
} from './plan.ts';
import { putOutskirts, type Theme, WIDE } from './outskirts.ts';
import type { PropKind } from './objects.ts';

/**
 * The cemetery above the town, at night. An open field of graves lies in the middle, with the
 * chapel at one end; whoever crosses it is seen from the gallery, the manor and the crypt.
 */
const LOW = [0, STOREY] as const;
const HIGH = [STOREY, STOREY * 2] as const;
const UP = STOREY + WALL;
const TOP = STOREY * 2 + WALL;
const ANY: LootKind[] = ['weapon', 'ammo', 'bandage'];
const SUPPLIES: LootKind[] = ['ammo', 'bandage'];
const wood = (wall: string, trim: string, inner = '#8f7c62'): Style => ({ wall, trim, inner });

function chapel(map: OutlawMap): void {
  const p = new Plan(map, 'chapel', 'south', 0, -16, 11, 15, wood('#b9b4a6', '#8b8778', '#a3987f'));
  const tall = { kind: 'window', width: 0.9, sill: 1.5, height: 2 } as const;
  p.storey([0, 5.4], {
    front: [
      { kind: 'window', at: -3.6, sill: 4, height: 1.1 },
      { kind: 'door', at: 0, width: 1.9, height: 2.7 },
      { kind: 'window', at: 3.6, sill: 4, height: 1.1 },
    ],
    left: [
      { ...tall, at: 6 },
      { kind: 'door', at: 11.6, leaf: 'wood' },
    ],
    right: [
      { ...tall, at: 6 },
      { ...tall, at: 9 },
      { kind: 'door', at: 12, leaf: 'wood' },
    ],
  });
  p.floor(GROUND);
  for (const v of [5.4, 7.2, 9]) {
    p.prop('pew', 2.4, v, GROUND);
    p.prop('pew', -1.9, v, GROUND);
  }
  p.block('floor', [-3, 3], [12.4, 14.8], [GROUND, GROUND + 0.3], { colors: ['#6f5438', '#6f5438'] });
  p.prop('coffin', 0, 13.6, GROUND + 0.3, 90);
  for (const s of [-1, 1]) p.prop('candles', s * 1.5, 14.3, GROUND + 0.3);
  p.prop('lectern', 2.2, 13, GROUND + 0.3, 180);
  p.against('piano', 'left', 8.8, GROUND);
  p.against('painting', 'back', 0, 3);
  // Gallery over the entrance, with a window on the graves.
  p.stairs('v', 7.6, 4, [-5.3, -4.2], GROUND, UP);
  p.floor(UP, undefined, { u: [-5.3, 5.3], v: [WALL, 4] });
  p.rail('u', 3.95, [-4.2, 5.3], UP);
  p.gable(5.6, 3.4, 'v', '#4d4a4d');
  p.room(0, 5.6);
  p.loot(-2.2, 13.4, GROUND + 0.3, ...ANY);
  p.loot(3.8, 2, UP, ...ANY);
  p.loot(4.4, 11, GROUND, ...SUPPLIES);
}

function manor(map: OutlawMap): void {
  const p = new Plan(map, 'manor', 'east', -9.5, 6, 14, 10.5, wood('#55606b', '#a59d8a', '#86796a'));
  const stairs = { u: [5.6, 6.8], v: [5.6, 8.9] } as const;
  p.storey(LOW, {
    front: [
      { kind: 'window', at: -4.6, width: 1.5 },
      { kind: 'door', at: 0, leaf: 'wood', width: 1.4 },
      { kind: 'window', at: 4.6, width: 1.5 },
    ],
    back: [
      { kind: 'door', at: -4, leaf: 'wood' },
      { kind: 'window', at: 1 },
    ],
    left: [{ kind: 'window', at: 7 }],
    right: [{ kind: 'hole', at: 3 }],
  });
  p.floor(GROUND);
  p.wall('v', -2.4, [WALL, 10.3], LOW, [
    { kind: 'door', at: 2.4 },
    { kind: 'door', at: 8, leaf: 'wood' },
  ]);
  p.wall('u', 5.2, [-6.8, -2.5], LOW, [{ kind: 'door', at: -5.6 }]);
  p.prop('piano', 3, 9.7, GROUND, 180);
  p.prop('sofa', 3.4, 5, GROUND, 180);
  p.prop('armchair', 5, 3.4, GROUND, -90);
  p.prop('table', 3.2, 3.2, GROUND);
  p.prop('rug', 3.2, 3.4, GROUND);
  p.prop('clock', -2.1, 5.2, GROUND, 90);
  p.against('bookcase', 'right', 1.05, GROUND);
  p.against('trophy', 'back', 4.6, 2.3);
  p.prop('painting', -2.24, 3.9, 1.9, 90);
  p.prop('plant', -1.9, 0.6, GROUND);
  p.prop('stove', -6.2, 1, GROUND);
  p.against('cupboard', 'left', 3.2, GROUND);
  p.prop('table', -3.5, 4.3, GROUND);
  p.prop('stool', -4.4, 4.3, GROUND);
  p.against('desk', 'left', 8.8, GROUND);
  p.prop('bookcase', -3.5, 5.52, GROUND);
  p.prop('rug', -4.6, 7.8, GROUND);
  p.stairs('v', stairs.v[1], stairs.v[0], stairs.u, GROUND, UP);

  p.floor(UP, stairs);
  p.storey(HIGH, {
    front: [
      { kind: 'window', at: -5 },
      { kind: 'door', at: -1, leaf: 'wood' },
      { kind: 'window', at: 2 },
      { kind: 'window', at: 5 },
    ],
    back: [
      { kind: 'window', at: -4 },
      { kind: 'window', at: 2 },
    ],
    left: [{ kind: 'window', at: 3 }],
  });
  p.wall('u', 5, [-6.8, 6.8], HIGH, [
    { kind: 'door', at: -4 },
    { kind: 'door', at: 2.2, leaf: 'wood' },
    { kind: 'door', at: 6.1, width: 1.2 },
  ]);
  p.wall('v', 1, [5.1, 10.3], HIGH, [{ kind: 'door', at: 7 }]);
  p.rail('v', 5.55, stairs.v, UP);
  p.rail('u', stairs.v[1] + 0.05, stairs.u, UP);
  p.prop('bed', -5.8, 1.8, UP);
  p.prop('bed', -5.8, 8.8, UP);
  p.against('shelf', 'front', 3.5, UP);
  p.against('wardrobe', 'left', 4.25, UP);
  p.prop('nightstand', -4.85, 0.95, UP);
  p.prop('rug', -3.4, 2.6, UP);
  p.prop('sofa', -0.8, 4.45, UP, 180);
  p.against('bookcase', 'right', 2.4, UP);
  p.prop('armchair', 4.6, 4.2, UP, 180);
  p.prop('rug', 2.4, 2.6, UP);
  p.against('dresser', 'back', -1.8, UP);
  p.prop('bathtub', 0.2, 9.2, UP);
  p.prop('desk', 3.4, 9.4, UP, 180);
  p.prop('chair', 3.4, 8.5, UP);
  p.prop('bookcase', 3.9, 5.32, UP);
  p.prop('painting', -1.4, 5.14, UP + 1.7);
  p.prop('candles', -0.2, 5.6, UP);
  p.gable(TOP, 2.2, 'u', '#3f4046');
  p.porch(2, { open: 'left' });
  p.room(0, TOP);
  p.loot(-4.4, 2.6, GROUND, ...ANY);
  p.loot(3.6, 7, GROUND, ...SUPPLIES);
  p.loot(-3, 8.4, UP, ...ANY);
  p.loot(3.4, 2.4, UP, ...SUPPLIES);
  // Outside stairs to the balcony.
  p.stairs('u', -10.6, -7, [-1.6, -0.4], 0, UP);
}

function crypt(map: OutlawMap): void {
  const style = { wall: '#7d8388', trim: '#a7a99f', inner: '#74787a', brick: true };
  const p = new Plan(map, 'crypt', 'west', 9, -6, 11, 9, style);
  p.storey(LOW, {
    front: [{ kind: 'door', at: 0, width: 1.7, leaf: 'bars' }],
    back: [{ kind: 'hole', at: -3 }],
    left: [{ kind: 'door', at: 5.6 }],
  });
  p.floor(GROUND);
  p.wall('u', 4.4, [-5.3, 5.3], LOW, [
    { kind: 'door', at: -3.4 },
    { kind: 'door', at: 3.2, leaf: 'vault' },
  ]);
  p.prop('tomb', -3.6, 1.6, GROUND);
  p.prop('tomb', 3.6, 1.6, GROUND);
  for (const u of [-4.9, -1.2, 1.2, 4.9]) p.prop('candles', u, 3.9, GROUND);
  p.prop('candles', -0.8, 8.4, GROUND);
  p.prop('gold', 1.4, 8.3, GROUND);
  p.prop('skull', -4.6, 8.2, GROUND, 140);
  p.prop('tomb', 0.2, 6.8, GROUND);
  p.prop('coffin', 4.6, 7.4, GROUND);
  p.flatRoof(UP, 1.1, 0.85, { side: 'back', u: [1, 2.4] });
  p.ladder(1.7, UP);
  p.prop('tomb', -1.4, 5, UP);
  p.sign('REQUIESCAT', UP + 0.5);
  p.room(0, STOREY);
  p.loot(0, 3, GROUND, ...ANY);
  p.loot(2.6, 6.4, GROUND, ...ANY);
  p.loot(3, 3.4, UP, ...SUPPLIES);
}

function cabin(map: OutlawMap): void {
  const p = new Plan(map, 'cabin', 'west', 9.5, 14, 9, 8, wood('#6d5a45', '#9d8a6a'));
  p.storey(LOW, {
    front: [
      { kind: 'door', at: -2.4, leaf: 'wood' },
      { kind: 'window', at: 1.8 },
    ],
    back: [{ kind: 'door', at: 2.6, leaf: 'wood' }],
    left: [{ kind: 'window', at: 5.4 }],
    right: [{ kind: 'window', at: 3 }],
  });
  p.floor(GROUND);
  p.prop('bed', -3.4, 6.6, GROUND, 180);
  p.against('chest', 'back', -1.9, GROUND);
  p.against('dresser', 'left', 3.4, GROUND);
  p.against('cupboard', 'right', 5.2, GROUND);
  p.prop('armchair', 1.2, 6.8, GROUND, 180);
  p.prop('rug', -0.4, 4.4, GROUND);
  p.against('trophy', 'back', -0.4, 2.2);
  p.against('painting', 'left', 2, 1.9);
  p.against('gunrack', 'front', 0, GROUND);
  p.prop('table', 2.6, 2, GROUND);
  p.prop('chair', 1.6, 2.2, GROUND, 90);
  p.prop('stove', 3.7, 7.2, GROUND);
  p.gable(UP, 1.9, 'u', '#4a4038');
  p.porch(1.8);
  p.room(0, STOREY);
  p.loot(-1.6, 6.2, GROUND, ...ANY);
  p.loot(3, 4.4, GROUND, ...SUPPLIES);
}

function workshop(map: OutlawMap): void {
  const p = new Plan(map, 'workshop', 'north', -3, 25, 12, 8, wood('#5b5049', '#a38f6e'));
  p.storey(LOW, {
    front: [
      { kind: 'window', at: -4 },
      { kind: 'barn', at: 0.4 },
    ],
    back: [{ kind: 'door', at: 3.6, leaf: 'wood' }],
    left: [{ kind: 'window', at: 4.4 }],
    right: [{ kind: 'door', at: 5.4 }],
  });
  p.floor(GROUND);
  p.prop('coffin', -4.4, 3, GROUND);
  p.prop('coffin', -4.4, 5.8, GROUND);
  p.prop('coffin', 3.8, 2.4, GROUND, 90);
  p.prop('desk', 0, 6.8, GROUND);
  p.prop('crate', 5, 4.2, GROUND, 0, 0.8);
  p.against('workbench', 'back', -2.6, GROUND);
  p.prop('anvil', 2.2, 5.6, GROUND);
  p.against('wheel', 'right', 2.6, GROUND);
  p.against('sacks', 'front', -2.2, GROUND);
  p.against('poster', 'back', 1.6, 1.7);
  p.flatRoof(UP, 1.2, 0.85, { side: 'back', u: [-1.4, 0.2] });
  p.ladder(-0.6, UP);
  p.prop('crate', 2.4, 4, UP);
  p.sign('COFFINS', UP + 0.5);
  p.room(0, STOREY);
  p.loot(-1.8, 4.6, GROUND, ...ANY);
  p.loot(-3.2, 4, UP, ...ANY);
}

function field(map: OutlawMap): void {
  const put = (kind: PropKind, x: number, z: number, turn = 0, scale = 1) =>
    putProp(map, kind, [x, 0, z], turn, scale);
  // Rows on both sides of the path, with gaps to run through.
  for (const [row, z] of [-11, -7, -3, 1, 5, 9, 13, 17].entries()) {
    for (const [i, x] of [-6.2, -3.6, 3.4, 6].entries()) {
      if ((row * 3 + i * 5) % 7 === 0) continue;
      put((row + i) % 5 === 2 ? 'tomb' : 'grave', x + ((row * 7 + i * 3) % 5) * 0.14 - 0.3, z);
    }
  }
  put('deadtree', -5, -13.4);
  put('deadtree', 7.2, 11.2);
  put('deadtree', 0.4, 7.4);
  put('deadtree', -18, -12);
  put('deadtree', 19.4, 26);
  put('deadtree', -14, 27);
  put('wagon', 1.2, -4.4, 90);
  put('wagon', 7.4, 22, 0);
  put('coffin', 1.4, 14.6, 90);
  put('coffin', -1, 1.4, 0);
  put('crate', -7.4, -6.8);
  put('barrel', -8.2, 14.6);
  put('barrel', 8.3, 1.4);
  put('crate', 8, 19.2, 0, 0.8);
  put('well', -12.4, -6.4);
  put('rock', -19.6, -22, 0, 1.2);
  put('rock', 14, -20.4);
  put('rock', 19.6, 6.6);
  put('rock', -19.8, 20);
  put('boulder', 17.4, -28);
  put('boulder', -13.4, -27.6);
  put('outhouse', 20, 17.4);
  put('hay', -10.6, 18.6, 90);
  for (const [x, z] of [
    [-16, -17],
    [-13, -17],
    [-16, -13.4],
    [12, 27],
    [15, 27],
    [12, 30.4],
    [15, 30.4],
  ] as const)
    put('grave', x, z);
  put('skull', -9.4, -20, 60);
  put('skull', 11, 20.4, 160);
  put('campfire', 11.4, 24);
  put('candles', 1.4, -10.6);
  put('candles', -1.6, 6.2);
  putFence(map, [-8.4, -12], [-8.4, -5], 'bars');
  putFence(map, [8.2, 3], [8.2, 8], 'bars');
  putFence(map, [-7.4, 20.6], [-2, 20.6], 'bars');
  putFence(map, [2, 20.6], [6, 20.6], 'bars');

  const loot = (region: string, x: number, z: number, ...kinds: LootKind[]) =>
    map.loot.push({ at: [x, 0, z], region, kinds });
  loot('graves-north', 0, -9.4, ...SUPPLIES);
  loot('graves-south', -2, 11, ...ANY);
  loot('graves-old', -14.4, -15, ...ANY);
  loot('graves-new', 13.6, 28.8, ...SUPPLIES);
  loot('back-east', 19.6, -10, ...SUPPLIES);
  loot('back-west', -21, 8, ...SUPPLIES);
  loot('well', -12.4, -8.6, ...SUPPLIES);

  for (const [x, z] of [
    [-20.6, -30],
    [-20.8, -15],
    [-21, 0.4],
    [-20.8, 14],
    [-20.6, 28],
    [-10, 34],
    [4, 35],
    [20.4, 34],
    [21, 22],
    [21, 11],
    [21, -2.4],
    [20.8, -18],
    [10.4, -32],
    [-7.6, -34],
  ] as const)
    map.spawns.push({ at: [x, 0, z], yaw: Math.atan2(x, z) });
}

const OUTSKIRTS: Theme = {
  styles: [
    wood('#55606b', '#a59d8a'),
    wood('#5b5049', '#a38f6e'),
    { ...wood('#7d8388', '#a7a99f'), brick: true },
    wood('#4e4a44', '#8f8268'),
    wood('#6d5a45', '#9d8a6a'),
  ],
  signs: [
    "MOURNER'S REST",
    'THE LAST DROP',
    'HEARSES',
    'STONE YARD',
    'IRON GATES',
    'LANTERNS',
    'SEXTON',
    'GRAVEDIGGER',
  ],
  clutter: ['wagon', 'tomb', 'coffin', 'deadtree', 'grave'],
};

export function buildBoothill(size: MapSize): OutlawMap {
  const map = emptyMap('boothill', 'Boot Hill', { min: [-23, 0, -37], max: [23, 14, 37] }, { x: 0, z: -13 });
  chapel(map);
  manor(map);
  crypt(map);
  cabin(map);
  workshop(map);
  field(map);
  if (size === 'small')
    narrow(
      map,
      [-22.6, 0, -15],
      [22, 14, 20],
      [
        [-20, -13],
        [20, -13.4],
        [0, 18.8],
        [20.4, 18.8],
        [-14.6, 18.6],
      ],
    );
  if (size === 'large') {
    map.size = size;
    map.bounds = { min: [-WIDE, 0, -44], max: [WIDE, 14, 44] };
    putOutskirts(map, OUTSKIRTS);
  }
  return closeMap(map);
}
