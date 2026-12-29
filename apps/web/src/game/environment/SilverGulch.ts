import * as THREE from 'three';
import { GeometryBuilder } from '../assets/GeometryBuilder.ts';
import { paintedMaterial } from '../assets/materials.ts';
import { Arena, createSign, sequence } from './Arena.ts';
import { addBuilding, type BuildingSpec } from './buildings.ts';
import * as props from './props.ts';

const TIMBER = '#7d5a39';

const OFFICES: BuildingSpec[] = [
  {
    side: 'left',
    z: 15,
    width: 9,
    depth: 8,
    height: 4.6,
    parapet: 'stepped',
    wall: '#8a7258',
    trim: '#d6c39a',
    sign: 'ASSAY OFFICE',
    stories: 1,
    porch: true,
    door: 'bars',
  },
  {
    side: 'right',
    z: -17,
    width: 10,
    depth: 8,
    height: 4.8,
    parapet: 'peaked',
    wall: '#7b3b2c',
    trim: '#d8c08d',
    sign: 'POWDER',
    stories: 1,
    porch: false,
    door: 'barn',
  },
];

/** Timbered mouth of the mine, facing the street from the left. */
function mineEntrance(b: GeometryBuilder, x: number, z: number): void {
  props.rock(b, [x - 4.6, 1.2, z], 6.2, 40);
  props.rock(b, [x - 3.4, 0.4, z - 6.4], 4.4, 160);
  props.rock(b, [x - 3.6, 0.4, z + 6.2], 4.1, 260);
  b.box(0.1, 3, 2.9, '#0b0807', { at: [x + 1.35, 1.5, z] });
  for (const [dx, scale] of [
    [1.5, 1],
    [1.95, 1.06],
  ] as const) {
    for (const s of [-1, 1]) {
      b.box(0.3, 3.1 * scale, 0.3, TIMBER, {
        at: [x + dx, 1.5, z + s * 1.5 * scale],
        rot: [s * -4, 0, 0],
        vary: 0.1,
      });
    }
    b.box(0.34, 0.34, 3.9 * scale, '#8a6440', { at: [x + dx, 3.1 * scale, z], vary: 0.08 });
  }
  for (const s of [-1, 1]) props.lantern(b, [x + 2.2, 2.5, z + s * 1.15]);
}

export function rails(
  b: GeometryBuilder,
  from: readonly [number, number],
  to: readonly [number, number],
): void {
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(dx, dz);
  b.transform.makeRotationY(Math.atan2(dx, dz)).setPosition(from[0], 0, from[1]);
  for (let i = 0; i < length / 0.75; i++) {
    b.box(1.35, 0.07, 0.2, '#5d452f', { at: [0, 0.03, i * 0.75], rot: [0, (i * 37) % 7, 0], vary: 0.18 });
  }
  for (const s of [-1, 1]) b.box(0.06, 0.09, length, '#77706a', { at: [s * 0.42, 0.11, length / 2] });
  b.transform.identity();
}

export function oreCart(b: GeometryBuilder): void {
  b.box(0.95, 0.62, 1.35, '#5a5450', { at: [0, 0.68, 0], faceVary: 0.08 });
  b.box(1.03, 0.08, 1.43, '#3b3734', { at: [0, 0.98, 0] });
  b.box(0.7, 0.12, 1.2, '#3b3734', { at: [0, 0.34, 0] });
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      b.cylinder(0.17, 0.17, 0.07, 10, '#2c2927', { at: [x * 0.42, 0.3, z * 0.42], rot: [0, 0, 90] });
    }
  }
  const rnd = sequence(9);
  for (let i = 0; i < 16; i++) {
    b.add(new THREE.IcosahedronGeometry(0.12 + rnd() * 0.1, 0), i % 3 ? '#8d8a88' : '#dfe4ea', {
      at: [rnd() * 0.7 - 0.35, 1.02 + rnd() * 0.12, rnd() * 1.1 - 0.55],
      faceVary: 0.12,
    });
  }
}

/** Headframe with its wheel, over the main shaft. */
export function headframe(b: GeometryBuilder, x: number, z: number, lowest = 0): void {
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.box(0.34, 12.4, 0.34, TIMBER, { at: [x + sx * 1.9, 6, z + sz * 1.9], rot: [sz * -8, 0, sx * 8] });
    }
  }
  for (let i = lowest; i < 5; i++) {
    const w = 5.2 - i * 0.62;
    for (const s of [-1, 1]) {
      b.box(w, 0.2, 0.2, '#8a6641', { at: [x, 1.2 + i * 2.3, z + (s * w) / 2] });
      b.box(0.2, 0.2, w, '#8a6641', { at: [x + (s * w) / 2, 1.2 + i * 2.3, z] });
    }
  }
  b.box(3, 0.25, 3, '#6c4e31', { at: [x, 12.1, z] });
  b.box(0.05, 11, 0.05, '#2d2826', { at: [x, 6.5, z] });
}

export function tent(b: GeometryBuilder, x: number, z: number, turn: number, color: string): void {
  b.transform.makeRotationY((turn * Math.PI) / 180).setPosition(x, 0, z);
  b.add(new THREE.CylinderGeometry(1.75, 1.75, 3.6, 3), color, {
    at: [0, 0.85, 0],
    rot: [90, 180, 0],
    scale: [1, 1, 1],
    faceVary: 0.05,
  });
  b.box(0.75, 1.5, 0.05, '#2a201a', { at: [0, 0.72, 1.79] });
  for (const s of [-1, 1]) b.cylinder(0.04, 0.05, 2.9, 5, '#5e452e', { at: [0, 1.4, s * 1.85] });
  b.transform.identity();
}

/** Silver mine at the bottom of a canyon, at the hour when the sun reaches the floor. */
export class SilverGulch extends Arena {
  readonly arenaId = 'silvergulch';
  #wheel = new THREE.Group();
  #cart: THREE.Mesh;

  constructor() {
    super({
      sky: {
        horizon: '#f2dcc0',
        middle: '#9ec6d2',
        zenith: '#2c78b0',
        glow: '#fff0c8',
        clouds: 0.55,
        stars: 0,
      },
      air: '#ffffff',
      sun: { direction: [0.5, 0.86, 0], color: '#fff0d6', intensity: 3.9 },
      fill: { sky: '#cfe3ec', ground: '#c98a62', intensity: 1.75 },
      fog: { near: 60, far: 330 },
      ground: { packed: '#b98b69', street: '#c79a75', sand: '#b87a55', ruts: true },
    });
    this.name = 'arena-silvergulch';
    const near = new GeometryBuilder();
    for (const spec of OFFICES) this.add(createSign(addBuilding(near, spec).sign));
    mineEntrance(near, -10.5, -1);
    rails(near, [-9, -1], [-6.3, -1]);
    rails(near, [-6.4, -30], [-6.4, 34]);
    headframe(near, 18, 6);
    props.waterTower(near, [13, 0, -4.5]);
    for (const [x, z, turn, color] of [
      [10.5, 14, -70, '#d8cbb0'],
      [11.5, 20.5, -100, '#c9b894'],
      [10.2, 27, -80, '#d3c4a4'],
      [-12, -19, 80, '#cdbd9c'],
      [-11, -26, 100, '#d8cbb0'],
    ] as const) {
      tent(near, x, z, turn, color);
    }
    for (const [x, z, turn, size] of [
      [5.6, 3.6, 10, 0.8],
      [5.7, 4.6, 40, 0.65],
      [5.65, 3.9, 25, 0.5],
      [-8.4, 3.4, 15, 0.9],
      [6.2, -8.4, -8, 1],
      [6.3, -9.6, 20, 0.8],
      [-8, -11, 30, 0.9],
    ] as const) {
      props.crate(near, [x, size === 0.5 ? 0.82 : 0, z], turn, size);
    }
    for (const [x, z] of [
      [5.7, -6.2],
      [6.3, -5.6],
      [6.1, 9.6],
      [-8.6, 5],
      [-8.1, -5.6],
    ] as const) {
      props.barrel(near, [x, 0, z], x * 40, 0.95);
    }
    props.wagon(near, [7.2, 0, 24], 12, false);
    props.horse(near, [6.6, 0, 18.4], 170, '#4b3527', '#1c1511');
    props.fence(near, [9.4, 0, -2], [9.4, 0, 9.5]);
    const rnd = sequence(12);
    for (let i = 0; i < 44; i++) {
      const side = i % 2 ? 1 : -1;
      const z = -62 + rnd() * 124;
      const x = side * (13 + rnd() * 16);
      // The mine and the headframe keep their surroundings clear.
      if (Math.abs(z) < 12) continue;
      if (i % 4) props.rock(near, [x, 0, z], 0.7 + rnd() * 2.1, rnd() * 360);
      else props.saguaro(near, [x, 0, z], rnd() * 360, 0.8 + rnd() * 0.5);
    }
    this.addPainted(near, true);

    // Canyon walls, close on both sides and open along the street.
    const far = new GeometryBuilder();
    let seed = 3;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const z = -98 + i * 28;
        const distance = 47 + Math.abs(z) * 0.07 + (i % 3) * 5;
        props.mesa(far, [side * distance, -2, z], 21 + (i % 3) * 3, 22 + ((i * 7) % 5) * 4, seed++);
      }
    }
    props.mesa(far, [-24, -2, -190], 34, 40, 21);
    props.mesa(far, [40, -2, 200], 38, 46, 22);
    this.addPainted(far, false);

    const wheel = new GeometryBuilder();
    wheel.add(new THREE.TorusGeometry(1.25, 0.1, 6, 22), '#4a4440');
    for (let i = 0; i < 4; i++) wheel.box(0.09, 2.45, 0.09, '#4a4440', { rot: [0, 0, i * 45] });
    this.#wheel.add(new THREE.Mesh(wheel.build(), paintedMaterial));
    this.#wheel.position.set(18, 13.5, 6);
    this.add(this.#wheel);
    const cart = new GeometryBuilder();
    oreCart(cart);
    this.#cart = new THREE.Mesh(cart.build(), paintedMaterial);
    this.#cart.castShadow = true;
    const parked = new THREE.Mesh(this.#cart.geometry, paintedMaterial);
    parked.castShadow = true;
    parked.position.set(-7.7, 0, -1);
    parked.rotation.y = Math.PI / 2;
    this.add(this.#cart, parked);
    this.addGrass(0.35);
    this.own();
  }

  override update(dt: number): void {
    super.update(dt);
    this.#wheel.rotation.z += dt * 0.5;
    // Rolls away behind one duelist and comes back, without ever crossing the line of fire.
    this.#cart.position.set(-6.4, 0, 21 + Math.sin(this.time * 0.16) * 9);
  }
}
