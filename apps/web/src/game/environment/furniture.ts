import * as THREE from 'three';
import type { GeometryBuilder } from '../assets/GeometryBuilder.ts';

/**
 * What fills the houses. Every piece stands at the origin with its back to -Z, in the same chunky
 * style as the people: thick boards, round corners and few, large details. `i` varies the colours.
 */
type Maker = (b: GeometryBuilder, i: number) => void;

const OAK = '#8a5a34';
const DARK = '#5f3d22';
const WALNUT = '#6d4024';
const BRASS = '#d9a94a';
const CREAM = '#ead9b4';
const VELVETS = ['#a3352c', '#3d6b57', '#3f5d86', '#8a5a9a'] as const;
const pick = <T>(list: readonly T[], i: number): T => list[i % list.length]!;

const ball = (
  b: GeometryBuilder,
  r: number,
  color: string,
  at: [number, number, number],
  scale = [1, 1, 1],
) =>
  b.add(new THREE.SphereGeometry(r, 12, 8), color, {
    at,
    scale: scale as [number, number, number],
    smooth: 0.8,
  });

/** Four short legs, wider at the top. */
function legs(b: GeometryBuilder, w: number, d: number, h: number, color: string): void {
  for (const x of [-1, 1])
    for (const z of [-1, 1]) b.cylinder(0.045, 0.03, h, 7, color, { at: [x * w, h / 2, z * d] });
}

function book(b: GeometryBuilder, x: number, y: number, z: number, n: number): number {
  const w = 0.045 + (n % 3) * 0.012;
  const h = 0.24 + (n % 4) * 0.025;
  b.box(
    w,
    h,
    0.18,
    pick(['#8f2f26', '#37584d', '#c29a4a', '#3c4f74', '#6d4024', '#b9b09a'], n * 5 + (n >> 2)),
    {
      at: [x + w / 2, y + h / 2, z],
      rot: [0, 0, n % 9 === 4 ? 9 : 0],
    },
  );
  return w + 0.006;
}

function seat(b: GeometryBuilder, w: number, color: string): void {
  const cloth = new THREE.Color(color);
  const light = cloth.clone().multiplyScalar(1.22);
  b.box(w, 0.12, 0.68, WALNUT, { at: [0, 0.2, 0.02] });
  legs(b, w / 2 - 0.08, 0.27, 0.15, DARK);
  const n = Math.max(1, Math.round(w / 0.75));
  const inner = w - 0.28;
  for (let k = 0; k < n; k++) {
    const x = -inner / 2 + ((k + 0.5) * inner) / n;
    b.add(new THREE.CapsuleGeometry(0.095, inner / n - 0.18, 4, 10), light, {
      at: [x, 0.35, 0.08],
      rot: [0, 0, 90],
      scale: [1, 1, 3.1],
      smooth: 0.9,
    });
    b.add(new THREE.CapsuleGeometry(0.1, inner / n - 0.18, 4, 10), color, {
      at: [x, 0.62, -0.26],
      rot: [0, 0, 90],
      scale: [2.4, 1, 1],
      smooth: 0.9,
    });
    b.cylinder(0.022, 0.022, 0.02, 8, BRASS, { at: [x, 0.64, -0.155], rot: [90, 0, 0] });
  }
  for (const s of [-1, 1]) {
    b.box(0.14, 0.36, 0.66, color, { at: [s * (w / 2 - 0.07), 0.38, 0.02] });
    b.cylinder(0.095, 0.095, 0.7, 12, light, {
      at: [s * (w / 2 - 0.07), 0.57, 0.02],
      rot: [90, 0, 0],
      smooth: 0.8,
    });
    b.cylinder(0.05, 0.05, 0.02, 10, BRASS, { at: [s * (w / 2 - 0.07), 0.57, 0.38], rot: [90, 0, 0] });
  }
  b.box(w - 0.1, 0.06, 0.1, WALNUT, { at: [0, 0.84, -0.3] });
}

function drawers(b: GeometryBuilder, w: number, d: number, rows: number, top: number, foot: number): void {
  const h = (top - foot) / rows;
  for (let r = 0; r < rows; r++) {
    b.box(w - 0.1, h - 0.03, 0.04, '#9a6a3f', { at: [0, foot + (r + 0.5) * h, d / 2], vary: 0.06 });
    for (const s of w > 0.6 ? [-1, 1] : [0])
      ball(b, 0.024, BRASS, [s * w * 0.25, foot + (r + 0.5) * h, d / 2 + 0.035]);
  }
}

const bottle = (b: GeometryBuilder, x: number, y: number, z: number, color: string) => {
  b.cylinder(0.04, 0.045, 0.17, 9, color, { at: [x, y + 0.085, z] });
  b.cylinder(0.014, 0.034, 0.06, 9, color, { at: [x, y + 0.2, z] });
  b.cylinder(0.018, 0.018, 0.05, 8, '#c9a878', { at: [x, y + 0.25, z] });
};

function log(
  b: GeometryBuilder,
  length: number,
  at: [number, number, number],
  rot: [number, number, number],
): void {
  b.cylinder(0.07, 0.08, length, 8, '#5b3d28', { at, rot, vary: 0.15 });
}

function gunShape(b: GeometryBuilder, x: number, y: number): void {
  b.box(0.05, 0.42, 0.05, '#8d5a34', { at: [x, y + 0.2, 0.06], rot: [0, 0, 3] });
  b.box(0.045, 0.22, 0.055, '#54585c', { at: [x - 0.01, y + 0.5, 0.06] });
  b.cylinder(0.018, 0.022, 0.72, 8, '#3f4347', { at: [x - 0.012, y + 0.94, 0.06] });
}

export const furniture = {
  wardrobe(b, i) {
    b.box(1.1, 1.8, 0.56, WALNUT, { at: [0, 1.02, -0.01] });
    b.box(1.18, 0.12, 0.62, DARK, { at: [0, 1.96, 0] });
    b.box(0.7, 0.1, 0.5, WALNUT, { at: [0, 2.04, 0] });
    b.box(1.14, 0.14, 0.6, DARK, { at: [0, 0.14, 0] });
    for (const s of [-1, 1]) {
      b.box(0.49, 1.6, 0.04, pick(['#8f5c35', '#7d5a3d', '#7a4a33'], i), { at: [s * 0.265, 1.05, 0.28] });
      b.box(0.33, 0.66, 0.02, DARK, { at: [s * 0.265, 1.42, 0.305] });
      b.box(0.33, 0.56, 0.02, DARK, { at: [s * 0.265, 0.68, 0.305] });
      ball(b, 0.03, BRASS, [s * 0.06, 1.05, 0.325]);
    }
  },
  dresser(b, i) {
    b.box(1.06, 0.74, 0.46, OAK, { at: [0, 0.47, 0] });
    b.box(1.14, 0.06, 0.52, DARK, { at: [0, 0.87, 0] });
    legs(b, 0.47, 0.18, 0.12, DARK);
    drawers(b, 1.04, 0.46, 3, 0.82, 0.12);
    // An oval mirror between two posts.
    for (const s of [-1, 1]) {
      b.box(0.05, 0.62, 0.05, DARK, { at: [s * 0.36, 1.2, -0.16] });
      ball(b, 0.04, BRASS, [s * 0.36, 1.54, -0.16]);
    }
    b.cylinder(0.32, 0.32, 0.04, 20, WALNUT, { at: [0, 1.26, -0.16], rot: [80, 0, 0], scale: [1, 1, 1.1] });
    b.cylinder(0.27, 0.27, 0.05, 20, '#b9d3d6', {
      at: [0, 1.26, -0.15],
      rot: [80, 0, 0],
      scale: [1, 1, 1.1],
    });
    if (i % 2) {
      b.cylinder(0.11, 0.08, 0.1, 12, CREAM, { at: [-0.3, 0.95, 0.06] });
      bottle(b, 0.36, 0.9, 0.05, '#6d9a8a');
    } else book(b, 0.2, 0.9, 0.05, i);
  },
  sofa: (b, i) => seat(b, 1.7, pick(VELVETS, i)),
  armchair: (b, i) => seat(b, 0.8, pick(VELVETS, i + 1)),
  nightstand(b, i) {
    b.box(0.42, 0.42, 0.36, OAK, { at: [0, 0.35, 0] });
    b.box(0.48, 0.05, 0.42, DARK, { at: [0, 0.58, 0] });
    legs(b, 0.17, 0.14, 0.14, DARK);
    drawers(b, 0.42, 0.36, 2, 0.55, 0.15);
    // Oil lamp
    b.cylinder(0.05, 0.075, 0.09, 10, BRASS, { at: [0, 0.65, 0] });
    b.cylinder(0.035, 0.06, 0.18, 10, i % 2 ? '#ffdf9a' : '#ffd27a', { at: [0, 0.78, 0] });
  },
  bookcase(b, i) {
    b.box(1.1, 2, 0.05, DARK, { at: [0, 1, -0.15] });
    for (const s of [-1, 1]) b.box(0.07, 2, 0.35, WALNUT, { at: [s * 0.52, 1, 0] });
    b.box(1.18, 0.09, 0.4, WALNUT, { at: [0, 2, 0] });
    for (const [row, y] of [0.08, 0.52, 0.96, 1.4].entries()) {
      b.box(1, 0.05, 0.33, OAK, { at: [0, y, 0] });
      let x = -0.47;
      for (let n = 0; x < 0.36; n++) {
        if ((n + row * 3 + i) % 11 === 9) {
          x += 0.11;
          continue;
        }
        x += book(b, x, y + 0.025, 0, n + row * 7 + i);
      }
    }
    ball(b, 0.1, '#5f86a0', [0.38, 1.54, 0.02]);
  },
  gunrack(b) {
    b.box(1.5, 1.86, 0.05, DARK, { at: [0, 0.95, -0.14] });
    b.box(1.5, 0.32, 0.34, WALNUT, { at: [0, 0.18, 0] });
    b.box(1.56, 0.08, 0.38, OAK, { at: [0, 1.88, 0] });
    b.box(1.5, 0.08, 0.16, OAK, { at: [0, 1.15, -0.04] });
    for (const s of [-1, 1]) b.box(0.07, 1.86, 0.34, WALNUT, { at: [s * 0.72, 0.94, 0] });
    for (const x of [-0.48, -0.16, 0.16, 0.48]) gunShape(b, x, 0.36);
    for (const s of [-1, 1]) ball(b, 0.026, BRASS, [s * 0.3, 0.2, 0.19]);
  },
  bathtub(b) {
    const tub = new THREE.CylinderGeometry(0.42, 0.33, 0.5, 20, 1, true);
    b.add(tub, '#b9763f', { at: [0, 0.35, 0], scale: [1, 1, 1.85], smooth: 0.8 });
    b.add(new THREE.CylinderGeometry(0.33, 0.33, 0.04, 20), '#8a5630', {
      at: [0, 0.12, 0],
      scale: [1, 1, 1.85],
    });
    b.add(new THREE.TorusGeometry(0.42, 0.035, 7, 22), '#d8955a', {
      at: [0, 0.6, 0],
      rot: [90, 0, 0],
      scale: [1, 1.85, 1],
      smooth: 0.8,
    });
    b.add(new THREE.CylinderGeometry(0.39, 0.39, 0.02, 20), '#cfe4e6', {
      at: [0, 0.5, 0],
      scale: [1, 1, 1.85],
    });
    for (const [x, z, r] of [
      [0.1, 0.3, 0.1],
      [-0.12, 0.42, 0.08],
      [0.02, 0.5, 0.07],
      [0.16, 0.12, 0.06],
    ] as const)
      ball(b, r, '#f7f7f2', [x, 0.52, z]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) ball(b, 0.06, BRASS, [x * 0.24, 0.07, z * 0.5]);
  },
  poker(b, i) {
    b.cylinder(0.64, 0.64, 0.07, 18, WALNUT, { at: [0, 0.76, 0] });
    b.cylinder(0.56, 0.56, 0.02, 18, '#3c7a55', { at: [0, 0.802, 0] });
    b.cylinder(0.09, 0.13, 0.62, 10, DARK, { at: [0, 0.42, 0] });
    for (const a of [0, 90]) b.box(0.9, 0.1, 0.12, DARK, { at: [0, 0.08, 0], rot: [0, a + 45, 0] });
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + i;
      const [s, c] = [Math.sin(a), Math.cos(a)];
      for (let n = 0; n < 4; n++)
        b.box(0.065, 0.004, 0.095, n % 2 ? '#fbf4e2' : '#f0e4c8', {
          at: [s * 0.4 + c * (n - 1.5) * 0.05, 0.816 + n * 0.002, c * 0.4 - s * (n - 1.5) * 0.05],
          rot: [0, (a * 180) / Math.PI + (n - 1.5) * 12, 0],
        });
      for (let n = 0; n < 5; n++)
        b.cylinder(0.026, 0.026, 0.012, 10, pick(['#b8372c', '#f0e4c8', '#2f3b52'], n + k), {
          at: [Math.sin(a + 0.5) * 0.36, 0.82 + n * 0.013, Math.cos(a + 0.5) * 0.36],
        });
    }
    bottle(b, 0.08, 0.812, 0.05, '#7d4a22');
    b.cylinder(0.03, 0.025, 0.06, 9, '#d9c08a', { at: [-0.08, 0.84, -0.06] });
  },
  sacks(b) {
    for (const [x, y, z, r, s] of [
      [-0.22, 0.19, 0.02, 10, 1],
      [0.23, 0.19, -0.04, -8, 0.96],
      [0.02, 0.46, -0.02, 24, 0.86],
    ] as const) {
      b.add(new THREE.CapsuleGeometry(0.17 * s, 0.2 * s, 5, 12), '#c8ab78', {
        at: [x, y, z],
        rot: [90, r, 0],
        scale: [1.25, 1, 1],
        smooth: 0.8,
        vary: 0.08,
      });
      b.cylinder(0.05, 0.03, 0.08, 8, '#a5854f', {
        at: [x + (r / 100) * 0.4, y, z + 0.3 * s],
        rot: [90, 0, 0],
      });
    }
  },
  cupboard(b, i) {
    b.box(1.5, 0.86, 0.5, '#7d9184', { at: [0, 0.45, 0] });
    b.box(1.56, 0.06, 0.54, OAK, { at: [0, 0.9, 0] });
    for (const s of [-1, 0, 1]) {
      b.box(0.44, 0.7, 0.03, '#93a898', { at: [s * 0.49, 0.46, 0.255] });
      ball(b, 0.024, BRASS, [s * 0.49 + 0.16, 0.5, 0.285]);
    }
    b.box(1.5, 1.05, 0.04, '#6a7d71', { at: [0, 1.45, -0.22] });
    for (const s of [-1, 1]) b.box(0.05, 1.05, 0.28, '#7d9184', { at: [s * 0.725, 1.45, -0.1] });
    b.box(1.58, 0.08, 0.34, OAK, { at: [0, 1.98, -0.09] });
    for (const [row, y] of [1.28, 1.63].entries()) {
      b.box(1.42, 0.04, 0.26, OAK, { at: [0, y, -0.1] });
      for (let n = 0; n < 5; n++) {
        const x = -0.56 + n * 0.28;
        if ((n + row + i) % 3 === 0)
          bottle(b, x, y + 0.02, -0.08, pick(['#7d4a22', '#5a7a4c', '#9a3a2c'], n));
        else if ((n + row) % 3 === 1)
          b.cylinder(0.1, 0.1, 0.015, 14, CREAM, { at: [x, y + 0.13, -0.16], rot: [78, 0, 0] });
        else b.cylinder(0.055, 0.045, 0.1, 10, '#c98a5a', { at: [x, y + 0.07, -0.08] });
      }
    }
    // Coffee pot and a pan
    b.cylinder(0.06, 0.1, 0.22, 12, '#5f8ab0', { at: [-0.46, 1.04, 0.05] });
    b.cylinder(0.02, 0.05, 0.05, 10, '#4a6f92', { at: [-0.46, 1.17, 0.05] });
    b.cylinder(0.14, 0.11, 0.05, 14, '#3a3d40', { at: [0.4, 0.955, 0.05] });
    b.box(0.03, 0.02, 0.2, '#3a3d40', { at: [0.4, 0.97, 0.24] });
  },
  clock(b) {
    b.box(0.5, 0.34, 0.34, WALNUT, { at: [0, 0.17, 0] });
    b.box(0.36, 1.1, 0.26, OAK, { at: [0, 0.88, 0] });
    b.box(0.22, 0.86, 0.02, '#2e211a', { at: [0, 0.88, 0.135] });
    b.box(0.5, 0.5, 0.33, WALNUT, { at: [0, 1.66, 0] });
    b.box(0.58, 0.08, 0.38, DARK, { at: [0, 1.94, 0] });
    b.cylinder(0.19, 0.19, 0.03, 20, BRASS, { at: [0, 1.66, 0.17], rot: [90, 0, 0] });
    b.cylinder(0.165, 0.165, 0.035, 20, '#f6ecd2', { at: [0, 1.66, 0.175], rot: [90, 0, 0] });
    b.box(0.018, 0.12, 0.01, '#2e211a', { at: [0, 1.71, 0.197] });
    b.box(0.09, 0.018, 0.01, '#2e211a', { at: [0.04, 1.66, 0.197] });
    b.box(0.015, 0.5, 0.01, BRASS, { at: [0.02, 0.98, 0.15], rot: [0, 0, 3] });
    b.cylinder(0.06, 0.06, 0.015, 14, BRASS, { at: [0.035, 0.72, 0.153], rot: [90, 0, 0] });
  },
  anvil(b) {
    b.cylinder(0.24, 0.27, 0.44, 12, '#6b4a2f', { at: [0, 0.22, 0], vary: 0.1 });
    b.box(0.34, 0.08, 0.26, '#4a4f54', { at: [0, 0.48, 0] });
    b.box(0.2, 0.12, 0.17, '#4a4f54', { at: [0, 0.57, 0] });
    b.box(0.42, 0.14, 0.22, '#5d646a', { at: [0.03, 0.7, 0] });
    b.cylinder(0.015, 0.09, 0.26, 12, '#5d646a', { at: [-0.3, 0.72, 0], rot: [0, 0, 90] });
    b.box(0.1, 0.09, 0.16, '#3d4246', { at: [0.1, 0.82, 0.03], rot: [0, 20, 0] });
    b.cylinder(0.018, 0.022, 0.34, 7, OAK, { at: [0.06, 0.82, 0.2], rot: [90, 0, -20] });
  },
  chest(b) {
    b.box(0.88, 0.34, 0.52, '#7a4a2a', { at: [0, 0.18, 0] });
    b.add(new THREE.CylinderGeometry(0.27, 0.27, 0.88, 14, 1, false, 0, Math.PI), '#8d5a34', {
      at: [0, 0.35, 0],
      rot: [0, 0, 90],
      scale: [0.85, 1, 1],
    });
    for (const x of [-0.34, 0, 0.34]) {
      b.box(0.08, 0.36, 0.55, '#4a4f54', { at: [x, 0.18, 0] });
      b.add(new THREE.CylinderGeometry(0.285, 0.285, 0.08, 14, 1, false, 0, Math.PI), '#4a4f54', {
        at: [x, 0.35, 0],
        rot: [0, 0, 90],
        scale: [0.86, 1, 1],
      });
    }
    b.box(0.13, 0.16, 0.04, BRASS, { at: [0, 0.34, 0.285] });
    ball(b, 0.02, '#2e211a', [0, 0.33, 0.305]);
  },
  bunk(b, i) {
    for (const x of [-1, 1])
      for (const z of [-1, 1]) b.box(0.1, 1.78, 0.1, DARK, { at: [x * 0.47, 0.89, z * 0.99] });
    for (const [k, y] of [0.36, 1.2].entries()) {
      b.box(0.98, 0.12, 2, OAK, { at: [0, y, 0] });
      b.box(0.88, 0.14, 1.9, CREAM, { at: [0, y + 0.12, 0] });
      b.box(0.94, 0.1, 1.2, pick(['#a3352c', '#3f5d86', '#5a7a4c'], i + k), { at: [0, y + 0.17, 0.35] });
      b.box(0.95, 0.105, 0.14, CREAM, { at: [0, y + 0.17, -0.18] });
      b.add(new THREE.CapsuleGeometry(0.1, 0.4, 4, 10), '#f4ead0', {
        at: [0, y + 0.23, -0.74],
        rot: [0, 0, 90],
        scale: [0.8, 1, 1.5],
        smooth: 0.8,
      });
    }
    for (const y of [0.4, 0.75, 1.1]) b.box(0.05, 0.05, 0.4, OAK, { at: [0.52, y, 0.72] });
    for (const z of [0.53, 0.91]) b.box(0.05, 1.3, 0.05, OAK, { at: [0.52, 0.68, z] });
  },
  lectern(b) {
    b.box(0.5, 0.1, 0.44, DARK, { at: [0, 0.05, 0] });
    b.box(0.2, 0.86, 0.2, WALNUT, { at: [0, 0.5, 0] });
    b.box(0.6, 0.05, 0.48, OAK, { at: [0, 1, 0], rot: [18, 0, 0] });
    for (const s of [-1, 1])
      b.box(0.22, 0.03, 0.32, '#f6ecd2', { at: [s * 0.112, 1.05, 0], rot: [18, 0, s * 5] });
    b.box(0.02, 0.035, 0.32, '#a3352c', { at: [0, 1.055, 0], rot: [18, 0, 0] });
  },
  workbench(b) {
    b.box(1.9, 0.11, 0.75, OAK, { at: [0, 0.85, 0], vary: 0.05 });
    for (const x of [-1, 1])
      for (const z of [-1, 1]) b.box(0.13, 0.8, 0.13, DARK, { at: [x * 0.82, 0.4, z * 0.26] });
    b.box(1.7, 0.06, 0.56, '#7a4f2e', { at: [0, 0.25, 0] });
    b.box(0.34, 0.24, 0.3, '#8b6238', { at: [-0.5, 0.4, 0] });
    b.cylinder(0.12, 0.1, 0.24, 12, '#6f7a80', { at: [0.4, 0.4, 0.05] });
    // Vice, hammer, saw and a board
    b.box(0.2, 0.12, 0.16, '#4a4f54', { at: [-0.7, 0.96, 0.22] });
    b.box(0.2, 0.14, 0.05, '#5d646a', { at: [-0.7, 0.98, 0.36] });
    b.cylinder(0.02, 0.02, 0.36, 7, '#c99a5e', { at: [0.05, 0.93, 0.14], rot: [90, 0, 65] });
    b.box(0.08, 0.07, 0.16, '#4a4f54', { at: [-0.12, 0.945, 0.07], rot: [0, -25, 0] });
    b.box(0.5, 0.012, 0.11, '#9aa3a8', { at: [0.5, 0.92, 0.1], rot: [0, 12, 0] });
    b.box(0.13, 0.03, 0.15, WALNUT, { at: [0.8, 0.925, 0.03], rot: [0, 12, 0] });
    b.box(1.1, 0.035, 0.16, '#c39a66', { at: [0.1, 0.925, -0.2], rot: [0, -3, 0] });
  },
  stool(b, i) {
    b.cylinder(0.19, 0.19, 0.07, 14, pick(['#a3352c', WALNUT], i), { at: [0, 0.68, 0] });
    b.cylinder(0.2, 0.2, 0.025, 14, BRASS, { at: [0, 0.65, 0] });
    b.cylinder(0.035, 0.045, 0.6, 9, DARK, { at: [0, 0.34, 0] });
    b.cylinder(0.12, 0.17, 0.07, 12, DARK, { at: [0, 0.035, 0] });
    b.add(new THREE.TorusGeometry(0.13, 0.014, 5, 16), BRASS, { at: [0, 0.26, 0], rot: [90, 0, 0] });
  },
  plant(b, i) {
    b.cylinder(0.19, 0.14, 0.3, 12, '#b5653f', { at: [0, 0.15, 0] });
    b.cylinder(0.21, 0.21, 0.06, 12, '#c97a50', { at: [0, 0.3, 0] });
    b.cylinder(0.17, 0.17, 0.02, 12, '#4a3527', { at: [0, 0.325, 0] });
    for (let k = 0; k < 11; k++) {
      const lean = 18 + (k % 3) * 22;
      const a = k * 137 + i * 20;
      const blade = new THREE.ConeGeometry(0.055, 0.62 - (k % 3) * 0.1, 5);
      blade.translate(0, 0.3, 0);
      blade.applyMatrix4(new THREE.Matrix4().makeRotationX((lean * Math.PI) / 180));
      b.add(blade, k % 2 ? '#5d8a4c' : '#74a35c', { at: [0, 0.3, 0], rot: [0, a, 0], scale: [1, 1, 1] });
    }
  },
  candles(b) {
    b.cylinder(0.05, 0.12, 0.05, 12, BRASS, { at: [0, 0.025, 0] });
    b.cylinder(0.018, 0.025, 0.34, 8, BRASS, { at: [0, 0.2, 0] });
    b.box(0.32, 0.025, 0.03, BRASS, { at: [0, 0.34, 0] });
    for (const [x, h] of [
      [-0.15, 0.13],
      [0, 0.2],
      [0.15, 0.1],
    ] as const) {
      b.cylinder(0.035, 0.02, 0.03, 9, BRASS, { at: [x, 0.36, 0] });
      b.cylinder(0.022, 0.024, h, 8, '#fff4dc', { at: [x, 0.37 + h / 2, 0] });
      b.cylinder(0.001, 0.014, 0.055, 6, '#ffc24a', { at: [x, 0.4 + h, 0] });
    }
  },
  gold(b, i) {
    const bar = (x: number, y: number, z: number, r: number) =>
      b.add(new THREE.CylinderGeometry(0.07, 0.1, 0.09, 4), '#eebc3f', {
        at: [x, y, z],
        rot: [0, 45 + r, 0],
        scale: [1.7, 1, 0.8],
        vary: 0.08,
      });
    for (const x of [-0.13, 0.13]) for (const z of [-0.09, 0.09]) bar(x, 0.045, z, 0);
    bar(0, 0.135, 0, 0);
    // A bag of coins
    b.add(new THREE.SphereGeometry(0.13, 12, 9), '#c8ab78', {
      at: [0.36, 0.11, 0.08],
      scale: [1, 0.95, 1],
      smooth: 0.8,
    });
    b.cylinder(0.07, 0.035, 0.08, 9, '#b8975f', { at: [0.36, 0.26, 0.08] });
    b.add(new THREE.TorusGeometry(0.045, 0.014, 5, 10), '#a3352c', {
      at: [0.36, 0.23, 0.08],
      rot: [90, 0, 0],
    });
    for (let k = 0; k < 9; k++)
      b.cylinder(0.03, 0.03, 0.01, 9, '#f4cd5e', {
        at: [0.3 + Math.sin(k * 2.4 + i) * 0.17, 0.01 + (k % 3) * 0.008, 0.2 + Math.cos(k * 2.4) * 0.09],
        rot: [(k % 3) * 8, 0, (k % 2) * 9],
      });
  },
  rug(b, i) {
    const [a, c, d] = pick(
      [
        ['#a3352c', '#e2bd72', '#2f4a5a'],
        ['#2f5f63', '#e8cf9c', '#b5472f'],
        ['#7a3a2a', '#d9a94a', '#ead9b4'],
      ] as const,
      i,
    );
    const lay = (w: number, l: number, y: number, color: string) =>
      b.box(w, 0.008, l, color, { at: [0, y, 0] });
    lay(2.2, 1.5, 0.006, a);
    lay(2, 1.3, 0.009, c);
    lay(1.86, 1.16, 0.012, d);
    lay(1.72, 1.02, 0.015, a);
    for (const x of [-0.54, 0, 0.54]) {
      b.box(0.42, 0.008, 0.42, c, { at: [x, 0.018, 0], rot: [0, 45, 0] });
      b.box(0.26, 0.008, 0.26, d, { at: [x, 0.021, 0], rot: [0, 45, 0] });
    }
    for (const s of [-1, 1])
      for (let k = 0; k < 12; k++)
        b.box(0.09, 0.006, 0.035, CREAM, { at: [s * 1.14, 0.005, -0.69 + k * 0.125], vary: 0.1 });
  },
  painting(b, i) {
    b.box(0.92, 0.66, 0.05, BRASS, { at: [0, 0, 0] });
    b.box(0.8, 0.54, 0.055, '#a8772e', { at: [0, 0, 0.002] });
    const sky = pick(['#f0b878', '#a9cdd4', '#d98a72'], i);
    b.box(0.74, 0.48, 0.06, sky, { at: [0, 0, 0.004] });
    // Mesas under a low sun
    b.cylinder(0.07, 0.07, 0.004, 16, '#fff0c0', { at: [0.18, 0.08, 0.035], rot: [90, 0, 0] });
    b.box(0.3, 0.17, 0.004, '#a9583a', { at: [-0.18, -0.05, 0.036] });
    b.box(0.2, 0.11, 0.004, '#bf6d44', { at: [0.2, -0.08, 0.037] });
    b.box(0.74, 0.14, 0.004, '#d9a066', { at: [0, -0.17, 0.038] });
    b.box(0.03, 0.16, 0.004, '#4f6b3c', { at: [0.02, -0.08, 0.04] });
    b.box(0.1, 0.03, 0.004, '#4f6b3c', { at: [0.02, -0.07, 0.041] });
  },
  poster(b, i) {
    b.box(0.46, 0.64, 0.012, '#e6cf9c', { at: [0, 0, 0], rot: [0, 0, ((i * 7) % 5) - 2] });
    b.box(0.34, 0.07, 0.006, '#4a2a1c', { at: [0, 0.23, 0.008] });
    b.box(0.28, 0.25, 0.006, '#cbb078', { at: [0, 0.03, 0.008] });
    // A face that nobody would recognize
    b.box(0.12, 0.13, 0.006, '#7a5238', { at: [0, 0, 0.012] });
    b.box(0.22, 0.025, 0.006, '#4a2a1c', { at: [0, 0.07, 0.015] });
    b.box(0.12, 0.06, 0.006, '#4a2a1c', { at: [0, 0.105, 0.015] });
    b.box(0.13, 0.05, 0.006, '#a3352c', { at: [0, -0.045, 0.015] });
    b.box(0.3, 0.05, 0.006, '#4a2a1c', { at: [0, -0.17, 0.008] });
    b.box(0.2, 0.035, 0.006, '#4a2a1c', { at: [0, -0.25, 0.008] });
    b.cylinder(0.014, 0.014, 0.02, 7, '#54585c', { at: [0, 0.3, 0.01], rot: [90, 0, 0] });
  },
  trophy(b) {
    b.cylinder(0.24, 0.24, 0.05, 6, WALNUT, { at: [0, 0, 0.01], rot: [90, 0, 0], scale: [1, 1, 1.25] });
    skullShape(b, 0, 0.02, 0.1);
  },
  wheel(b) {
    b.add(new THREE.TorusGeometry(0.5, 0.05, 7, 22), OAK, { at: [0, 0.54, 0.08], rot: [-8, 0, 0] });
    b.add(new THREE.TorusGeometry(0.545, 0.018, 5, 22), '#54585c', { at: [0, 0.54, 0.08], rot: [-8, 0, 0] });
    for (let k = 0; k < 5; k++)
      b.box(0.045, 0.98, 0.04, '#9a6a3f', { at: [0, 0.54, 0.08], rot: [-8, 0, k * 36] });
    b.cylinder(0.1, 0.1, 0.12, 12, DARK, { at: [0, 0.54, 0.08], rot: [82, 0, 0] });
  },
  skull(b) {
    skullShape(b, 0.11, 0, 0);
    for (let k = 0; k < 4; k++)
      b.add(new THREE.TorusGeometry(0.19 - k * 0.015, 0.018, 5, 10, Math.PI), '#efe4cb', {
        at: [0, 0.0, -0.42 - k * 0.16],
      });
  },
  campfire(b) {
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      ball(
        b,
        0.13,
        k % 2 ? '#8b8a86' : '#77736c',
        [Math.sin(a) * 0.5, 0.06, Math.cos(a) * 0.5],
        [1, 0.75, 1],
      );
    }
    for (let k = 0; k < 4; k++) log(b, 0.66, [0, 0.15, 0], [68, k * 45 + 10, 0]);
    for (let k = 0; k < 6; k++)
      b.cylinder(
        0.001,
        0.09 - (k % 3) * 0.015,
        0.4 - (k % 3) * 0.08,
        6,
        pick(['#ff8a2a', '#ffb93c', '#ffe08a'], k),
        {
          at: [Math.sin(k * 2.1) * 0.1, 0.3, Math.cos(k * 2.1) * 0.1],
          rot: [Math.cos(k) * 10, 0, Math.sin(k) * 10],
        },
      );
    // A pot on a tripod
    for (const a of [0, 120, 240])
      b.cylinder(0.02, 0.025, 1.25, 6, '#4a3527', {
        at: [Math.sin((a * Math.PI) / 180) * 0.27, 0.58, Math.cos((a * Math.PI) / 180) * 0.27],
        rot: [-25 * Math.cos((a * Math.PI) / 180), 0, 25 * Math.sin((a * Math.PI) / 180)],
      });
    b.add(new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, Math.PI * 0.4, Math.PI * 0.6), '#2f3235', {
      at: [0, 0.76, 0],
    });
    b.cylinder(0.16, 0.16, 0.03, 12, '#45494d', { at: [0, 0.72, 0] });
  },
} as const satisfies Record<string, Maker>;

/** Skull of a cow, seen from the front. */
function skullShape(b: GeometryBuilder, y: number, dy: number, z: number): void {
  const bone = '#f0e6cf';
  ball(b, 0.12, bone, [0, y + dy + 0.06, z], [1.05, 1, 0.8]);
  b.cylinder(0.105, 0.055, 0.28, 9, bone, {
    at: [0, y + dy - 0.1, z + 0.04],
    rot: [-14, 0, 0],
    scale: [1, 1, 0.75],
  });
  for (const s of [-1, 1]) {
    ball(b, 0.034, '#3a2a20', [s * 0.066, y + dy + 0.03, z + 0.085]);
    ball(b, 0.012, '#3a2a20', [s * 0.022, y + dy - 0.21, z + 0.1]);
    b.cylinder(0.035, 0.05, 0.2, 9, '#d9c39a', { at: [s * 0.19, y + dy + 0.12, z], rot: [0, 0, s * -78] });
    b.cylinder(0.004, 0.036, 0.24, 9, '#8a6a48', { at: [s * 0.33, y + dy + 0.23, z], rot: [0, 0, s * -28] });
  }
}

export type FurnitureKind = keyof typeof furniture;
export const isFurniture = (kind: string): kind is FurnitureKind => kind in furniture;
