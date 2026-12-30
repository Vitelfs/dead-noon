import * as THREE from 'three';
import { deform, GeometryBuilder, loft } from '../assets/GeometryBuilder.ts';

type At = readonly [x: number, y: number, z: number];
const place = (b: GeometryBuilder, [x, y, z]: At, turn: number, scale = 1) =>
  b.transform
    .makeRotationY((turn * Math.PI) / 180)
    .scale(new THREE.Vector3(scale, scale, scale))
    .setPosition(x, y, z);

export function barrel(b: GeometryBuilder, at: At, turn = 0, scale = 1): void {
  place(b, at, turn, scale);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 360;
    const r = (a * Math.PI) / 180;
    for (const [y, tilt] of [
      [0.24, 7],
      [0.7, -7],
    ] as const) {
      b.box(0.165, 0.48, 0.03, '#8a5a34', {
        at: [Math.sin(r) * 0.3, y, Math.cos(r) * 0.3],
        rot: [tilt, a, 0],
        vary: 0.12,
      });
    }
  }
  b.cylinder(0.28, 0.28, 0.03, 12, '#6f4526', { at: [0, 0.9, 0] });
  for (const [y, r] of [
    [0.13, 0.305],
    [0.4, 0.34],
    [0.55, 0.34],
    [0.82, 0.305],
  ] as const) {
    b.add(new THREE.CylinderGeometry(r, r, 0.045, 14, 1, true), '#3d3936', { at: [0, y, 0] });
  }
  b.transform.identity();
}

/** A barrel that says what is inside: red hoops, a mark on every side and a wick on the lid. */
export function keg(b: GeometryBuilder, at: At, turn = 0, scale = 1): void {
  barrel(b, at, turn, scale);
  place(b, at, turn, scale);
  b.add(new THREE.CylinderGeometry(0.352, 0.352, 0.27, 16, 1, true), '#b52a1b', { at: [0, 0.475, 0] });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.26;
    const [x, z] = [Math.sin(a) * 0.355, Math.cos(a) * 0.355];
    for (const r of [45, -45])
      b.box(0.05, 0.24, 0.012, '#f0dfb4', { at: [x, 0.475, z], rot: [0, (a * 180) / Math.PI, r] });
  }
  b.cylinder(0.05, 0.05, 0.05, 8, '#2d2826', { at: [0, 0.93, 0] });
  b.cylinder(0.012, 0.012, 0.16, 5, '#d8ceb4', { at: [0.02, 1, 0], rot: [0, 0, -18] });
  b.transform.identity();
}

export function crate(b: GeometryBuilder, at: At, turn = 0, size = 0.8): void {
  place(b, at, turn, size);
  b.box(0.94, 0.94, 0.94, '#8b6238', { at: [0, 0.5, 0] });
  for (let i = 0; i < 4; i++) {
    const y = 0.14 + i * 0.24;
    b.box(1, 0.21, 0.98, '#a87a48', { at: [0, y, 0], vary: 0.1 });
    b.box(0.98, 0.21, 1, '#a87a48', { at: [0, y, 0], vary: 0.1 });
  }
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) b.box(0.13, 1.02, 0.13, '#6d4727', { at: [x * 0.46, 0.51, z * 0.46] });
  }
  for (let i = 0; i < 4; i++) b.box(0.23, 0.05, 1, '#9c6f40', { at: [-0.375 + i * 0.25, 1, 0], vary: 0.1 });
  b.transform.identity();
}

export function hitchingPost(b: GeometryBuilder, at: At, turn = 0): void {
  place(b, at, turn);
  for (const x of [-1.2, 1.2]) b.cylinder(0.07, 0.085, 1.1, 6, '#76512f', { at: [x, 0.55, 0], vary: 0.1 });
  b.cylinder(0.055, 0.055, 2.9, 6, '#86603a', { at: [0, 0.98, 0], rot: [0, 0, 90] });
  b.add(new THREE.TorusGeometry(0.075, 0.018, 5, 10), '#c9ab77', { at: [0.5, 0.98, 0], rot: [0, 90, 0] });
  b.box(0.025, 0.55, 0.025, '#c9ab77', { at: [0.5, 0.68, 0.05], rot: [4, 0, 6] });
  b.transform.identity();
}

export function trough(b: GeometryBuilder, at: At, turn = 0): void {
  place(b, at, turn);
  for (const s of [-1, 1]) {
    b.box(2, 0.5, 0.06, '#7b5735', { at: [0, 0.42, s * 0.3], rot: [s * 12, 0, 0], vary: 0.1 });
    b.box(0.06, 0.48, 0.58, '#6d4b2c', { at: [s * 0.98, 0.42, 0] });
    b.box(0.12, 0.34, 0.7, '#5a3d25', { at: [s * 0.7, 0.12, 0] });
  }
  b.box(1.9, 0.02, 0.6, '#5f8f95', { at: [0, 0.56, 0] });
  b.transform.identity();
}

function wheel(b: GeometryBuilder, at: At, r: number): void {
  b.add(new THREE.TorusGeometry(r, 0.045, 5, 18), '#5e3d22', { at, rot: [0, 90, 0] });
  b.cylinder(0.09, 0.09, 0.2, 8, '#4a3020', { at, rot: [0, 0, 90] });
  for (let i = 0; i < 5; i++) b.box(0.04, r * 2, 0.05, '#7d5631', { at, rot: [i * 36, 0, 0] });
}

export function wagon(b: GeometryBuilder, at: At, turn = 0, covered = true): void {
  place(b, at, turn);
  for (let i = 0; i < 6; i++) {
    b.box(0.27, 0.07, 3.3, '#8d6339', { at: [-0.7 + i * 0.28, 0.85, 0], vary: 0.1 });
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      b.box(0.06, 0.2, 3.3, '#7a4f2e', {
        at: [s * 0.86, 1.0 + i * 0.22, 0],
        rot: [0, 0, s * -7],
        vary: 0.12,
      });
    }
    b.box(1.75, 0.6, 0.06, '#7a4f2e', { at: [0, 1.2, s * 1.65] });
    wheel(b, [s * 1.02, 0.62, -1.05], 0.6);
    wheel(b, [s * 1.02, 0.5, 1.15], 0.48);
  }
  for (const z of [-1.05, 1.15]) b.box(2, 0.1, 0.1, '#54371f', { at: [0, z < 0 ? 0.62 : 0.5, z] });
  b.box(0.1, 0.1, 2.3, '#6b4727', { at: [0, 0.4, 2.8], rot: [8, 0, 0] });
  if (covered) {
    const canvas = new THREE.CylinderGeometry(0.98, 0.98, 3.4, 12, 5, true, 0, Math.PI);
    canvas.rotateX(Math.PI / 2).rotateZ(Math.PI);
    deform(canvas, (p) => {
      p.multiplyScalar(1 + Math.cos(p.z * 5.5) * 0.025);
      p.y = Math.abs(p.y) * 1.18;
    });
    b.add(canvas, '#dfcfa8', { at: [0, 1.5, 0], faceVary: 0.05 });
    const inner = new THREE.CylinderGeometry(0.95, 0.95, 3.36, 12, 1, true, 0, Math.PI);
    inner.rotateX(Math.PI / 2).rotateZ(Math.PI);
    b.add(
      deform(inner, (p) => void (p.y = Math.abs(p.y) * 1.16)),
      '#8f7e5d',
      { at: [0, 1.48, 0], scale: [-1, 1, 1] },
    );
  } else {
    for (let i = 0; i < 7; i++) {
      b.add(new THREE.DodecahedronGeometry(0.42), '#cda451', {
        at: [((i * 37) % 10) / 10 - 0.45, 1.45 + (i % 3) * 0.16, -1.2 + i * 0.4],
        scale: [1, 0.7, 1],
        rot: [i * 40, i * 70, 0],
        faceVary: 0.12,
      });
    }
  }
  b.transform.identity();
}

export function saguaro(b: GeometryBuilder, at: At, turn = 0, scale = 1): void {
  place(b, at, turn, scale);
  const green = '#5d7a45';
  const column = (x: number, y0: number, y1: number, r: number) =>
    b.add(
      deform(
        loft(
          [
            { y: y0, x, rx: r * 0.86, rz: r * 0.86 },
            { y: y0 + (y1 - y0) * 0.45, x, rx: r, rz: r },
            { y: y1 - r * 0.7, x, rx: r * 0.92, rz: r * 0.92 },
            { y: y1, x, rx: r * 0.35, rz: r * 0.35 },
          ],
          14,
        ),
        (p) => {
          const a = Math.round(((Math.atan2(p.x - x, p.z) + Math.PI) / (Math.PI * 2)) * 14);
          if (a % 2) p.set(x + (p.x - x) * 0.8, p.y, p.z * 0.8);
        },
      ),
      green,
      { faceVary: 0.05 },
    );
  column(0, -0.1, 3.4, 0.27);
  for (const [s, y, top] of [
    [-1, 1.35, 2.75],
    [1, 1.75, 2.5],
  ] as const) {
    b.cylinder(0.15, 0.15, 0.62, 8, green, { at: [s * 0.42, y, 0], rot: [0, 0, 90] });
    b.add(new THREE.SphereGeometry(0.17, 8, 6), green, { at: [s * 0.74, y, 0] });
    column(s * 0.74, y, top, 0.17);
  }
  b.transform.identity();
}

export function rock(
  b: GeometryBuilder,
  at: At,
  size: number,
  turn = 0,
  colors = ['#b9865c', '#96643f'],
): void {
  place(b, at, turn, size);
  const g = new THREE.IcosahedronGeometry(1, 1);
  deform(g, (p) => {
    const n = Math.sin(p.x * 3.1 + turn) * Math.cos(p.z * 2.7 + turn) * 0.18;
    p.multiplyScalar(1 + n);
    p.y = Math.max(-0.2, p.y * 0.68);
  });
  b.add(g, (p) => (p.y > at[1] + size * 0.25 ? colors[0]! : colors[1]!), { faceVary: 0.08 });
  b.transform.identity();
}

export function telegraphPole(b: GeometryBuilder, at: At): void {
  place(b, at, 0);
  b.cylinder(0.085, 0.13, 7.4, 7, '#5f4229', { at: [0, 3.7, 0] });
  for (const y of [6.7, 6.1]) {
    b.box(1.7, 0.11, 0.11, '#6d4c2f', { at: [0, y, 0] });
    for (const x of [-0.75, -0.4, 0.4, 0.75]) {
      b.cylinder(0.03, 0.045, 0.13, 6, '#7fa39a', { at: [x, y + 0.12, 0] });
    }
  }
  b.transform.identity();
}

export function fence(b: GeometryBuilder, from: At, to: At): void {
  const length = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const angle = (Math.atan2(to[0] - from[0], to[2] - from[2]) * 180) / Math.PI;
  place(b, from, angle);
  const posts = Math.round(length / 2.2);
  for (let i = 0; i <= posts; i++) {
    b.cylinder(0.075, 0.09, 1.4, 6, '#75522f', {
      at: [0, 0.65, (i / posts) * length],
      rot: [i % 3, 0, 2 - (i % 5)],
      vary: 0.12,
    });
  }
  for (const y of [0.45, 0.8, 1.15]) {
    for (let i = 0; i < posts; i++) {
      b.box(0.06, 0.12, length / posts + 0.1, '#8b653d', {
        at: [0.03, y, ((i + 0.5) / posts) * length],
        rot: [i % 2 ? 1.2 : -1, 0, 0],
        vary: 0.12,
      });
    }
  }
  b.transform.identity();
}

export function waterTower(b: GeometryBuilder, at: At): void {
  place(b, at, 20);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      b.box(0.2, 6.2, 0.2, '#6a4a2d', { at: [x * 1.25, 3.05, z * 1.25], rot: [z * -3.5, 0, x * 3.5] });
    }
  }
  for (const y of [1.8, 4]) {
    for (const s of [-1, 1]) {
      b.box(2.8, 0.13, 0.13, '#76532f', { at: [0, y, s * 1.35] });
      b.box(0.13, 0.13, 2.8, '#76532f', { at: [s * 1.35, y, 0] });
      b.box(3.4, 0.1, 0.1, '#76532f', { at: [0, y + 1.1, s * 1.3], rot: [0, 0, s * 38] });
    }
  }
  b.box(3.5, 0.2, 3.5, '#6f4c2c', { at: [0, 6.2, 0] });
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    b.box(0.52, 2.7, 0.09, '#97683d', {
      at: [Math.sin(a) * 1.6, 7.6, Math.cos(a) * 1.6],
      rot: [0, (a * 180) / Math.PI, 0],
      vary: 0.12,
    });
  }
  for (const y of [6.7, 7.6, 8.5])
    b.add(new THREE.CylinderGeometry(1.67, 1.67, 0.09, 20, 1, true), '#3f3a36', { at: [0, y, 0] });
  b.add(new THREE.ConeGeometry(2.05, 1.15, 12), '#6d4630', { at: [0, 9.5, 0], faceVary: 0.08 });
  b.cylinder(0.09, 0.09, 1.7, 7, '#3f3a36', { at: [0, 5.5, 1.75], rot: [38, 0, 0] });
  b.transform.identity();
}

export function church(b: GeometryBuilder, at: At, turn: number): void {
  place(b, at, turn);
  const white = '#ddd2ba';
  b.box(7, 5, 11, '#a99e88', { at: [0, 2.5, -5.6] });
  for (let i = 0; i < 24; i++) b.box(0.28, 5, 0.1, white, { at: [-3.36 + i * 0.292, 2.5, 0], vary: 0.06 });
  b.add(new THREE.CylinderGeometry(4.05, 4.05, 11.4, 3), '#6a4a3a', {
    at: [0, 5.7, -5.6],
    rot: [90, 0, 180],
    scale: [1.05, 1, 0.8],
  });
  b.box(2.8, 9.4, 2.8, white, { at: [0, 4.7, -0.6], faceVary: 0.03 });
  for (const y of [5.2, 9.4]) b.box(3.1, 0.22, 3.1, '#b9a988', { at: [0, y, -0.6] });
  b.box(1.4, 1.7, 2.9, '#2a211c', { at: [0, 8.1, -0.6] });
  b.box(2.9, 1.7, 1.4, '#2a211c', { at: [0, 8.1, -0.6] });
  b.add(new THREE.SphereGeometry(0.45, 8, 6), '#b08a3c', { at: [0, 8, 0.7] });
  b.add(new THREE.ConeGeometry(2.15, 4.4, 4), '#5e4537', { at: [0, 11.7, -0.6], rot: [0, 45, 0] });
  b.box(0.12, 1.5, 0.12, '#e9dfc8', { at: [0, 14.5, -0.6] });
  b.box(0.8, 0.12, 0.12, '#e9dfc8', { at: [0, 14.7, -0.6] });
  b.box(1.6, 2.7, 0.12, '#58331f', { at: [0, 1.4, 0.84] });
  b.cylinder(0.65, 0.65, 0.1, 12, '#c98b3e', { at: [0, 6.4, 0.83], rot: [90, 0, 0] });
  b.transform.identity();
}

/** Layered sandstone butte. */
export function mesa(b: GeometryBuilder, at: At, radius: number, height: number, seed: number): void {
  place(b, at, seed * 53);
  const bands = ['#a9583a', '#bf6d44', '#d0895a', '#b2603d', '#c77a4d', '#dc9c69'];
  const profile = [
    [1.55, -0.02],
    [1.3, 0.2],
    [1.06, 0.4],
    [0.98, 0.58],
    [0.95, 0.78],
    [0.9, 0.97],
    [0.8, 1],
  ] as const;
  const g = loft(
    profile.map(([r, y]) => ({ y: y * height, rx: radius * r, rz: radius * r * 0.8 })),
    22,
  );
  deform(g, (p) => {
    const a = Math.atan2(p.x, p.z);
    const n =
      Math.sin(a * 3 + seed) * 0.1 + Math.sin(a * 7 + seed * 2.3) * 0.055 + Math.sin(a * 13 + seed) * 0.03;
    p.x *= 1 + n;
    p.z *= 1 + n;
    if (p.y > height * 0.9) p.y += Math.sin(a * 2 + seed) * height * 0.03;
  });
  b.add(g, (p) => bands[Math.floor((Math.max(0, p.y) / height) * 9) % bands.length]!, { faceVary: 0.05 });
  b.transform.identity();
}

export function horse(b: GeometryBuilder, at: At, turn: number, coat: string, mane: string): void {
  place(b, at, turn);
  // Barrel of the body runs along Z; the loft is built upright and tipped over.
  const body = loft(
    [
      { y: -0.78, rx: 0.12, rz: 0.16, z: 0.02 },
      { y: -0.62, rx: 0.25, rz: 0.3 },
      { y: -0.25, rx: 0.27, rz: 0.29, z: -0.03 },
      { y: 0.2, rx: 0.26, rz: 0.3, z: -0.02 },
      { y: 0.55, rx: 0.23, rz: 0.31 },
      { y: 0.74, rx: 0.13, rz: 0.2, z: 0.04 },
    ],
    12,
  );
  body.rotateX(Math.PI / 2);
  b.add(body, coat, { at: [0, 1.22, 0] });
  const neck = loft(
    [
      { y: 0, rx: 0.15, rz: 0.24 },
      { y: 0.45, rx: 0.1, rz: 0.17 },
      { y: 0.78, rx: 0.085, rz: 0.13 },
    ],
    10,
  );
  b.add(neck, coat, { at: [0, 1.3, 0.52], rot: [40, 0, 0] });
  const head = loft(
    [
      { y: 0, rx: 0.055, rz: 0.07 },
      { y: 0.14, rx: 0.065, rz: 0.075 },
      { y: 0.42, rx: 0.095, rz: 0.125 },
      { y: 0.56, rx: 0.07, rz: 0.09 },
    ],
    10,
  );
  b.add(head, coat, { at: [0, 1.52, 1.36], rot: [-38, 0, 0] });
  for (const s of [-1, 1]) {
    b.add(new THREE.ConeGeometry(0.035, 0.13, 4), coat, {
      at: [s * 0.055, 2.0, 1.0],
      rot: [-10, 0, s * -10],
    });
    b.add(new THREE.SphereGeometry(0.018, 6, 5), '#120d0a', { at: [s * 0.088, 1.84, 1.13] });
    for (const [z, bend] of [
      [0.5, 0],
      [-0.56, 1],
    ] as const) {
      b.cylinder(0.105, 0.062, 0.55, 8, coat, {
        at: [s * 0.15, 0.86, z - bend * 0.02],
        rot: [bend * 6, 0, 0],
      });
      b.cylinder(0.055, 0.042, 0.52, 7, coat, {
        at: [s * 0.15, 0.36, z - bend * 0.06],
        rot: [bend * -4, 0, 0],
      });
      b.cylinder(0.05, 0.068, 0.11, 7, '#2a1d15', { at: [s * 0.15, 0.055, z - bend * 0.05 + 0.02] });
    }
  }
  for (let i = 0; i < 7; i++) {
    b.box(0.045, 0.2, 0.13, mane, {
      at: [0, 1.62 + i * 0.065, 0.55 + i * 0.066],
      rot: [40, 0, i % 2 ? 5 : -5],
      vary: 0.15,
    });
  }
  b.add(new THREE.ConeGeometry(0.095, 0.85, 6), mane, { at: [0, 0.98, -0.86], rot: [170, 0, 0] });
  // Saddle and reins
  b.box(0.6, 0.05, 0.62, '#8f2f22', { at: [0, 1.52, 0] });
  for (const s of [-1, 1]) {
    b.box(0.05, 0.42, 0.6, '#8f2f22', { at: [s * 0.29, 1.32, 0], rot: [0, 0, s * 8] });
    b.box(0.05, 0.5, 0.16, '#5b371f', { at: [s * 0.32, 1.22, 0.02], rot: [0, 0, s * 6] });
  }
  b.box(0.34, 0.09, 0.44, '#5b371f', { at: [0, 1.58, 0] });
  b.box(0.3, 0.16, 0.07, '#5b371f', { at: [0, 1.64, -0.2], rot: [-18, 0, 0] });
  b.box(0.07, 0.15, 0.07, '#5b371f', { at: [0, 1.67, 0.2] });
  b.box(0.17, 0.02, 0.02, '#3a2415', { at: [0, 1.66, 1.27] });
  b.transform.identity();
}

export function lantern(b: GeometryBuilder, at: At): void {
  place(b, at, 0);
  b.box(0.13, 0.2, 0.13, '#ffcf70', { at: [0, 0, 0] });
  b.box(0.17, 0.03, 0.17, '#2d2826', { at: [0, 0.115, 0] });
  b.box(0.17, 0.03, 0.17, '#2d2826', { at: [0, -0.115, 0] });
  b.cylinder(0.01, 0.01, 0.2, 4, '#2d2826', { at: [0, 0.22, 0] });
  b.transform.identity();
}

export function tumbleweedGeometry(): THREE.BufferGeometry {
  const b = new GeometryBuilder();
  for (let i = 0; i < 26; i++) {
    b.add(
      new THREE.TorusGeometry(0.3 + (i % 5) * 0.028, 0.0085, 3, 9, 3.6 + (i % 4) * 0.6),
      i % 3 ? '#a9834e' : '#7f5e36',
      {
        rot: [i * 47, i * 83, i * 29],
        faceVary: 0.15,
      },
    );
  }
  return b.build();
}

export function grassGeometry(): THREE.BufferGeometry {
  const b = new GeometryBuilder();
  for (let i = 0; i < 9; i++) {
    const a = i * 40 + (i % 3) * 13;
    b.add(new THREE.ConeGeometry(0.018, 0.3 + (i % 4) * 0.07, 3), i % 2 ? '#b59a55' : '#8e8a4a', {
      at: [Math.sin(a) * 0.05, 0.15, Math.cos(a) * 0.05],
      rot: [Math.cos(a) * 26, 0, -Math.sin(a) * 26],
      faceVary: 0.12,
    });
  }
  return b.build();
}

function straw(b: GeometryBuilder, w: number, h: number, d: number): void {
  b.box(w, h, d, '#c39b48', { at: [0, h / 2, 0], faceVary: 0.05 });
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    b.box(0.34, 0.025, 0.02, i % 3 ? '#dcb963' : '#a9823a', {
      at: [
        (((i * 37) % 20) / 20 - 0.47) * w,
        (((i * 13) % 17) / 17) * h * 0.9 + 0.04,
        side * (d / 2 + 0.006),
      ],
      rot: [0, 0, ((i * 29) % 40) - 20],
    });
  }
  for (const x of [-0.28, 0.28]) b.box(0.035, h + 0.02, d + 0.02, '#6d5127', { at: [x * w, h / 2, 0] });
}

export function hay(b: GeometryBuilder, at: At, turn = 0, scale = 1): void {
  place(b, at, turn, scale);
  straw(b, 1.5, 0.8, 0.9);
  b.transform.identity();
}

export function table(b: GeometryBuilder, at: At, turn = 0): void {
  place(b, at, turn);
  b.cylinder(0.56, 0.56, 0.055, 14, '#8a5a34', { at: [0, 0.77, 0], vary: 0.06 });
  b.cylinder(0.06, 0.08, 0.72, 8, '#5f3d22', { at: [0, 0.38, 0] });
  for (const r of [0, 90]) b.box(0.72, 0.07, 0.1, '#5f3d22', { at: [0, 0.05, 0], rot: [0, r + 45, 0] });
  // A bottle, two glasses and a hand of cards
  b.cylinder(0.028, 0.034, 0.17, 7, '#4f6b3a', { at: [0.18, 0.88, 0.1] });
  b.cylinder(0.012, 0.016, 0.07, 6, '#4f6b3a', { at: [0.18, 1, 0.1] });
  for (const [x, z] of [
    [-0.2, 0.2],
    [0.05, -0.26],
  ] as const)
    b.cylinder(0.028, 0.022, 0.06, 7, '#d8cfae', { at: [x, 0.83, z] });
  for (let i = 0; i < 4; i++)
    b.box(0.055, 0.003, 0.08, '#efe6cf', {
      at: [-0.22 + i * 0.04, 0.8 + i * 0.002, -0.1],
      rot: [0, i * 14, 0],
    });
  b.transform.identity();
}

export function chair(b: GeometryBuilder, at: At, turn = 0): void {
  place(b, at, turn);
  b.box(0.42, 0.045, 0.42, '#82552f', { at: [0, 0.45, 0] });
  for (const x of [-0.18, 0.18]) {
    b.box(0.04, 0.45, 0.04, '#66421f', { at: [x, 0.22, 0.18] });
    b.box(0.04, 0.98, 0.04, '#66421f', { at: [x, 0.49, -0.18], rot: [-3, 0, 0] });
  }
  for (const y of [0.66, 0.8, 0.92]) b.box(0.36, 0.07, 0.02, '#82552f', { at: [0, y, -0.195] });
  b.transform.identity();
}

export function bed(b: GeometryBuilder, at: At, turn = 0): void {
  place(b, at, turn);
  b.box(1.16, 0.2, 2, '#6b4526', { at: [0, 0.3, 0] });
  b.box(1.08, 0.18, 1.92, '#ddd0ae', { at: [0, 0.46, 0] });
  b.box(1.14, 0.12, 1.25, '#8c3b2c', { at: [0, 0.53, 0.33], faceVary: 0.06 });
  b.box(0.72, 0.12, 0.36, '#eee5cd', { at: [0, 0.59, -0.7] });
  for (const [z, h] of [
    [-1, 1.1],
    [1, 0.72],
  ] as const) {
    b.box(1.18, h * 0.5, 0.05, '#7d5230', { at: [0, h * 0.7, z] });
    for (const x of [-0.56, 0.56]) b.cylinder(0.035, 0.04, h, 6, '#5a3819', { at: [x, h / 2, z] });
  }
  b.transform.identity();
}

export function desk(b: GeometryBuilder, at: At, turn = 0): void {
  place(b, at, turn);
  b.box(1.8, 0.05, 0.85, '#7f5230', { at: [0, 0.8, 0] });
  for (const x of [-0.62, 0.62]) {
    b.box(0.5, 0.74, 0.74, '#6a4325', { at: [x, 0.39, 0] });
    for (const y of [0.18, 0.4, 0.62]) {
      b.box(0.42, 0.18, 0.02, '#875a34', { at: [x, y, 0.38] });
      b.box(0.08, 0.02, 0.02, '#c9a24f', { at: [x, y, 0.4] });
    }
  }
  b.box(0.3, 0.004, 0.22, '#e9dfc3', { at: [0.1, 0.828, 0.05], rot: [0, 12, 0] });
  b.box(0.2, 0.05, 0.28, '#6d2a20', { at: [-0.5, 0.85, -0.1], rot: [0, -8, 0] });
  b.transform.identity();
}

export function shelf(b: GeometryBuilder, at: At, turn = 0): void {
  place(b, at, turn);
  b.box(2, 2.1, 0.04, '#5a3a20', { at: [0, 1.05, -0.2] });
  for (const x of [-0.98, 0.98]) b.box(0.05, 2.1, 0.44, '#6d4727', { at: [x, 1.05, 0] });
  const goods = ['#4f6b3a', '#8c3b2c', '#d8c79a', '#6b4a7a', '#38607a', '#b98a3c'];
  for (const [n, y] of [0.06, 0.6, 1.14, 1.68].entries()) {
    b.box(1.94, 0.04, 0.42, '#7c5230', { at: [0, y, 0] });
    for (let i = 0; i < 9; i++) {
      const color = goods[(i * 5 + n * 3) % goods.length]!;
      const x = -0.84 + i * 0.21;
      if ((i + n) % 3) {
        b.cylinder(0.045, 0.05, 0.22, 7, color, { at: [x, y + 0.13, 0.04] });
        b.cylinder(0.018, 0.02, 0.08, 6, color, { at: [x, y + 0.27, 0.04] });
      } else b.box(0.15, 0.2, 0.2, color, { at: [x, y + 0.12, 0.02], vary: 0.1 });
    }
  }
  b.box(2.06, 0.06, 0.48, '#6d4727', { at: [0, 2.1, 0] });
  b.transform.identity();
}

export function piano(b: GeometryBuilder, at: At, turn = 0): void {
  place(b, at, turn);
  b.box(1.6, 1.24, 0.42, '#4c2c18', { at: [0, 0.64, -0.13] });
  b.box(1.66, 0.05, 0.5, '#5f3a20', { at: [0, 1.28, -0.12] });
  b.box(1.56, 0.12, 0.3, '#4c2c18', { at: [0, 0.68, 0.2] });
  b.box(1.4, 0.02, 0.16, '#efe7d2', { at: [0, 0.75, 0.24] });
  for (let i = 0; i < 24; i++)
    if (![2, 6].includes(i % 7)) b.box(0.026, 0.02, 0.09, '#17110d', { at: [-0.67 + i * 0.058, 0.768, 0.2] });
  for (const x of [-0.72, 0.72]) b.box(0.08, 0.64, 0.08, '#3d2312', { at: [x, 0.32, 0.29] });
  b.box(0.7, 0.3, 0.02, '#7a5132', { at: [0, 1.02, 0.09] });
  b.transform.identity();
}

export function safe(b: GeometryBuilder, at: At, turn = 0): void {
  place(b, at, turn);
  b.box(1, 1.28, 0.82, '#3f4448', { at: [0, 0.7, 0] });
  b.box(0.84, 1.08, 0.03, '#525a5f', { at: [0, 0.72, 0.42] });
  b.add(new THREE.TorusGeometry(0.11, 0.016, 5, 14), '#c9a24f', { at: [0.12, 0.76, 0.46] });
  for (const r of [0, 60, 120])
    b.box(0.24, 0.02, 0.02, '#c9a24f', { at: [0.12, 0.76, 0.46], rot: [0, 0, r] });
  b.cylinder(0.05, 0.05, 0.05, 10, '#c9a24f', { at: [-0.18, 0.76, 0.44], rot: [90, 0, 0] });
  for (const x of [-0.4, 0.4])
    for (const z of [-0.3, 0.3]) b.box(0.12, 0.08, 0.12, '#2a2d30', { at: [x, 0.04, z] });
  b.transform.identity();
}

export function stove(b: GeometryBuilder, at: At, turn = 0, ceiling = 2.2): void {
  place(b, at, turn);
  b.cylinder(0.27, 0.31, 0.7, 10, '#33302e', { at: [0, 0.5, 0] });
  b.cylinder(0.33, 0.33, 0.05, 10, '#45403c', { at: [0, 0.87, 0] });
  b.cylinder(0.08, 0.08, ceiling, 8, '#3a3633', { at: [0, 0.9 + ceiling / 2, -0.08] });
  b.box(0.22, 0.2, 0.03, '#4c4641', { at: [0, 0.48, 0.29] });
  b.box(0.16, 0.03, 0.02, '#ff9a3d', { at: [0, 0.42, 0.31] });
  for (let i = 0; i < 4; i++)
    b.box(0.05, 0.18, 0.05, '#2a2725', { at: [i % 2 ? 0.2 : -0.2, 0.08, i < 2 ? 0.2 : -0.2] });
  b.transform.identity();
}

export function pew(b: GeometryBuilder, at: At, turn = 0): void {
  place(b, at, turn);
  b.box(2.5, 0.05, 0.4, '#7f5531', { at: [0, 0.45, 0.04] });
  b.box(2.5, 0.42, 0.04, '#74502e', { at: [0, 0.69, -0.2], rot: [-5, 0, 0] });
  for (const x of [-1.22, 1.22]) {
    b.box(0.06, 0.62, 0.46, '#5d3c20', { at: [x, 0.31, 0] });
    b.box(0.06, 0.9, 0.08, '#5d3c20', { at: [x, 0.45, -0.2] });
  }
  b.transform.identity();
}

export function well(b: GeometryBuilder, at: At): void {
  place(b, at, 0);
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 14; i++) {
      const a = ((i + (row % 2) / 2) / 14) * 360;
      const r = (a * Math.PI) / 180;
      b.box(0.4, 0.19, 0.22, row % 2 ? '#9a8a74' : '#87775f', {
        at: [Math.sin(r) * 0.82, 0.1 + row * 0.195, Math.cos(r) * 0.82],
        rot: [0, a, 0],
        vary: 0.14,
      });
    }
  }
  b.cylinder(0.72, 0.72, 0.02, 14, '#1d2a2c', { at: [0, 0.4, 0] });
  for (const x of [-0.8, 0.8]) b.box(0.12, 2.2, 0.12, '#6d4727', { at: [x, 1.1, 0] });
  b.cylinder(0.06, 0.06, 1.6, 7, '#8a6038', { at: [0, 1.62, 0], rot: [0, 0, 90] });
  b.box(0.02, 0.6, 0.02, '#c9ab77', { at: [0.1, 1.3, 0] });
  b.cylinder(0.14, 0.11, 0.22, 9, '#7b5735', { at: [0.1, 0.95, 0] });
  for (const s of [-1, 1])
    b.box(2.1, 0.05, 0.85, '#6b4a33', { at: [0, 2.4, s * 0.34], rot: [s * 36, 0, 0], vary: 0.1 });
  b.transform.identity();
}

export function outhouse(b: GeometryBuilder, at: At, turn = 0): void {
  place(b, at, turn);
  for (let i = 0; i < 6; i++) {
    const k = -0.58 + i * 0.232;
    for (const s of [-1, 1]) {
      b.box(0.225, 2.2, 0.05, '#80603f', { at: [k, 1.1, s * 0.67], vary: 0.14 });
      b.box(0.05, 2.2, 0.225, '#80603f', { at: [s * 0.67, 1.1, k], vary: 0.14 });
    }
  }
  b.box(1.2, 0.06, 0.02, '#4e3520', { at: [0, 1.7, 0.71] });
  b.box(1.2, 0.06, 0.02, '#4e3520', { at: [0, 0.4, 0.71] });
  b.add(new THREE.TorusGeometry(0.09, 0.03, 4, 10, Math.PI * 1.2), '#241811', { at: [0, 1.95, 0.7] });
  b.box(1.6, 0.07, 1.6, '#5d4330', { at: [0, 2.35, 0], rot: [8, 0, 0] });
  b.transform.identity();
}

export function coffin(b: GeometryBuilder, at: At, turn = 0): void {
  place(b, at, turn);
  const shape = (w: number, y0: number, y1: number, color: string) =>
    b.add(
      loft(
        [
          { y: -1, rx: w * 0.62, rz: (y1 - y0) / 2, square: 8 },
          { y: -0.45, rx: w, rz: (y1 - y0) / 2, square: 8 },
          { y: 1, rx: w * 0.5, rz: (y1 - y0) / 2, square: 8 },
        ],
        8,
      ),
      color,
      { at: [0, (y0 + y1) / 2, 0], rot: [90, 0, 0] },
    );
  shape(0.4, 0.06, 0.42, '#7a5230');
  shape(0.43, 0.42, 0.5, '#5f3e22');
  b.box(0.05, 0.015, 0.6, '#c9a24f', { at: [0, 0.51, -0.35] });
  b.box(0.26, 0.015, 0.05, '#c9a24f', { at: [0, 0.51, -0.45] });
  b.transform.identity();
}

/** The desert around Dustfall. */
export function landscape(b: GeometryBuilder): void {
  const buttes: [number, number, number, number][] = [
    [-40, -205, 34, 46],
    [36, -230, 26, 60],
    [92, -190, 40, 34],
    [-120, -170, 44, 38],
    [44, 210, 34, 50],
    [-30, 235, 27, 62],
    [-96, 190, 42, 36],
    [120, 165, 44, 40],
    [-190, -40, 48, 52],
    [-205, 60, 40, 40],
    [200, -70, 44, 36],
    [215, 50, 50, 30],
    [170, 0, 20, 24],
  ];
  buttes.forEach(([x, z, r, h], i) => mesa(b, [x, -2, z], r, h, i + 1));
}
