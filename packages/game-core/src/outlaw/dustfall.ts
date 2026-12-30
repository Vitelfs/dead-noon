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

/**
 * Dustfall as a place to walk through: the main street runs along Z, with back lots behind both
 * rows of buildings. Every building has at least two ways in, and every roof or balcony that can
 * be held can also be reached from somewhere else.
 */
const LOW = [0, STOREY] as const;
const HIGH = [STOREY, STOREY * 2] as const;
const UP = STOREY + WALL;
const TOP = STOREY * 2 + WALL;
const ANY: LootKind[] = ['weapon', 'ammo', 'bandage'];
const SUPPLIES: LootKind[] = ['ammo', 'bandage'];

const wood = (wall: string, trim: string, inner = '#a98a62'): Style => ({ wall, trim, inner });

function saloon(map: OutlawMap): void {
  const p = new Plan(map, 'saloon', 'east', -7, -9.5, 14, 12, wood('#9c4632', '#e2c894', '#b08a5c'));
  const stairs = { u: [-6.8, -5.6], v: [7.5, 10.8] } as const;
  p.storey(LOW, {
    front: [
      { kind: 'window', at: -4.6, width: 1.5 },
      { kind: 'batwing', at: 0 },
      { kind: 'window', at: 4.6, width: 1.5 },
    ],
    back: [
      { kind: 'door', at: 1, leaf: 'wood' },
      { kind: 'window', at: -2.6 },
    ],
    left: [{ kind: 'window', at: 3 }],
    right: [
      { kind: 'window', at: 2.2 },
      { kind: 'door', at: 10.2 },
    ],
  });
  p.floor(GROUND);
  p.block('counter', [3.3, 4], [3.4, 8.8], [GROUND, GROUND + 1.08], { colors: ['#6d4024', '#8d5a34'] });
  p.against('shelf', 'right', 5, GROUND);
  p.against('shelf', 'right', 7.4, GROUND);
  for (const v of [3.9, 5, 6.1, 7.2, 8.3]) p.prop('stool', 2.9, v, GROUND);
  p.against('clock', 'back', -4.3, GROUND);
  p.against('trophy', 'back', 4.2, 2.3);
  p.against('painting', 'left', 5.4, 1.9);
  p.against('poster', 'front', 1.5, 1.7);
  p.prop('rug', -1, 6.4, GROUND);
  p.prop('plant', 6.3, 0.7, GROUND);
  p.prop('piano', -4.4, 0.62, GROUND);
  for (const [u, v] of [
    [-3.2, 4],
    [0.6, 5.2],
    [-2.6, 8.4],
  ] as const) {
    p.prop('poker', u, v, GROUND);
    p.prop('chair', u + 1.05, v, GROUND, -90);
    p.prop('chair', u - 1.05, v + 0.2, GROUND, 90);
  }
  p.prop('barrel', 6.3, 9, GROUND);
  p.block('post', [-0.1, 0.1], [7.1, 7.3], [GROUND, STOREY]);
  p.stairs('v', stairs.v[1], stairs.v[0], stairs.u, GROUND, UP);

  p.floor(UP, stairs);
  p.storey(HIGH, {
    front: [
      { kind: 'door', at: -4, leaf: 'wood' },
      { kind: 'window', at: -1.8 },
      { kind: 'window', at: 1.6 },
      { kind: 'window', at: 4.8 },
    ],
    back: [
      { kind: 'window', at: -1 },
      { kind: 'window', at: 4 },
    ],
    right: [{ kind: 'window', at: 6.2 }],
  });
  p.wall('u', 4.8, [-6.8, 6.8], HIGH, [
    { kind: 'door', at: -3.4, leaf: 'wood' },
    { kind: 'door', at: 3.2 },
  ]);
  p.wall('v', 0, [WALL, 4.7], HIGH);
  p.rail('v', -5.55, stairs.v, UP);
  p.rail('u', stairs.v[1] + 0.05, stairs.u, UP);
  p.prop('bed', -6, 1.6, UP);
  p.prop('bed', 6, 1.6, UP);
  p.prop('desk', 1.2, 4.2, UP, 180);
  p.prop('nightstand', -5.05, 0.45, UP);
  p.against('wardrobe', 'left', 3.9, UP);
  p.prop('dresser', -0.4, 3, UP, -90);
  p.prop('rug', -3.4, 2.3, UP);
  p.prop('nightstand', 5.05, 0.45, UP);
  p.against('wardrobe', 'right', 3.9, UP);
  p.prop('rug', 3.4, 2.3, UP);
  p.prop('table', 3.4, 9.6, UP);
  p.prop('chair', 2.4, 9.6, UP, 90);
  p.against('sofa', 'back', 1.5, UP);
  p.against('bookcase', 'right', 8.4, UP);
  p.prop('armchair', 6.1, 10, UP, -90);
  p.prop('rug', 1.4, 8.6, UP);
  p.prop('painting', 0, 4.94, UP + 1.6);
  p.prop('trophy', -5.6, 4.94, UP + 2);
  p.prop('crate', -4.6, 11.2, UP, 0, 0.85);
  p.flatRoof(TOP, 1.5);
  p.porch(2, { open: 'left' });
  p.sign('SALOON', TOP + 0.35);
  p.room(0, TOP);
  p.loot(3.65, 6, GROUND + 1.08, ...ANY);
  p.loot(5.2, 6.2, GROUND, ...SUPPLIES);
  p.loot(-3.2, 4, GROUND + 0.8, ...SUPPLIES);
  p.loot(4.4, 2.2, UP, ...ANY);
  p.loot(3.4, 9.6, UP + 0.8, ...SUPPLIES);
}

function hotel(map: OutlawMap): void {
  const p = new Plan(map, 'hotel', 'east', -7, -27, 13, 11, wood('#5f8580', '#e0d3ae', '#b9a47c'));
  const stairs = { u: [-6.3, -5.1], v: [6.5, 9.8] } as const;
  p.storey(LOW, {
    front: [
      { kind: 'window', at: -4.2, width: 1.4 },
      { kind: 'door', at: 0, leaf: 'wood' },
      { kind: 'window', at: 4.2, width: 1.4 },
    ],
    back: [
      { kind: 'door', at: -3, leaf: 'wood' },
      { kind: 'window', at: 3 },
    ],
    left: [{ kind: 'window', at: 2.6 }],
    right: [{ kind: 'window', at: 8 }],
  });
  p.floor(GROUND);
  p.wall('u', 5.2, [-6.3, 6.3], LOW, [
    { kind: 'door', at: -3.2, width: 1.6 },
    { kind: 'door', at: 4.4 },
  ]);
  p.block('counter', [1.6, 4], [3.5, 4.1], [GROUND, GROUND + 1.08], { colors: ['#4d3a2b', '#7d5d3e'] });
  p.against('sofa', 'left', 2.6, GROUND);
  p.prop('armchair', -4.2, 0.95, GROUND);
  p.prop('rug', -4, 2.8, GROUND);
  p.against('clock', 'front', 2.2, GROUND);
  p.prop('plant', 5.9, 0.6, GROUND);
  p.prop('painting', 2.4, 5.06, 1.9, 180);
  p.prop('poster', -0.6, 5.06, 1.8, 180);
  p.prop('cupboard', 0.4, 5.6, GROUND);
  p.prop('table', -1.6, 8.2, GROUND);
  p.prop('chair', -0.6, 8.2, GROUND, -90);
  p.prop('chair', -2.6, 8, GROUND, 90);
  p.prop('rug', 0.4, 8.2, GROUND);
  p.against('painting', 'back', 0.4, 1.9);
  p.prop('table', 2.4, 8, GROUND);
  p.prop('chair', 3.4, 8, GROUND, -90);
  p.prop('chair', 1.4, 8.2, GROUND, 90);
  p.prop('stove', 5.8, 10.2, GROUND);
  p.stairs('v', stairs.v[1], stairs.v[0], stairs.u, GROUND, UP);

  p.floor(UP, stairs);
  p.storey(HIGH, {
    front: [
      { kind: 'window', at: -4.6 },
      { kind: 'window', at: -1.8 },
      { kind: 'window', at: 1.4 },
      { kind: 'door', at: 4, leaf: 'wood' },
    ],
    back: [
      { kind: 'window', at: -2 },
      { kind: 'window', at: 3.4 },
    ],
    right: [{ kind: 'window', at: 5.6 }],
  });
  p.wall('u', 4.6, [-6.3, 6.3], HIGH, [
    { kind: 'door', at: -3, leaf: 'wood' },
    { kind: 'door', at: 3 },
  ]);
  p.wall('v', 0, [WALL, 4.5], HIGH, [{ kind: 'door', at: 1.2 }]);
  p.rail('v', -5.05, stairs.v, UP);
  p.rail('u', stairs.v[1] + 0.05, stairs.u, UP);
  p.prop('bed', -5.5, 1.5, UP);
  p.against('wardrobe', 'left', 3.8, UP);
  p.prop('nightstand', -4.6, 0.45, UP);
  p.prop('dresser', -0.4, 3.4, UP, -90);
  p.prop('rug', -2.8, 2.4, UP);
  p.prop('bed', 1.25, 3.2, UP, 90);
  p.against('wardrobe', 'right', 3.2, UP);
  p.prop('rug', 3.8, 2.2, UP);
  p.prop('bed', 5.5, 9.6, UP, 180);
  p.prop('nightstand', 4.55, 10.5, UP, 180);
  p.against('bookcase', 'right', 7.6, UP);
  p.against('dresser', 'back', 0.6, UP);
  p.prop('bathtub', -3.7, 9.6, UP);
  p.prop('sofa', 0.2, 5.2, UP);
  p.prop('armchair', -1.6, 6.8, UP, 90);
  p.prop('rug', 0.4, 6.9, UP);
  p.prop('painting', 5, 4.76, UP + 1.6);
  p.against('painting', 'back', -0.4, UP + 1.8);
  p.flatRoof(TOP, 1);
  p.porch(2, { open: 'right' });
  p.sign('HOTEL', TOP + 0.3);
  p.room(0, TOP);
  p.loot(2.8, 4.6, GROUND, ...ANY);
  p.loot(4.6, 9.6, GROUND, ...SUPPLIES);
  p.loot(-3.8, 3.4, UP, ...ANY);
  p.loot(3.4, 9.2, UP, ...SUPPLIES);

  // Outside stairs in the alley, and the plank bridge to the balcony of the saloon.
  p.stairs('v', 3.6, 0, [6.5, 7.7], 0, UP);
  p.floor(UP, undefined, { u: [6.5, 10.5], v: [-1.9, 0] });
  p.rail('u', -1.85, [6.5, 10.5], UP);
  p.rail('u', -0.05, [7.7, 10.5], UP);
}

function store(map: OutlawMap): void {
  const p = new Plan(map, 'store', 'east', -7, 11, 11, 10, wood('#c39446', '#6e4326', '#b9975e'));
  p.storey(LOW, {
    front: [
      { kind: 'window', at: -3.5, width: 1.5 },
      { kind: 'door', at: 0, leaf: 'wood' },
      { kind: 'window', at: 3.5, width: 1.5 },
    ],
    back: [{ kind: 'door', at: -4, leaf: 'wood' }],
    left: [{ kind: 'window', at: 6 }],
    right: [{ kind: 'window', at: 3 }],
  });
  p.floor(GROUND);
  p.prop('shelf', -2.2, 4, GROUND, 90);
  p.prop('shelf', -2.2, 6.1, GROUND, 90);
  p.prop('shelf', 1.6, 4, GROUND, 90);
  p.block('counter', [1.2, 4.6], [6.6, 7.2], [GROUND, GROUND + 1.05], { colors: ['#6e4326', '#8d6339'] });
  p.against('shelf', 'back', 3, GROUND);
  p.against('wardrobe', 'back', -0.4, GROUND);
  p.against('gunrack', 'right', 5.4, GROUND);
  p.against('sacks', 'left', 3.6, GROUND);
  p.against('chest', 'left', 8, GROUND);
  p.against('poster', 'front', 1.5, 1.7);
  p.against('painting', 'back', -2.2, 1.9);
  p.prop('rug', 0, 2.1, GROUND);
  p.prop('barrel', -4.9, 1, GROUND);
  p.prop('barrel', -4.9, 1.8, GROUND);
  p.prop('crate', 4.8, 0.8, GROUND, 0, 0.8);
  p.flatRoof(UP, 1.3, 0.85, { side: 'back', u: [-0.9, 0.4] });
  p.stairs('u', 4, 0.4, [10, 11.2], 0, UP);
  p.floor(UP, undefined, { u: [-0.9, 0.4], v: [10, 11.2] });
  p.rail('v', -0.85, [10, 11.2], UP);
  p.prop('crate', -3, 4, UP);
  p.prop('crate', 3.4, 6.4, UP, 0, 0.9);
  p.porch(2);
  p.sign('GENERAL STORE', UP + 0.55);
  p.room(0, STOREY);
  p.loot(2.8, 8.4, GROUND, ...ANY);
  p.loot(-3.6, 5, GROUND, ...SUPPLIES);
  p.loot(-1.6, 3, UP, ...ANY);
}

function stable(map: OutlawMap): void {
  const p = new Plan(map, 'stable', 'east', -7, 27, 13, 13, wood('#8b4530', '#d8c39a', '#8f6a45'));
  const stairs = { u: [0.1, 1.3], v: [4, 7.3] } as const;
  p.storey(LOW, {
    front: [{ kind: 'barn', at: -1 }],
    back: [{ kind: 'barn', at: -1 }],
    left: [{ kind: 'door', at: 4, leaf: 'wood' }],
    right: [{ kind: 'window', at: 9 }],
  });
  p.floor(GROUND);
  for (const v of [6.6, 9.8]) {
    p.block('wall', [-6.3, -3.4], [v - 0.06, v + 0.06], [GROUND, GROUND + 1.35], {
      colors: ['#7d5a38', '#7d5a38'],
    });
  }
  p.prop('horse', -5, 8.2, GROUND, 90);
  p.prop('hay', -5.4, 11.8, GROUND);
  p.prop('hay', 4.6, 10.6, GROUND);
  p.prop('hay', 4.6, 10.6, GROUND + 0.8, 0, 0.9);
  p.prop('hay', 5.4, 2, GROUND, 90);
  p.prop('barrel', 2.4, 0.8, GROUND);
  p.prop('trough', 2.9, 12.3, GROUND);
  p.against('workbench', 'right', 7.5, GROUND);
  p.prop('anvil', 3.4, 6.6, GROUND);
  p.against('wheel', 'front', 3.6, GROUND);
  p.against('wheel', 'right', 12, GROUND);
  p.prop('sacks', 3.5, 0.75, GROUND);
  p.against('trophy', 'front', 5, 2.5);
  p.stairs('v', stairs.v[0], stairs.v[1], stairs.u, GROUND, UP);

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
  p.prop('hay', 5.3, 9.4, UP, 90);
  p.gable(TOP, 2.6, 'v', '#6b4a33');
  p.sign('LIVERY', 5.75);
  p.room(0, TOP);
  p.loot(3.4, 11.8, UP, ...ANY);
  p.loot(5.2, 4.6, GROUND, ...SUPPLIES);
  p.loot(-4.8, 5.4, GROUND, ...SUPPLIES);
}

function church(map: OutlawMap): void {
  const p = new Plan(map, 'church', 'south', 0, -31, 9, 12.5, wood('#ddd2ba', '#b9a988', '#c9bd9f'));
  const tall = { kind: 'window', width: 0.8, sill: 1.5, height: 2 } as const;
  p.storey([0, 5.4], {
    front: [
      { kind: 'window', at: -2.7, sill: 4, height: 1.1 },
      { kind: 'door', at: 0, width: 1.7, height: 2.6 },
      { kind: 'window', at: 2.7, sill: 4, height: 1.1 },
    ],
    left: [
      { ...tall, at: 5.6 },
      { ...tall, at: 8.8 },
    ],
    right: [
      { ...tall, at: 2.6 },
      { ...tall, at: 5.6 },
      { kind: 'door', at: 9.4, leaf: 'wood' },
    ],
  });
  p.floor(GROUND);
  for (const v of [5, 6.7, 8.4]) {
    p.prop('pew', 1.9, v, GROUND);
    p.prop('pew', -1.7, v, GROUND);
  }
  p.block('floor', [-3.2, 3.2], [10.4, 12.3], [GROUND, GROUND + 0.3], { colors: ['#8a6440', '#8a6440'] });
  p.block('counter', [-0.9, 0.9], [11.3, 11.9], [GROUND + 0.3, GROUND + 1.3], {
    colors: ['#efe6cf', '#efe6cf'],
  });
  p.prop('lectern', 2, 11.2, GROUND + 0.3, 180);
  p.against('piano', 'left', 11, GROUND);
  for (const u of [-1.7, 1.2]) p.prop('candles', u, 11.9, GROUND + 0.3);
  p.prop('candles', 0, 11.6, GROUND + 1.3);
  p.against('painting', 'back', 0, 3);
  p.stairs('v', 6.9, 3.6, [-4.3, -3.2], GROUND, UP);
  p.floor(UP, undefined, { u: [-4.3, 4.3], v: [WALL, 3.6] });
  p.rail('u', 3.55, [-3.2, 4.3], UP);
  p.gable(5.6, 3, 'v', '#6a4a3a');
  p.room(0, 5.6);
  p.loot(0, 10.8, GROUND + 0.3, ...ANY);
  p.loot(2.8, 1.8, UP, ...SUPPLIES);
  p.loot(3.4, 7.4, GROUND, ...SUPPLIES);
}

function sheriff(map: OutlawMap): void {
  const p = new Plan(map, 'sheriff', 'west', 7, -19, 10, 9, wood('#8f7048', '#4e3826', '#a88b63'));
  p.storey(LOW, {
    front: [
      { kind: 'window', at: -3.2 },
      { kind: 'door', at: 0, leaf: 'wood' },
      { kind: 'window', at: 3.2 },
    ],
    back: [{ kind: 'door', at: -3, leaf: 'wood' }],
    left: [{ kind: 'window', at: 2.4 }],
  });
  p.floor(GROUND);
  // Two cells; the second has lost its door.
  p.rail('u', 5.2, [0.4, 0.95], GROUND, 'bars');
  p.rail('u', 5.2, [2.2, 3.2], GROUND, 'bars');
  p.rail('u', 5.2, [4.4, 4.8], GROUND, 'bars');
  p.rail('v', 2.6, [5.2, 8.8], GROUND, 'bars');
  p.rail('v', 0.35, [5.2, 8.8], GROUND, 'bars');
  p.prop('bed', 1.1, 7.6, GROUND);
  p.prop('bed', 4.1, 7.6, GROUND);
  p.prop('desk', 2.2, 2.6, GROUND);
  p.prop('chair', 2.2, 3.5, GROUND, 180);
  p.prop('rug', 1.8, 2.4, GROUND);
  p.against('safe', 'left', 4.6, GROUND);
  p.against('gunrack', 'left', 6.5, GROUND);
  p.prop('poker', -1.4, 6, GROUND);
  p.prop('chair', -2.4, 5.8, GROUND, 90);
  p.against('bookcase', 'back', -0.6, GROUND);
  p.against('trophy', 'back', -1.9, 2.2);
  for (const u of [-1.3, 1.3, 2]) p.against('poster', 'front', u, 1.7);
  p.against('painting', 'right', 3, 1.9);
  p.prop('stove', -4.3, 0.7, GROUND);
  p.flatRoof(UP, 1.2, 0.85, { side: 'back', u: [2.4, 3.6] });
  p.ladder(3, UP);
  p.prop('crate', -2, 5, UP);
  p.porch(2);
  p.sign('SHERIFF', UP + 0.5);
  p.room(0, STOREY);
  p.loot(-3.4, 3.4, GROUND, ...ANY);
  p.loot(3.6, 6, GROUND, ...SUPPLIES);
  p.loot(-0.6, 3.4, UP, ...SUPPLIES);
}

function bank(map: OutlawMap): void {
  const style = { wall: '#b87b57', trim: '#ead9b4', inner: '#b59a78', brick: true };
  const p = new Plan(map, 'bank', 'west', 7, -5.5, 11, 10, style);
  const stairs = { u: [4.1, 5.3], v: [2.2, 5.5] } as const;
  p.storey(LOW, {
    front: [
      { kind: 'window', at: -3.4 },
      { kind: 'door', at: 0, leaf: 'wood', width: 1.4 },
      { kind: 'window', at: 2.9 },
    ],
    back: [
      // Somebody has already robbed this place.
      { kind: 'hole', at: -3.6 },
      { kind: 'door', at: 2.6, leaf: 'wood' },
    ],
    right: [{ kind: 'window', at: 8 }],
  });
  p.floor(GROUND);
  p.block('counter', [-5.3, 1.6], [4, 4.5], [GROUND, GROUND + 1.1], { colors: ['#5a3a24', '#7d5631'] });
  p.wall('u', 6.4, [-5.3, -1.6], LOW);
  p.wall('v', -1.6, [6.3, 9.8], LOW, [{ kind: 'door', at: 8, leaf: 'vault' }]);
  p.prop('safe', -4.7, 7.1, GROUND);
  p.against('safe', 'back', -2.4, GROUND);
  for (const [u, v] of [
    [-4.9, 9.3],
    [-4.3, 9.4],
    [-2.1, 7],
  ] as const)
    p.prop('gold', u, v, GROUND);
  p.prop('sofa', -4.3, 0.6, GROUND);
  p.against('clock', 'front', 1.5, GROUND);
  p.prop('plant', 4.9, 0.6, GROUND);
  p.prop('rug', -0.4, 2.2, GROUND);
  p.against('bookcase', 'back', 0, GROUND);
  p.against('wardrobe', 'right', 6.6, GROUND);
  p.against('painting', 'left', 2.2, 1.9);
  p.prop('desk', -3.6, 5.5, GROUND);
  p.stairs('v', stairs.v[0], stairs.v[1], stairs.u, GROUND, UP);

  p.floor(UP, stairs);
  p.storey(HIGH, {
    front: [
      { kind: 'window', at: -3.4 },
      { kind: 'window', at: 0 },
      { kind: 'window', at: 2.8 },
    ],
    back: [
      { kind: 'window', at: -3.4 },
      { kind: 'window', at: 2.4 },
    ],
    left: [{ kind: 'window', at: 7.8 }],
  });
  p.rail('v', 4.05, stairs.v, UP);
  p.rail('u', stairs.v[0] - 0.05, stairs.u, UP);
  p.prop('desk', -3, 3, UP);
  p.prop('chair', -3, 2.1, UP);
  p.prop('rug', -2.4, 3.6, UP);
  p.against('sofa', 'left', 5.4, UP);
  p.prop('armchair', -2.6, 6.6, UP, 180);
  p.against('bookcase', 'back', 0.2, UP);
  p.against('bookcase', 'back', -1.1, UP);
  p.against('safe', 'right', 8.4, UP);
  p.prop('poker', 1.6, 6, UP);
  p.prop('chair', 2.7, 6, UP, -90);
  p.prop('chair', 0.6, 6.2, UP, 90);
  p.prop('plant', 4.9, 0.6, UP);
  p.against('painting', 'left', 3, UP + 1.7);
  p.against('painting', 'right', 6.8, UP + 1.7);
  p.prop('crate', -4.5, 9, UP, 0, 0.9);
  p.flatRoof(TOP, 1.2, 0.85, { side: 'back', u: [-0.8, 0.8] });
  p.ladder(0, TOP);
  p.block('post', [-3.4, -2.4], [3, 4], [TOP, TOP + 1.5], { surface: 'stone', brick: true });
  p.sign('BANK', TOP + 0.35);
  p.room(0, TOP);
  p.loot(-3.4, 8.2, GROUND, ...ANY);
  p.loot(-1.6, 3.6, UP, ...SUPPLIES);
  p.loot(1.4, 6, TOP, ...ANY);
}

function house(map: OutlawMap, region: string, z: number, wall: string, trim: string): void {
  const p = new Plan(map, region, 'west', 7, z, 7, 7, wood(wall, trim, '#ab9168'));
  p.storey(LOW, {
    front: [
      { kind: 'door', at: -1.6, leaf: 'wood' },
      { kind: 'window', at: 1.7 },
    ],
    back: [{ kind: 'door', at: 1.8 }],
    left: [{ kind: 'window', at: 5 }],
    right: [{ kind: 'window', at: 2.4 }],
  });
  p.floor(GROUND);
  p.prop('bed', -2.6, 5.6, GROUND, 180);
  p.prop('nightstand', -1.7, 6.5, GROUND, 180);
  p.against('dresser', 'left', 3.2, GROUND);
  p.against('cupboard', 'right', 4.9, GROUND);
  p.prop('armchair', 0.4, 6.2, GROUND, 180);
  p.prop('rug', 0, 4, GROUND);
  p.against('painting', 'back', -0.7, 2);
  p.against('trophy', 'left', 2, 2.2);
  p.prop('plant', 2.9, 0.6, GROUND);
  p.prop('table', 1.9, 2.4, GROUND);
  p.prop('chair', 1, 2.7, GROUND, 90);
  p.prop('chair', 2.8, 2.2, GROUND, -90);
  p.prop('stove', -2.9, 0.7, GROUND);
  p.gable(UP, 1.7, 'u', '#6b4a33');
  p.room(0, STOREY);
  p.loot(-1.2, 5.2, GROUND, ...ANY);
}

function undertaker(map: OutlawMap): void {
  const p = new Plan(map, 'undertaker', 'north', 1, 35.5, 9, 7, wood('#57504b', '#a5947a', '#8f7f69'));
  p.storey(LOW, {
    front: [
      { kind: 'window', at: -2.8 },
      { kind: 'door', at: 0, leaf: 'wood' },
      { kind: 'window', at: 2.8 },
    ],
    left: [{ kind: 'door', at: 5 }],
    right: [{ kind: 'door', at: 5 }],
  });
  p.floor(GROUND);
  p.prop('coffin', -2.4, 3, GROUND);
  p.prop('coffin', 2.4, 3, GROUND);
  p.prop('desk', 0, 5.6, GROUND, 180);
  p.against('bookcase', 'back', -2.6, GROUND);
  p.against('wardrobe', 'back', 2.6, GROUND);
  p.against('clock', 'front', 1.4, GROUND);
  p.prop('candles', 0.6, 5.5, GROUND + 0.82);
  for (const s of [-1, 1]) p.prop('candles', s * 1.4, 2.2, GROUND);
  p.prop('rug', 0, 2.4, GROUND);
  p.against('painting', 'back', 0, 2);
  p.gable(UP, 1.6, 'u', '#4a4038');
  p.porch(1.6);
  p.sign('UNDERTAKER', STOREY + 0.75, -1.7);
  p.room(0, STOREY);
  p.loot(0, 4.4, GROUND, ...ANY);
}

function outdoors(map: OutlawMap): void {
  const put = (...a: [Parameters<typeof putProp>[1], number, number, number?, number?]) =>
    putProp(map, a[0], [a[1], 0, a[2]], a[3], a[4]);
  // Main street: enough to cross it in short runs, never enough to feel safe.
  put('wagon', 1.6, -15.5, 90);
  put('wagon', -1.8, 7.5, 0);
  put('wagon', 1.4, 24, 90);
  put('trough', -4.3, -8.6, 90);
  put('trough', 5.4, 13.6, 90);
  put('hitching', -4.3, -13, 90);
  put('hitching', 4.4, -19, 90);
  put('hitching', -4.3, 13.4, 90);
  put('crate', 4.6, -4.4, 0);
  put('crate', 4.7, -3.3, 0, 0.8);
  put('barrel', 5.6, -9.6);
  put('barrel', -4.2, 1.6);
  put('barrel', 5.9, 19.6);
  put('barrel', 5.2, 20.1);
  put('crate', -5.6, 18.4);
  put('crate', 2.8, 1.8);
  put('barrel', 3.8, 2.2);
  put('hay', -5.4, 34.6);
  put('barrel', -2.4, -27.6);
  put('crate', 3.4, -27.2);
  put('hay', 0.4, 14.6, 90);
  // Plaza between the saloon and the store
  put('well', -11.6, 1.6);
  put('crate', -16.4, 3.9);
  put('crate', -15.4, 4.2, 0, 0.75);
  put('cactus', -8.2, 3.8);
  // Alley between the hotel and the saloon
  put('barrel', -15.6, -17);
  put('crate', -13.6, -19.8);
  // Corral
  put('hay', 12.4, 3);
  put('hay', 12.4, 3.95, 0, 0.9);
  put('trough', 16.4, 8.2);
  put('wagon', 10.6, 7.4, 90);
  put('hay', 19.4, 2.6, 90);
  // Back lots
  put('outhouse', -21.6, -7.5);
  put('crate', -20.4, -20.4);
  put('crate', -21.4, -20.6, 0, 0.8);
  put('hay', -21.8, 27);
  put('hay', -22.6, 23.6, 90);
  put('barrel', -20, 10.4);
  put('wagon', -21.2, 13, 0);
  put('rock', -21.6, -32.4);
  put('rock', -16.2, -39.4, 0, 1.2);
  put('cactus', -11.5, -41);
  put('rock', 10.8, -32.6);
  put('cactus', 15.5, -37);
  put('rock', 20.2, -30.4, 0, 1.1);
  put('outhouse', 20.6, -20.4);
  put('crate', 19.4, -12.4);
  put('barrel', 18.6, -12);
  put('crate', 19.2, 14.4);
  put('hay', 17.4, 20.6);
  put('barrel', 15.6, 21.8);
  put('outhouse', 18.8, 28.6);
  put('rock', 12.6, 35);
  put('cactus', 19.4, 38.4);
  put('rock', -13.4, 38.4);
  put('coffin', -5.6, 40.4);
  put('crate', 7.4, 40.8);
  for (const z of [-25.4, 1, 30]) put('pole', 6.3, z + 0.6);

  const fence = (from: readonly [number, number], to: readonly [number, number]) => putFence(map, from, to);
  fence([8, 1.4], [8, 4]);
  fence([8, 6], [8, 9.8]);
  fence([8, 9.8], [21, 9.8]);
  fence([21, 1.2], [21, 4]);
  fence([21, 6.4], [21, 9.8]);
  fence([-19.4, -2.6], [-19.4, 0.4]);
  fence([-19.4, 2.8], [-19.4, 5.4]);
  fence([-12, -36], [-7, -36]);
  fence([14, 33], [19, 33]);

  put('skull', -12.6, -38.4, 30);
  put('skull', 16.6, 36.6, 200);
  put('wheel', -19.2, 2.2, 90);
  put('campfire', -17.6, 36.4);
  put('sacks', 5.8, -3.4, 90);
  put('chest', -4.4, 17.6, 90);
  putTower(map, 17.4, 5);

  const loot = (region: string, x: number, z: number, ...kinds: LootKind[]) =>
    map.loot.push({ at: [x, 0, z], region, kinds });
  loot('corral', 12.4, 5.6, ...ANY);
  loot('corral', 19.2, 6.6, ...SUPPLIES);
  loot('plaza', -14.2, 1.2, ...ANY);
  loot('street-north', 2, -22.4, ...SUPPLIES);
  loot('street-south', -1.4, 29, ...SUPPLIES);
  loot('graveyard', -9.4, -38.6, ...ANY);
  loot('back-east', 19.8, -8, ...SUPPLIES);
  loot('back-west', -21.6, 7.2, ...SUPPLIES);
  loot('south', 12.8, 38.6, ...SUPPLIES);

  for (const [x, z] of [
    [-21.4, -38.6],
    [-21.8, -25.6],
    [-21.4, -12.4],
    [-21.6, 2],
    [-21.4, 18.6],
    [-20.6, 34],
    [-9, 41],
    [10.4, 42],
    [20.6, 34.4],
    [20.8, 22.6],
    [20.8, 11.8],
    [20.8, -2.6],
    [20.6, -16.4],
    [20.8, -37.6],
    [8.6, -41],
    [-13, 18.4],
  ] as const) {
    // Everyone is born looking towards the middle of the town.
    map.spawns.push({ at: [x, 0, z], yaw: Math.atan2(x, z) });
  }
}

const OUTSKIRTS: Theme = {
  styles: [
    wood('#a56b3a', '#e2cf9f'),
    wood('#6c4e31', '#b89a6a'),
    { ...wood('#b87b57', '#ead9b4'), brick: true },
    wood('#8b4530', '#d8c39a'),
    wood('#7f8a68', '#ddd0a8'),
  ],
  signs: [
    'BOARDING HOUSE',
    'CANTINA',
    'FEED & SEED',
    'WAGON WORKS',
    'SMITHY',
    'FARRIER',
    'BARBER',
    'DENTIST',
  ],
  clutter: ['wagon', 'hay', 'trough', 'hay', 'barrel'],
};

export function buildDustfall(size: MapSize): OutlawMap {
  const map = emptyMap('dustfall', 'Dustfall', { min: [-24, 0, -45], max: [24, 14, 45] }, { x: 0.4, z: -4 });
  saloon(map);
  hotel(map);
  store(map);
  stable(map);
  church(map);
  if (size !== 'small') sheriff(map);
  bank(map);
  house(map, 'house-north', 14.6, '#7f8a68', '#ddd0a8');
  house(map, 'house-south', 25.6, '#a56b3a', '#e2cf9f');
  undertaker(map);
  outdoors(map);
  if (size === 'small')
    narrow(
      map,
      [-22.6, 0, -19],
      [21.8, 14, 20],
      [
        [10, -17],
        [0, 18.6],
        [-19, -17.4],
      ],
    );
  if (size === 'large') {
    map.size = size;
    map.bounds = { min: [-WIDE, 0, -45], max: [WIDE, 14, 45] };
    putOutskirts(map, OUTSKIRTS);
  }
  return closeMap(map);
}
