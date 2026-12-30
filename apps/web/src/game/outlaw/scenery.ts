import type { OutlawMap } from '@dead-noon/game-core';
import type { OutlawMapId } from '@dead-noon/shared-types';
import * as THREE from 'three';
import { deform, GeometryBuilder, loft } from '../assets/GeometryBuilder.ts';
import { deadTree } from '../environment/BootHill.ts';
import type { ArenaPalette } from '../environment/Arena.ts';
import * as props from '../environment/props.ts';

/** What makes each town look like itself, besides its buildings. */
export interface Scenery {
  palette: ArenaPalette;
  /** Light of the rooms before their lamps, from 0 to 1. */
  indoors: number;
  /** Top and sides of the rocks. */
  rock: [string, string];
  grass: number;
  fence: 'fence' | 'bars';
  /** Hills and the like, on the horizon, that far away from where they usually are. */
  far(b: GeometryBuilder, extra: number): void;
  /** One of the things beyond the fence. */
  scatter(b: GeometryBuilder, i: number, x: number, z: number, rnd: () => number): void;
}

const desert: Scenery['scatter'] = (b, i, x, z, rnd) => {
  if (i % 3) props.saguaro(b, [x, 0, z], rnd() * 360, 0.8 + rnd() * 0.7);
  else props.rock(b, [x, 0, z], 0.6 + rnd() * 2, rnd() * 360);
};

function hills(b: GeometryBuilder, color: string): void {
  for (const [x, z, r, h] of [
    [-60, -120, 46, 20],
    [40, -140, 60, 26],
    [70, 100, 52, 22],
    [-50, 130, 60, 24],
    [-120, 10, 50, 28],
    [120, -10, 44, 20],
  ] as const) {
    const hill = loft(
      [
        { y: -1, rx: r, rz: r * 0.7 },
        { y: h * 0.45, rx: r * 0.7, rz: r * 0.5 },
        { y: h * 0.85, rx: r * 0.35, rz: r * 0.24 },
        { y: h, rx: r * 0.08, rz: r * 0.06 },
      ],
      18,
    );
    deform(hill, (p) => void (p.y *= 1 + Math.sin(p.x * 0.09 + p.z * 0.05) * 0.18));
    b.add(hill, color, { at: [x, 0, z], faceVary: 0.06 });
  }
}

export const SCENERY: Record<OutlawMapId, Scenery> = {
  dustfall: {
    palette: {
      sky: {
        horizon: '#f0c794',
        middle: '#b9c6bd',
        zenith: '#2f7fa8',
        glow: '#ffc27a',
        clouds: 0.75,
        stars: 0,
      },
      air: '#ffffff',
      sun: { direction: [0.7, 0.72, 0.34], color: '#ffdcae', intensity: 3.6 },
      fill: { sky: '#d3e0e2', ground: '#c2946a', intensity: 1.75 },
      fog: { near: 55, far: 320 },
      ground: { packed: '#d9b080', street: '#cc9d6a', sand: '#c98f5b', ruts: true },
    },
    indoors: 0.72,
    rock: ['#b9865c', '#96643f'],
    grass: 460,
    fence: 'fence',
    far: props.landscape,
    scatter: desert,
  },
  boothill: {
    palette: {
      sky: {
        horizon: '#5d7391',
        middle: '#2c3f5f',
        zenith: '#0d1730',
        glow: '#9fc0e8',
        clouds: 0.35,
        stars: 1,
      },
      air: '#7f92b4',
      sun: { direction: [0.72, 0.66, -0.3], color: '#bcd3f5', intensity: 3.9 },
      fill: { sky: '#8aa3cf', ground: '#645f58', intensity: 2.5 },
      fog: { near: 32, far: 180 },
      ground: { packed: '#7c7468', street: '#8b8171', sand: '#636457', ruts: false },
    },
    indoors: 0.6,
    rock: ['#7f8186', '#5d6068'],
    grass: 620,
    fence: 'bars',
    far: (b) => hills(b, '#39455a'),
    scatter: (b, i, x, z, rnd) => {
      if (i % 2) deadTree(b, x, z, 17 + i * 12, 1.4 + rnd() * 0.8);
      else props.rock(b, [x, 0, z], 0.6 + rnd() * 1.6, rnd() * 360, ['#7f8186', '#5d6068']);
    },
  },
  silvergulch: {
    palette: {
      sky: {
        horizon: '#f2dcc0',
        middle: '#9ec6d2',
        zenith: '#2c78b0',
        glow: '#fff0c8',
        clouds: 0.55,
        stars: 0,
      },
      air: '#ffffff',
      sun: { direction: [0.46, 0.86, 0.3], color: '#fff0d6', intensity: 3.8 },
      fill: { sky: '#cfe3ec', ground: '#c98a62', intensity: 1.75 },
      fog: { near: 60, far: 330 },
      ground: { packed: '#b98b69', street: '#c79a75', sand: '#b87a55', ruts: true },
    },
    indoors: 0.66,
    rock: ['#b9865c', '#96643f'],
    grass: 220,
    fence: 'fence',
    far: (b, extra) => {
      let seed = 3;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 8; i++) {
          const z = -98 + i * 28;
          const distance = 50 + extra + Math.abs(z) * 0.07 + (i % 3) * 5;
          props.mesa(b, [side * distance, -2, z], 21 + (i % 3) * 3, 22 + ((i * 7) % 5) * 4, seed++);
        }
      }
      props.mesa(b, [-24, -2, -150], 34, 40, 21);
      props.mesa(b, [30, -2, 165], 38, 46, 22);
    },
    scatter: (b, i, x, z, rnd) => {
      if (i % 4) props.rock(b, [x, 0, z], 0.9 + rnd() * 2.6, rnd() * 360);
      else props.saguaro(b, [x, 0, z], rnd() * 360, 0.8 + rnd() * 0.5);
    },
  },
  redmesa: {
    palette: {
      sky: {
        horizon: '#ffa45e',
        middle: '#c9728a',
        zenith: '#3b3f7d',
        glow: '#ffd08a',
        clouds: 0.9,
        stars: 0.15,
      },
      air: '#ffd9b8',
      sun: { direction: [0.8, 0.5, 0.3], color: '#ffab6b', intensity: 4.1 },
      fill: { sky: '#c3aecb', ground: '#b9694a', intensity: 1.8 },
      fog: { near: 50, far: 300 },
      ground: { packed: '#c98258', street: '#b87350', sand: '#b4633f', ruts: false },
    },
    indoors: 0.68,
    rock: ['#b9775a', '#94523c'],
    grass: 320,
    fence: 'fence',
    far: (b) => {
      for (const [x, z, radius, height, seed] of [
        [-95, -90, 30, 46, 4],
        [-70, -165, 24, 34, 8],
        [60, -150, 36, 52, 15],
        [120, -60, 28, 38, 23],
        [105, 70, 34, 44, 31],
        [35, 165, 30, 36, 42],
        [-60, 150, 38, 50, 57],
        [-125, 40, 26, 32, 63],
      ] as const)
        props.mesa(b, [x, -2, z], radius, height, seed);
    },
    scatter: desert,
  },
};

const IRON = '#33363a';
const D = 180 / Math.PI;

/** Engine that will not leave any more, lying along Z with its nose to the north. */
export function locomotive(b: GeometryBuilder, x: number, z: number): void {
  b.transform.makeTranslation(x, 0, z);
  const round = (r: number, l: number, color: string, at: [number, number, number], r2 = r) =>
    b.cylinder(r, r2, l, 18, color, { at, rot: [90, 0, 0], faceVary: 0.04 });
  b.box(2.3, 0.28, 9, '#4a2a22', { at: [0, 1.1, 0] });
  round(0.86, 5.4, IRON, [0, 2.05, -1.4]);
  for (const k of [-3.9, -2.4, -0.9, 0.7]) round(0.89, 0.09, '#b98d3f', [0, 2.05, k]);
  round(0.8, 0.12, '#26282b', [0, 2.05, -4.15]);
  round(0.3, 0.1, '#b98d3f', [0, 2.05, -4.24]);
  // Chimney with a wide mouth, dome, bell and lamp.
  b.cylinder(0.2, 0.24, 0.9, 12, IRON, { at: [0, 3.2, -3.3] });
  b.cylinder(0.42, 0.22, 0.5, 12, '#26282b', { at: [0, 3.85, -3.3] });
  b.cylinder(0.3, 0.36, 0.5, 14, '#b98d3f', { at: [0, 3.05, -1.4] });
  b.add(new THREE.SphereGeometry(0.3, 12, 8), '#b98d3f', { at: [0, 3.3, -1.4] });
  b.cylinder(0.08, 0.17, 0.24, 10, '#d3a94f', { at: [0, 3.1, -2.3] });
  b.box(0.4, 0.44, 0.34, '#7d2a1c', { at: [0, 3.1, -4] });
  b.cylinder(0.15, 0.15, 0.05, 12, '#fff0c0', { at: [0, 3.1, -4.19], rot: [90, 0, 0] });
  // Cab
  for (const s of [-1, 1]) {
    b.box(0.1, 1.1, 2.3, '#7d2a1c', { at: [s * 1.3, 1.8, 3.2] });
    for (const k of [2.1, 4.3]) b.box(0.1, 1.4, 0.14, '#7d2a1c', { at: [s * 1.3, 3, k] });
  }
  b.box(2.6, 2.5, 0.1, '#6b2418', { at: [0, 2.5, 2.05] });
  b.box(2.9, 0.12, 2.8, '#2b2d30', { at: [0, 3.84, 3.2] });
  // Cowcatcher
  for (let i = -4; i <= 4; i++)
    b.box(0.07, 0.07, 1.15, '#7d2a1c', {
      at: [i * 0.2, 0.55, -4.95 + Math.abs(i) * 0.05],
      rot: [-42, i * -6, 0],
    });
  for (const s of [-1, 1]) {
    for (const [k, r] of [
      [-3.3, 0.42],
      [-2.2, 0.42],
      [-0.4, 0.72],
      [1.2, 0.72],
      [2.8, 0.72],
    ] as const)
      wheel(b, s * 0.95, r, k);
    b.box(0.07, 0.12, 3.5, '#8a8f92', { at: [s * 1.1, 0.72, 1.2] });
  }
  b.transform.identity();
}

function wheel(b: GeometryBuilder, x: number, r: number, z: number): void {
  b.add(new THREE.TorusGeometry(r - 0.05, 0.06, 6, 18), '#8c3527', { at: [x, r, z], rot: [0, 90, 0] });
  b.cylinder(0.11, 0.11, 0.16, 8, '#8c3527', { at: [x, r, z], rot: [0, 0, 90] });
  for (let i = 0; i < 4; i++) b.box(0.05, r * 1.85, 0.06, '#8c3527', { at: [x, r, z], rot: [i * 45, 0, 0] });
}

/** Wheels and couplings under a car that starts at `z`. */
export function carWheels(b: GeometryBuilder, x: number, z: number, length: number): void {
  b.transform.makeTranslation(x, 0, z);
  for (const k of [1, 1.9, length - 1.9, length - 1]) for (const s of [-1, 1]) wheel(b, s * 1.32, 0.38, k);
  for (const k of [-0.2, length + 0.2]) b.box(0.2, 0.16, 0.6, IRON, { at: [0, 0.75, k] });
  b.transform.identity();
}

/** Pump that lifts water for the engines. Its wheel turns apart: see Town. */
export function windmill(b: GeometryBuilder, x: number, z: number): void {
  b.transform.makeTranslation(x, 0, z);
  const top = 7.6;
  const lean = Math.atan2(0.9 - 0.28, top) * D;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      b.box(0.14, top + 0.1, 0.14, '#7d5a39', {
        at: [sx * 0.6, top / 2, sz * 0.6],
        rot: [sz * -lean, 0, sx * lean],
      });
  for (let i = 1; i < 5; i++) {
    const w = 1.8 - (i * 1.24) / 5;
    for (const s of [-1, 1]) {
      b.box(w, 0.08, 0.06, '#8a6641', { at: [0, (i * top) / 5, (s * w) / 2] });
      b.box(0.06, 0.08, w, '#8a6641', { at: [(s * w) / 2, (i * top) / 5, 0] });
    }
  }
  b.box(0.9, 0.1, 0.9, '#6c4e31', { at: [0, top, 0] });
  b.box(0.12, 0.12, 1.7, IRON, { at: [0, top + 0.4, 0.4] });
  b.box(0.04, 0.8, 0.9, '#a5432c', { at: [0, top + 0.4, 1.5] });
  b.transform.identity();
}

export function windmillWheel(): GeometryBuilder {
  const b = new GeometryBuilder();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    b.box(0.26, 1, 0.03, i % 2 ? '#cfc6b2' : '#b9ae97', {
      at: [Math.sin(a) * 0.95, Math.cos(a) * 0.95, 0],
      rot: [0, 24, -a * D],
    });
  }
  b.add(new THREE.TorusGeometry(1.1, 0.025, 4, 24), IRON);
  b.cylinder(0.12, 0.12, 0.16, 10, IRON, { rot: [90, 0, 0] });
  return b;
}

/** Closed tomb of stone, with a slab for a lid. */
export function tomb(b: GeometryBuilder, at: readonly number[], turn: number): void {
  b.transform.makeRotationY(turn / D).setPosition(at[0]!, at[1]!, at[2]!);
  b.box(1.3, 0.16, 2.4, '#6d747c', { at: [0, 0.08, 0] });
  b.box(1.02, 0.66, 2.1, '#8b9096', { at: [0, 0.46, 0], vary: 0.06 });
  for (const s of [-1, 1])
    for (const k of [-0.7, 0, 0.7]) b.box(0.04, 0.44, 0.5, '#7a8087', { at: [s * 0.52, 0.46, k] });
  b.box(1.24, 0.14, 2.32, '#9a9a98', { at: [0, 0.86, 0], vary: 0.05 });
  b.box(0.1, 0.03, 1.2, '#6d747c', { at: [0, 0.94, 0] });
  b.box(0.5, 0.03, 0.1, '#6d747c', { at: [0, 0.94, -0.3] });
  b.transform.identity();
}

/** Whether a point is on or under something of the map. */
export const taken = (map: OutlawMap, x: number, z: number, margin: number) =>
  map.solids.some(
    (s) =>
      x > s.min[0] - margin &&
      x < s.max[0] + margin &&
      z > s.min[2] - margin &&
      z < s.max[2] + margin &&
      s.min[1] < 0.3 &&
      s.max[1] < 25,
  );
