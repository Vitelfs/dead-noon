import { MELEES } from '@dead-noon/game-core';
import type { MeleeId } from '@dead-noon/shared-types';
import * as THREE from 'three';
import { FABRICS } from '../assets/fabrics.ts';
import { type AddOptions, GeometryBuilder, loft } from '../assets/GeometryBuilder.ts';
import { characterMaterial, outlineMaterial } from '../assets/materials.ts';
import type { FlourishPose } from './flourishes.ts';

const STEEL = { roughness: 0.3, metalness: 0.65, tile: FABRICS.metal } satisfies AddOptions;
const WOOD = { roughness: 0.6, metalness: 0, tile: FABRICS.leather, smooth: 0.4 } satisfies AddOptions;
/** Height where a folding blade turns. */
const JOINT = 0.052;
type Outline = readonly (readonly [z: number, y: number])[];

/** A plate cut out of steel. The outline runs up the back and down the edge, which looks to +Z. */
function plate(
  b: GeometryBuilder,
  outline: Outline,
  thickness: number,
  color: string,
  { x = 0, holes = [] }: { x?: number; holes?: readonly (readonly [z: number, y: number, r: number])[] } = {},
): void {
  const shape = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y)));
  for (const [z, y, r] of holes) {
    const around = Array.from({ length: 10 }, (_, i) => (-i / 10) * Math.PI * 2);
    shape.holes.push(
      new THREE.Path(around.map((a) => new THREE.Vector2(z + Math.cos(a) * r, y + Math.sin(a) * r))),
    );
  }
  const bevel = thickness * 0.42;
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: thickness - bevel * 2,
    bevelThickness: bevel,
    bevelSize: 0.004,
    bevelOffset: -0.004,
    bevelSegments: 1,
    curveSegments: 1,
  });
  g.translate(0, 0, bevel - thickness / 2)
    .rotateY(-Math.PI / 2)
    .translate(x, 0, 0);
  b.add(g, color, STEEL);
}

function handle(b: GeometryBuilder, from: number, to: number, r: number, color: string): void {
  const h = to - from;
  b.add(
    loft(
      [
        { y: from, rx: r * 0.8, rz: r * 1.15, square: 2.6 },
        { y: from + h * 0.12, rx: r, rz: r * 1.5, square: 2.6 },
        { y: from + h * 0.5, rx: r * 0.95, rz: r * 1.2, square: 2.6 },
        { y: to, rx: r * 0.9, rz: r * 1.3, square: 2.6 },
      ],
      10,
    ),
    color,
    WOOD,
  );
}

/** Half of the distance between the pins of a butterfly, and so between its handles. */
const PIN = 0.0095;

/** Two plates of steel with room for the blade between them. The second one carries the latch. */
function channel(b: GeometryBuilder, z: number, latch: boolean): void {
  const outline = [
    [-0.0088, -0.098],
    [-0.0095, -0.05],
    [-0.0082, 0],
    [-0.0092, 0.052],
    [-0.005, 0.061],
    [0.005, 0.061],
    [0.0092, 0.052],
    [0.0082, 0],
    [0.0095, -0.05],
    [0.0088, -0.098],
  ].map(([dz, y]) => [z + dz!, y!] as const);
  const holes = [-0.08, -0.057, -0.034, -0.011, 0.012, 0.033].map(
    (y, i) => [z, y, i % 2 ? 0.0036 : 0.0048] as const,
  );
  for (const x of [-0.0082, 0.0082]) plate(b, outline, 0.0046, latch ? '#4a5560' : '#3d4750', { x, holes });
  // Brass at the pin and at the end
  b.cylinder(0.0046, 0.0046, 0.0235, 10, '#d9a441', { ...STEEL, at: [0, JOINT, z], rot: [0, 0, 90] });
  b.box(0.0135, 0.008, 0.014, '#d9a441', { ...STEEL, at: [0, -0.092, z] });
  if (latch) b.box(0.006, 0.02, 0.006, '#d9a441', { ...STEEL, at: [0, -0.107, z] });
}

/** Handles stand upright in the fist, with the blade over the thumb. Tips are the heights of the end. */
const BLADES: Record<
  MeleeId,
  {
    tip: number;
    build: (b: GeometryBuilder) => void;
    leaf?: (b: GeometryBuilder) => void;
    /** The other handle, for the ones that have two. */
    second?: (b: GeometryBuilder) => void;
  }
> = {
  knife: {
    tip: 0.31,
    build(b) {
      handle(b, -0.08, 0.055, 0.0155, '#5b3018');
      for (const y of [-0.045, 0.015])
        b.cylinder(0.005, 0.005, 0.034, 8, '#d9a441', { ...STEEL, at: [0, y, 0], rot: [0, 0, 90] });
      b.box(0.024, 0.014, 0.085, '#d9a441', { ...STEEL, at: [0, 0.061, 0.004] });
      // Clipped point, as Bowie wanted it.
      plate(
        b,
        [
          [-0.019, 0.065],
          [-0.019, 0.22],
          [-0.008, 0.245],
          [0.004, 0.31],
          [0.018, 0.275],
          [0.026, 0.235],
          [0.026, 0.065],
        ],
        0.0095,
        '#cfd6dc',
      );
    },
  },
  switchblade: {
    tip: 0.22,
    build(b) {
      handle(b, -0.07, 0.06, 0.0125, '#1f2326');
      for (const y of [-0.066, 0.057]) b.box(0.027, 0.013, 0.034, '#c9ced3', { ...STEEL, at: [0, y, 0] });
      b.cylinder(0.005, 0.005, 0.03, 8, '#c8372a', { ...STEEL, at: [0, 0.035, 0], rot: [0, 0, 90] });
    },
    // It turns around the end of the handle, so it is a piece of its own.
    leaf(b) {
      plate(
        b,
        [
          [-0.009, 0.06],
          [-0.01, 0.165],
          [0, 0.22],
          [0.011, 0.165],
          [0.011, 0.06],
        ],
        0.007,
        '#dfe5ea',
      );
    },
  },
  butterfly: {
    tip: 0.198,
    build: (b) => channel(b, PIN, false),
    leaf(b) {
      plate(
        b,
        [
          [-0.0125, 0.045],
          [-0.0105, 0.07],
          [-0.0105, 0.15],
          [-0.006, 0.178],
          [0.001, 0.198],
          [0.0085, 0.172],
          [0.0125, 0.145],
          [0.0115, 0.07],
          [0.0125, 0.045],
        ],
        0.0068,
        '#e6ebef',
        { holes: [[-0.002, 0.085, 0.0028]] },
      );
      // The groove down the middle
      b.box(0.0076, 0.05, 0.0026, '#8d979f', { ...STEEL, at: [0, 0.122, 0.0005] });
    },
    second: (b) => channel(b, -PIN, true),
  },
  machete: {
    tip: 0.53,
    build(b) {
      handle(b, -0.085, 0.06, 0.0165, '#3a2a20');
      for (const y of [-0.05, -0.01, 0.03])
        b.cylinder(0.0045, 0.0045, 0.037, 8, '#c9ced3', { ...STEEL, at: [0, y, 0], rot: [0, 0, 90] });
      plate(
        b,
        [
          [-0.016, 0.055],
          [-0.022, 0.3],
          [-0.03, 0.47],
          [-0.012, 0.52],
          [0.02, 0.53],
          [0.045, 0.49],
          [0.044, 0.4],
          [0.028, 0.25],
          [0.02, 0.055],
        ],
        0.0085,
        '#aab3ba',
      );
    },
  },
  axe: {
    tip: 0.44,
    build(b) {
      b.add(
        loft(
          [
            { y: -0.12, rx: 0.016, rz: 0.027, z: 0.012, square: 2.4 },
            { y: -0.08, rx: 0.014, rz: 0.019, z: 0.004, square: 2.4 },
            { y: 0.12, rx: 0.0145, rz: 0.021, z: -0.006, square: 2.4 },
            { y: 0.44, rx: 0.0145, rz: 0.022, square: 2.4 },
          ],
          10,
        ),
        '#8a5a2e',
        WOOD,
      );
      b.box(0.04, 0.075, 0.065, '#5d656b', { ...STEEL, at: [0, 0.385, -0.004] });
      plate(
        b,
        [
          [-0.05, 0.36],
          [-0.05, 0.41],
          [0.03, 0.42],
          [0.105, 0.465],
          [0.122, 0.4],
          [0.112, 0.33],
          [0.095, 0.29],
          [0.03, 0.352],
        ],
        0.022,
        '#7b858d',
      );
      // Freshly ground edge
      plate(
        b,
        [
          [0.09, 0.452],
          [0.108, 0.47],
          [0.126, 0.4],
          [0.115, 0.325],
          [0.097, 0.285],
          [0.092, 0.31],
          [0.104, 0.4],
        ],
        0.0115,
        '#e3e9ed',
      );
    },
  },
};
const cache = new Map<string, THREE.BufferGeometry>();

function piece(key: string, build: (b: GeometryBuilder) => void): THREE.Mesh {
  let geometry = cache.get(key);
  if (!geometry) {
    const b = new GeometryBuilder(STEEL);
    build(b);
    cache.set(key, (geometry = b.build()));
  }
  const mesh = new THREE.Mesh(geometry, characterMaterial);
  mesh.castShadow = true;
  mesh.add(new THREE.Mesh(geometry, outlineMaterial));
  return mesh;
}

/** A blade in the same terms as a gun, so that whoever holds things does not need to know which it is. */
export class Blade extends THREE.Group {
  readonly long = false;
  readonly sight = 0;
  readonly support = new THREE.Vector3(0.042, -0.05, 0.018);
  /** The point of it. */
  readonly muzzle = new THREE.Object3D();

  constructor(readonly model: MeleeId) {
    super();
    const { tip, build, leaf, second } = BLADES[model];
    // One handle of a butterfly is held, and the steel turns around its pin.
    const pin = second ? PIN : 0;
    this.#whole.add(piece(model, build));
    if (leaf) {
      const steel = piece(`${model}/leaf`, leaf);
      steel.position.set(0, -JOINT, -pin);
      this.#joint.position.set(0, JOINT, pin);
      this.#joint.add(steel);
      this.#whole.add(this.#joint);
    }
    if (second) {
      const handle = piece(`${model}/second`, second);
      handle.position.set(0, -JOINT, pin);
      this.#second.position.set(0, 0, -pin * 2);
      this.#second.add(handle);
      this.#joint.add(this.#second);
    }
    this.muzzle.position.set(0, tip, 0);
    this.add(this.#whole, this.muzzle);
  }

  /** Everything that leaves the hand when the blade is played with. */
  #whole = new THREE.Group();
  #joint = new THREE.Group();
  #second = new THREE.Group();

  #loose = { spin: 0, twirl: 0, rise: 0, steel: 0, handle: 0, pivot: 0 };

  /** Where the blade is, apart from the hand. Without a pose it goes back to where it belongs. */
  play(pose: FlourishPose | null, pivot: number, dt: number): void {
    const l = this.#loose;
    if (pose) {
      const { spin, twirl, rise, steel, handle } = pose;
      Object.assign(l, { spin, twirl, rise, steel, handle, pivot });
    } else {
      // The short way round, and too fast to be seen, but never at once.
      const k = Math.exp(-38 * dt);
      l.spin = Math.atan2(Math.sin(l.spin), Math.cos(l.spin)) * k;
      l.twirl = Math.atan2(Math.sin(l.twirl), Math.cos(l.twirl)) * k;
      l.rise *= k;
      l.steel *= k;
      l.handle *= k;
    }
    this.#whole.rotation.set(l.spin, l.twirl, 0);
    this.#whole.position.set(0, l.pivot * (1 - Math.cos(l.spin)) + l.rise, -l.pivot * Math.sin(l.spin));
    this.#joint.rotation.x = l.steel * Math.PI * (this.model === 'butterfly' ? 1 : -1);
    this.#second.rotation.x = l.handle * Math.PI;
  }

  fire(): void {}
  cock(): void {}
  pose(): void {}
  update(): void {}
}

/** Metres to the right, up and ahead, and radians that the blade tips forward and leans to the right. */
export interface Stroke {
  right: number;
  up: number;
  ahead: number;
  tip: number;
  lean: number;
}
type Key = readonly [at: number, right: number, up: number, ahead: number, tip: number, lean: number];

/** Moments are counted in strikes: at 1 the edge arrives. The rest ends with the movement. */
const STROKES: Record<'slash' | 'thrust' | 'chop' | 'back', readonly Key[]> = {
  slash: [
    [0, 0, 0, 0, 0, 0],
    [0.62, 0.1, 0.17, -0.06, -0.45, 0.75],
    [1.1, -0.15, 0.03, 0.17, 0.75, -0.95],
    [1.7, -0.32, -0.12, 0.06, 0.95, -1.5],
  ],
  thrust: [
    [0, 0, 0, 0, 0, 0],
    [0.55, 0.05, 0.05, -0.12, 0.62, 0.1],
    [1.05, -0.12, 0.1, 0.24, 0.85, -0.1],
    [1.7, -0.1, 0.06, 0.14, 0.7, -0.1],
  ],
  chop: [
    [0, 0, 0, 0, 0, 0],
    [0.68, 0.05, 0.3, -0.1, -0.85, 0.25],
    [1.08, -0.12, 0.02, 0.2, 0.95, -0.35],
    [1.55, -0.16, -0.16, 0.14, 1.2, -0.45],
  ],
  // Raised over the shoulder, sunk with the whole arm, held there, and pulled out.
  back: [
    [0, 0, 0, 0, 0, 0],
    [0.62, 0.04, 0.34, -0.06, 0.75, 0.1],
    [1.05, -0.13, 0.09, 0.3, 1.25, -0.12],
    [2.6, -0.13, 0.03, 0.33, 1.32, -0.2],
  ],
};
/** Seconds that a stab in the back is seen for. */
const BACK_SECONDS = 0.85;

/** Where a blade is, that many seconds after it started to move, or null once it is over. */
export function strokeOf(id: MeleeId, back: boolean, seconds: number): Stroke | null {
  const { time, strike } = MELEES[id];
  const end = back ? Math.max(time, BACK_SECONDS) : time;
  if (seconds < 0 || seconds >= end) return null;
  const keys =
    STROKES[
      back ? 'back' : id === 'axe' ? 'chop' : id === 'switchblade' || id === 'butterfly' ? 'thrust' : 'slash'
    ];
  const last = keys.at(-1)!;
  const n = keys.findIndex(([at]) => seconds < at * strike);
  const [a, b, k] =
    n > 0
      ? [keys[n - 1]!, keys[n]!, (seconds / strike - keys[n - 1]![0]) / (keys[n]![0] - keys[n - 1]![0])]
      : [last, keys[0]!, (seconds - last[0] * strike) / (end - last[0] * strike)];
  // Fast when it arrives, and slow at the ends.
  const c = n === 2 ? k * k * (2 - k) : k * k * (3 - 2 * k);
  const mix = (i: 1 | 2 | 3 | 4 | 5) => a[i] + (b[i] - a[i]) * c;
  return { right: mix(1), up: mix(2), ahead: mix(3), tip: mix(4), lean: mix(5) };
}
