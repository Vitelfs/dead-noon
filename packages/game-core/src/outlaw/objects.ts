import type { Surface } from '@dead-noon/shared-types';
import { OUTLAW_RULES } from './rules.ts';

/** Box in the frame of an object: its corners, with x across, y up and z towards the back. */
export type Part = readonly [min: readonly [number, number, number], max: readonly [number, number, number]];

/** Everything the game knows about a kind of object. A new one only needs a line here and a drawing. */
export interface ObjectConfig {
  /** Collider (width, height, depth) before turning. Without it the object can be walked through. */
  size: readonly [number, number, number] | null;
  /** See MATERIALS: decides whether bullets go through it, and how it sounds. */
  material: Surface;
  /** False for what is too thin or open to stop a bullet. */
  shots?: boolean;
  /** Part of its volume that is really material: a crate is mostly air. 1 when not given. */
  density?: number;
  /** Damage that breaks it. Without it nothing does. */
  health?: number;
  /** Bullets meet a cylinder, or these boxes, instead of the collider. */
  round?: boolean;
  parts?: readonly Part[];
  /** Goes off like dynamite when it breaks. */
  explosive?: boolean;
}

export const OBJECTS = {
  barrel: { size: [0.66, 0.92, 0.66], material: 'wood', density: 0.35, health: 70, round: true },
  keg: {
    size: [0.66, 0.92, 0.66],
    material: 'wood',
    density: 0.35,
    health: 30,
    round: true,
    explosive: true,
  },
  crate: { size: [0.98, 1, 0.98], material: 'wood', density: 0.2, health: 90 },
  hay: { size: [1.5, 0.8, 0.9], material: 'hay' },
  table: {
    size: [1.1, 0.8, 1.1],
    material: 'wood',
    parts: [
      [
        [-0.55, 0.7, -0.55],
        [0.55, 0.8, 0.55],
      ],
      [
        [-0.08, 0, -0.08],
        [0.08, 0.7, 0.08],
      ],
    ],
  },
  chair: {
    size: null,
    material: 'wood',
    health: 45,
    parts: [
      [
        [-0.22, 0, -0.22],
        [0.22, 0.5, 0.22],
      ],
    ],
  },
  trough: { size: [2.05, 0.62, 0.72], material: 'wood', density: 0.3 },
  hitching: { size: [2.9, 1.05, 0.16], material: 'wood', shots: false },
  wagon: {
    size: [2.1, 1.6, 3.5],
    material: 'wood',
    density: 0.25,
    parts: [
      [
        [-0.95, 0.75, -1.65],
        [0.95, 1.4, 1.75],
      ],
      [
        [-0.7, 1.4, -1.3],
        [0.7, 1.75, 1.5],
      ],
      [
        [-1.12, 0, -1.5],
        [-0.95, 1.1, -0.6],
      ],
      [
        [0.95, 0, -1.5],
        [1.12, 1.1, -0.6],
      ],
      [
        [-1.12, 0, 0.75],
        [-0.95, 1.1, 1.65],
      ],
      [
        [0.95, 0, 0.75],
        [1.12, 1.1, 1.65],
      ],
    ],
  },
  bed: { size: [1.2, 0.6, 2.1], material: 'wood', density: 0.3 },
  desk: { size: [1.8, 0.82, 0.85], material: 'wood', density: 0.25 },
  shelf: { size: [2, 2.1, 0.45], material: 'wood', density: 0.35 },
  piano: { size: [1.6, 1.3, 0.7], material: 'wood', density: 0.6 },
  safe: { size: [1, 1.35, 0.85], material: 'metal' },
  stove: { size: [0.66, 1, 0.66], material: 'metal', round: true },
  pew: {
    size: [2.5, 0.9, 0.5],
    material: 'wood',
    parts: [
      [
        [-1.25, 0.4, -0.2],
        [1.25, 0.5, 0.22],
      ],
      [
        [-1.25, 0.4, -0.24],
        [1.25, 0.9, -0.14],
      ],
      [
        [-1.25, 0, -0.24],
        [-1.15, 0.9, 0.24],
      ],
      [
        [1.15, 0, -0.24],
        [1.25, 0.9, 0.24],
      ],
    ],
  },
  cactus: { size: [0.6, 3.2, 0.6], material: 'hay', round: true },
  rock: {
    size: [1.7, 0.75, 1.7],
    material: 'stone',
    round: true,
    parts: [
      [
        [-0.92, 0, -0.92],
        [0.92, 0.45, 0.92],
      ],
      [
        [-0.6, 0.45, -0.6],
        [0.6, 0.72, 0.6],
      ],
    ],
  },
  well: {
    size: [1.9, 1, 1.9],
    material: 'stone',
    round: true,
    parts: [
      [
        [-0.97, 0, -0.97],
        [0.97, 1, 0.97],
      ],
    ],
  },
  pole: {
    size: [0.26, 7, 0.26],
    material: 'wood',
    round: true,
    parts: [
      [
        [-0.09, 0, -0.09],
        [0.09, 7, 0.09],
      ],
    ],
  },
  outhouse: { size: [1.4, 2.5, 1.4], material: 'wood', density: 0.15 },
  horse: {
    size: [0.7, 1.75, 2.1],
    material: 'hay',
    parts: [
      [
        [-0.27, 0.92, -0.95],
        [0.27, 1.48, 0.85],
      ],
      [
        [-0.14, 1.3, 0.5],
        [0.14, 2, 1],
      ],
      [
        [-0.12, 1.5, 0.9],
        [0.12, 1.8, 1.35],
      ],
      [
        [-0.22, 0, -0.65],
        [-0.08, 0.92, -0.51],
      ],
      [
        [0.08, 0, -0.65],
        [0.22, 0.92, -0.51],
      ],
      [
        [-0.22, 0, 0.51],
        [-0.08, 0.92, 0.65],
      ],
      [
        [0.08, 0, 0.51],
        [0.22, 0.92, 0.65],
      ],
    ],
  },
  coffin: { size: [0.8, 0.5, 2], material: 'wood', density: 0.35 },
  grave: {
    size: [0.8, 1.05, 0.4],
    material: 'stone',
    parts: [
      [
        [-0.48, 0, -0.12],
        [0.46, 1, 0.12],
      ],
    ],
  },
  tomb: { size: [1.2, 0.95, 2.3], material: 'stone' },
  deadtree: {
    size: [0.62, 3.4, 0.62],
    material: 'wood',
    round: true,
    parts: [
      [
        [-0.25, 0, -0.25],
        [0.25, 3.4, 0.25],
      ],
    ],
  },
  boulder: {
    size: [3.6, 1.7, 3.6],
    material: 'stone',
    round: true,
    parts: [
      [
        [-1.9, 0, -1.9],
        [1.9, 1, 1.9],
      ],
      [
        [-1.5, 1, -1.5],
        [1.5, 1.4, 1.5],
      ],
      [
        [-0.8, 1.4, -0.8],
        [0.8, 1.7, 0.8],
      ],
    ],
  },
  cart: {
    size: [1.05, 1.05, 1.45],
    material: 'metal',
    parts: [
      [
        [-0.5, 0.38, -0.7],
        [0.5, 1.15, 0.68],
      ],
      [
        [-0.45, 0.1, -0.6],
        [0.45, 0.38, 0.6],
      ],
    ],
  },
  tent: {
    size: [2.6, 2, 3.5],
    material: 'cloth',
    density: 0.05,
    parts: [
      [
        [-1.45, 0, -1.85],
        [1.45, 0.45, 1.85],
      ],
      [
        [-1.1, 0.45, -1.85],
        [1.1, 1, 1.85],
      ],
      [
        [-0.75, 1, -1.85],
        [0.75, 1.6, 1.85],
      ],
      [
        [-0.4, 1.6, -1.85],
        [0.4, 2.2, 1.85],
      ],
    ],
  },
  lantern: {
    size: null,
    material: 'glass',
    health: 1,
    parts: [
      [
        [-0.12, -0.3, -0.12],
        [0.12, 0.12, 0.12],
      ],
    ],
  },
  // Inside the houses. Whatever has no size can be walked through.
  wardrobe: { size: [1.1, 2.05, 0.6], material: 'wood', density: 0.25 },
  dresser: { size: [1.1, 0.9, 0.5], material: 'wood', density: 0.35, health: 90 },
  sofa: {
    size: [1.7, 0.85, 0.75],
    material: 'cloth',
    density: 0.7,
    parts: [
      [
        [-0.85, 0.06, -0.35],
        [0.85, 0.48, 0.36],
      ],
      [
        [-0.85, 0.48, -0.36],
        [0.85, 0.84, -0.14],
      ],
    ],
  },
  armchair: {
    size: [0.8, 0.9, 0.75],
    material: 'cloth',
    density: 0.7,
    parts: [
      [
        [-0.4, 0.06, -0.35],
        [0.4, 0.48, 0.36],
      ],
      [
        [-0.4, 0.48, -0.36],
        [0.4, 0.84, -0.14],
      ],
    ],
  },
  nightstand: { size: [0.45, 0.6, 0.4], material: 'wood', density: 0.35, health: 45 },
  bookcase: { size: [1.1, 2, 0.35], material: 'wood', density: 0.6 },
  gunrack: { size: [1.5, 1.9, 0.35], material: 'wood', density: 0.4 },
  bathtub: {
    size: [0.85, 0.62, 1.6],
    material: 'metal',
    parts: [
      [
        [-0.43, 0.12, -0.72],
        [0.43, 0.62, 0.74],
      ],
    ],
  },
  poker: {
    size: [1.3, 0.8, 1.3],
    material: 'wood',
    round: true,
    parts: [
      [
        [-0.63, 0.7, -0.63],
        [0.63, 0.8, 0.63],
      ],
      [
        [-0.08, 0, -0.08],
        [0.08, 0.7, 0.08],
      ],
    ],
  },
  sacks: {
    size: [0.9, 0.6, 0.7],
    material: 'hay',
    parts: [
      [
        [-0.42, 0, -0.3],
        [0.42, 0.32, 0.33],
      ],
      [
        [-0.22, 0.32, -0.2],
        [0.22, 0.6, 0.2],
      ],
    ],
  },
  cupboard: { size: [1.5, 2, 0.5], material: 'wood', density: 0.3 },
  clock: { size: [0.5, 2, 0.35], material: 'wood', density: 0.4, health: 80 },
  anvil: { size: [0.7, 0.8, 0.5], material: 'metal' },
  chest: { size: [0.9, 0.6, 0.55], material: 'wood', density: 0.4 },
  bunk: {
    size: [1.05, 1.8, 2.1],
    material: 'wood',
    parts: [
      [
        [-0.5, 0.3, -1],
        [0.5, 0.6, 1],
      ],
      [
        [-0.5, 1.12, -1],
        [0.5, 1.42, 1],
      ],
      [
        [-0.52, 0, -1.04],
        [-0.44, 1.8, -0.96],
      ],
      [
        [0.44, 0, -1.04],
        [0.52, 1.8, -0.96],
      ],
      [
        [-0.52, 0, 0.96],
        [-0.44, 1.8, 1.04],
      ],
      [
        [0.44, 0, 0.96],
        [0.52, 1.8, 1.04],
      ],
    ],
  },
  lectern: {
    size: [0.6, 1.15, 0.5],
    material: 'wood',
    health: 60,
    parts: [
      [
        [-0.3, 0.92, -0.22],
        [0.3, 1.12, 0.22],
      ],
      [
        [-0.08, 0, -0.08],
        [0.08, 0.92, 0.08],
      ],
    ],
  },
  workbench: {
    size: [1.9, 0.9, 0.75],
    material: 'wood',
    parts: [
      [
        [-0.95, 0.8, -0.38],
        [0.95, 0.9, 0.38],
      ],
      [
        [-0.95, 0.16, -0.33],
        [0.95, 0.28, 0.33],
      ],
      [
        [-0.92, 0, -0.34],
        [-0.8, 0.8, -0.22],
      ],
      [
        [0.8, 0, -0.34],
        [0.92, 0.8, -0.22],
      ],
      [
        [-0.92, 0, 0.22],
        [-0.8, 0.8, 0.34],
      ],
      [
        [0.8, 0, 0.22],
        [0.92, 0.8, 0.34],
      ],
    ],
  },
  stool: {
    size: null,
    material: 'wood',
    health: 40,
    parts: [
      [
        [-0.17, 0, -0.17],
        [0.17, 0.7, 0.17],
      ],
    ],
  },
  plant: {
    size: null,
    material: 'hay',
    health: 10,
    parts: [
      [
        [-0.2, 0, -0.2],
        [0.2, 0.7, 0.2],
      ],
    ],
  },
  candles: {
    size: null,
    material: 'metal',
    density: 0,
    health: 1,
    parts: [
      [
        [-0.17, 0, -0.06],
        [0.17, 0.6, 0.06],
      ],
    ],
  },
  gold: { size: null, material: 'metal' },
  rug: { size: null, material: 'cloth' },
  painting: {
    size: null,
    material: 'wood',
    health: 30,
    parts: [
      [
        [-0.46, -0.33, -0.03],
        [0.46, 0.33, 0.03],
      ],
    ],
  },
  poster: {
    size: null,
    material: 'cloth',
    health: 60,
    parts: [
      [
        [-0.23, -0.32, -0.02],
        [0.23, 0.32, 0.02],
      ],
    ],
  },
  trophy: {
    size: null,
    material: 'wood',
    health: 30,
    parts: [
      [
        [-0.24, -0.3, -0.03],
        [0.24, 0.3, 0.3],
      ],
    ],
  },
  wheel: { size: null, material: 'wood' },
  skull: { size: null, material: 'wood' },
  campfire: { size: null, material: 'wood' },
} as const satisfies Record<string, ObjectConfig>;
export type PropKind = keyof typeof OBJECTS;

export const objectOf = (kind: PropKind): ObjectConfig => OBJECTS[kind];

/**
 * Everything that breaks shares one list of numbers: objects by their position in the map, and from
 * these on, the panes of the windows and the wooden doors.
 */
export const PANES = 1_000;
export const DOORS = 2_000;

/** Damage that something takes before it breaks, or undefined when nothing breaks it. */
export function healthOf(props: readonly { kind: PropKind }[], id: number): number | undefined {
  if (id >= DOORS) return OUTLAW_RULES.doorHealth;
  if (id >= PANES) return 1;
  const prop = props[id];
  return prop && objectOf(prop.kind).health;
}
