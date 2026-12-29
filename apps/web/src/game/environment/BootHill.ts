import * as THREE from 'three';
import { deform, GeometryBuilder, loft } from '../assets/GeometryBuilder.ts';
import { paintedMaterial } from '../assets/materials.ts';
import { Arena, sequence } from './Arena.ts';
import * as props from './props.ts';

const D = Math.PI / 180;
const STONES = ['#8b9096', '#777d86', '#9a9a98', '#6d747c'];

function at(b: GeometryBuilder, x: number, z: number, turn: number, tilt = 0): void {
  b.transform.makeRotationFromEuler(new THREE.Euler(tilt * D, turn * D, tilt * 0.7 * D)).setPosition(x, 0, z);
}

/** Headstone or wooden cross at the end of a mound of earth. */
export function grave(
  b: GeometryBuilder,
  x: number,
  z: number,
  turn: number,
  kind: number,
  tilt: number,
): void {
  at(b, x, z, turn, tilt);
  const stone = STONES[kind % STONES.length]!;
  if (kind % 3 === 0) {
    b.box(0.13, 1.25, 0.09, '#6a5442', { at: [0, 0.55, 0], vary: 0.15 });
    b.box(0.74, 0.13, 0.08, '#745d49', { at: [0, 0.86, 0.01], rot: [0, 0, 3], vary: 0.15 });
  } else if (kind % 3 === 1) {
    b.box(0.68, 0.72, 0.16, stone, { at: [0, 0.32, 0], vary: 0.08 });
    b.cylinder(0.34, 0.34, 0.16, 14, stone, { at: [0, 0.68, 0], rot: [90, 0, 0], vary: 0.08 });
    for (let i = 0; i < 3; i++)
      b.box(0.4 - i * 0.07, 0.03, 0.01, '#4b5057', { at: [0, 0.68 - i * 0.12, 0.086] });
  } else {
    b.box(0.82, 0.18, 0.4, stone, { at: [0, 0.08, 0] });
    b.box(0.5, 0.95, 0.26, stone, { at: [0, 0.62, 0], vary: 0.06 });
    b.add(new THREE.ConeGeometry(0.36, 0.42, 4), stone, {
      at: [0, 1.28, 0],
      rot: [0, 45, 0],
      scale: [1, 1, 0.55],
    });
  }
  const mound = new THREE.SphereGeometry(1, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  b.add(mound, '#4d4237', { at: [0, -0.03, 1.15], scale: [0.5, 0.24, 1.05], faceVary: 0.12 });
  b.transform.identity();
}

export function deadTree(b: GeometryBuilder, x: number, z: number, seed: number, size: number): void {
  const rnd = sequence(seed);
  const branch = (
    from: THREE.Vector3,
    direction: THREE.Vector3,
    length: number,
    radius: number,
    depth: number,
  ) => {
    const to = from.clone().addScaledVector(direction, length);
    const middle = from.clone().add(to).multiplyScalar(0.5);
    const e = new THREE.Euler().setFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction),
    );
    b.cylinder(radius * 0.62, radius, length * 1.04, 6, '#4a403b', {
      at: [middle.x, middle.y, middle.z],
      rot: [e.x / D, e.y / D, e.z / D],
      faceVary: 0.12,
    });
    if (depth === 0) return;
    for (let i = 0; i < (depth > 2 ? 3 : 2); i++) {
      const next = direction
        .clone()
        .add(new THREE.Vector3(rnd() - 0.5, rnd() * 0.45 - 0.05, rnd() - 0.5).multiplyScalar(1.7))
        .normalize();
      branch(to, next, length * (0.62 + rnd() * 0.2), radius * 0.6, depth - 1);
    }
  };
  branch(
    new THREE.Vector3(x, -0.1, z),
    new THREE.Vector3(rnd() * 0.2 - 0.1, 1, rnd() * 0.2 - 0.1).normalize(),
    1.9 * size,
    0.24 * size,
    4,
  );
}

function ironFence(b: GeometryBuilder, x: number, from: number, to: number): void {
  for (let z = from; z <= to; z += 0.36) {
    b.box(0.03, 1.15, 0.03, '#23262b', { at: [x, 0.58, z] });
    b.add(new THREE.ConeGeometry(0.04, 0.14, 4), '#23262b', { at: [x, 1.22, z] });
  }
  for (const y of [0.25, 0.98]) b.box(0.035, 0.05, to - from, '#2b2e34', { at: [x, y, (from + to) / 2] });
  for (let z = from; z <= to; z += 5.4) b.box(0.36, 1.5, 0.36, '#6a6e74', { at: [x, 0.75, z], vary: 0.08 });
}

/** The cemetery above town, under a full moon. */
export class BootHill extends Arena {
  readonly arenaId = 'boothill';
  #lanterns: THREE.Mesh[] = [];
  #crows: { mesh: THREE.Mesh; radius: number; speed: number; phase: number }[] = [];

  constructor() {
    super({
      sky: {
        horizon: '#5d7391',
        middle: '#2c3f5f',
        zenith: '#0d1730',
        glow: '#9fc0e8',
        clouds: 0.35,
        stars: 1,
      },
      air: '#7f92b4',
      sun: { direction: [0.8, 0.6, 0], color: '#bcd3f5', intensity: 3.6 },
      fill: { sky: '#7d97c4', ground: '#5b564f', intensity: 2.1 },
      fog: { near: 26, far: 170 },
      ground: { packed: '#7c7468', street: '#8b8171', sand: '#636457', ruts: false },
    });
    this.name = 'arena-boothill';
    const near = new GeometryBuilder();
    const rnd = sequence(31);
    for (const side of [-1, 1]) {
      for (let row = 0; row < 5; row++) {
        for (let i = 0; i < 17; i++) {
          if (rnd() < 0.24) continue;
          const x = side * (6.4 + row * 3.1 + rnd() * 0.5);
          const z = -34 + i * 4.2 + rnd() * 1.1;
          grave(
            near,
            x,
            z,
            side > 0 ? -90 + rnd() * 12 : 90 - rnd() * 12,
            Math.floor(rnd() * 12),
            rnd() * 14 - 7,
          );
        }
      }
    }
    ironFence(near, -5.1, -34, -9);
    ironFence(near, -5.1, 8, 34);
    ironFence(near, 5.1, -34, -12);
    ironFence(near, 5.1, 11, 34);
    // An open grave, waiting for whoever loses.
    near.box(1.25, 0.02, 2.5, '#0c0a09', { at: [-3.9, 0.022, 1.2], rot: [0, 8, 0] });
    near.add(new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), '#594b3c', {
      at: [-5.4, -0.04, 1.2],
      scale: [0.7, 0.62, 1.5],
      faceVary: 0.14,
    });
    near.box(0.05, 1.25, 0.05, '#7c5c3c', { at: [-5.2, 0.95, 0.6], rot: [12, 0, -14] });
    near.box(0.24, 0.32, 0.03, '#3c4046', { at: [-5.05, 0.38, 0.72], rot: [12, 0, -14] });
    for (const [x, z, seed, size] of [
      [-7.8, -13, 5, 1.5],
      [8.6, 6.5, 17, 1.35],
      [7.4, -22, 29, 1.7],
      [-9.5, 20, 41, 1.6],
      [15, 25, 53, 1.8],
      [-17, -2, 67, 2],
      [19, -9, 71, 1.7],
    ] as const) {
      deadTree(near, x, z, seed, size);
    }
    props.church(near, [-11, 0, -46], 14);
    props.wagon(near, [6.8, 0, 20.5], 18, false);
    for (const [x, z] of [
      [5.4, -2.4],
      [-5.3, -8.2],
      [5.3, 10.3],
    ] as const) {
      near.cylinder(0.04, 0.05, 1.9, 6, '#2b2624', { at: [x, 0.95, z] });
      near.box(0.4, 0.04, 0.04, '#2b2624', { at: [x - Math.sign(x) * 0.18, 1.86, z] });
      const lantern = new GeometryBuilder();
      props.lantern(lantern, [0, 0, 0]);
      const mesh = new THREE.Mesh(
        lantern.build(),
        new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      );
      mesh.position.set(x - Math.sign(x) * 0.34, 1.55, z);
      this.add(mesh);
      this.#lanterns.push(mesh);
    }
    this.addPainted(near, true);

    const far = new GeometryBuilder();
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
      far.add(hill, '#39455a', { at: [x, 0, z], faceVary: 0.06 });
    }
    this.addPainted(far, false);
    this.addGrass(0.7);

    const crow = new GeometryBuilder();
    crow.add(new THREE.SphereGeometry(0.1, 6, 4), '#101114', { scale: [0.7, 0.6, 1.7] });
    for (const s of [-1, 1])
      crow.box(0.5, 0.015, 0.16, '#15161a', { at: [s * 0.27, 0.03, 0], rot: [0, s * 12, s * 14] });
    const geometry = crow.build();
    for (let i = 0; i < 5; i++) {
      const mesh = new THREE.Mesh(geometry, paintedMaterial);
      this.add(mesh);
      this.#crows.push({ mesh, radius: 9 + i * 3.5, speed: 0.24 + i * 0.03, phase: i * 1.9 });
    }
    this.own();
  }

  override update(dt: number): void {
    super.update(dt);
    const t = this.time;
    for (const [i, lantern] of this.#lanterns.entries())
      lantern.rotation.z = Math.sin(t * 1.7 + i * 2) * 0.09;
    for (const c of this.#crows) {
      const a = t * c.speed + c.phase;
      c.mesh.position.set(Math.sin(a) * c.radius, 9 + Math.sin(t + c.phase), -12 + Math.cos(a) * c.radius);
      c.mesh.rotation.set(0, a + Math.PI / 2, Math.sin(t * 7 + c.phase) * 0.25);
    }
  }
}
