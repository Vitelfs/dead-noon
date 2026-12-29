import type { WeaponId } from '@dead-noon/shared-types';
import * as THREE from 'three';
import { FABRICS } from '../assets/fabrics.ts';
import { type AddOptions, GeometryBuilder, loft } from '../assets/GeometryBuilder.ts';
import { mix } from '../assets/Painter.ts';
import { characterMaterial, outlineMaterial } from '../assets/materials.ts';

const STEEL = { roughness: 0.36, metalness: 0.6, tile: FABRICS.metal } satisfies AddOptions;
const WOOD = { roughness: 0.55, metalness: 0, tile: FABRICS.leather } satisfies AddOptions;

interface Style {
  barrel: number;
  bore: number;
  steel: string;
  accent: string;
  grip: string;
  octagonal?: boolean;
}

const STYLES: Record<WeaponId, Style> = {
  classic: { barrel: 0.1, bore: 0.022, steel: '#8d949e', accent: '#d9a441', grip: '#7d4522' },
  quickdraw: { barrel: 0.066, bore: 0.021, steel: '#d2b566', accent: '#8f6d2c', grip: '#efe3c8' },
  longbarrel: {
    barrel: 0.185,
    bore: 0.022,
    steel: '#5f6f86',
    accent: '#c9ced6',
    grip: '#4c2811',
    octagonal: true,
  },
  doubleaction: { barrel: 0.09, bore: 0.025, steel: '#4a4c54', accent: '#d09a3c', grip: '#2a1d17' },
  derringer: { barrel: 0.045, bore: 0.026, steel: '#c4c8ce', accent: '#c79a4a', grip: '#8f3226' },
  handcannon: { barrel: 0.15, bore: 0.032, steel: '#5b564f', accent: '#c07a3e', grip: '#633819' },
};

const FINISHES: Record<string, Pick<Style, 'steel' | 'accent' | 'grip'>> = {
  rust: { steel: '#7d4a2c', accent: '#55311d', grip: '#5b4a39' },
  gold: { steel: '#e6b84a', accent: '#a87a24', grip: '#f1e8d2' },
  obsidian: { steel: '#23212b', accent: '#7c4fd0', grip: '#0f0e13' },
};

const AXIS = 0.088;
const FRONT = 0.112;
/** Size of every handgun in the hand. */
export const GUN_SCALE = 1.5;
/** Length and height of the sights over the grip, in the hand. */
export const gunSize = (id: WeaponId) => ({
  muzzle: (FRONT + STYLES[id].barrel) * GUN_SCALE,
  sight: (AXIS + STYLES[id].bore + 0.013) * GUN_SCALE,
});

/** Toy-like revolver: fat barrel and cylinder, few parts, all of them round. It points along +Z with its grip at the origin. */
export class Revolver extends THREE.Group {
  readonly cylinder: THREE.Mesh;
  readonly hammer: THREE.Mesh;
  readonly muzzle = new THREE.Object3D();
  #cylinderAngle = 0;
  #targetAngle = 0;
  #hammerBack = 0;

  constructor(
    readonly weapon: WeaponId,
    readonly finish = 'default',
  ) {
    super();
    const parts = template(weapon, finish);
    const style = STYLES[weapon];
    const mesh = (g: THREE.BufferGeometry) => {
      const x = new THREE.Mesh(g, characterMaterial);
      x.castShadow = true;
      x.add(new THREE.Mesh(g, outlineMaterial));
      return x;
    };
    this.cylinder = mesh(parts.cylinder);
    this.cylinder.position.set(0, 0.078, 0.07);
    this.hammer = mesh(parts.hammer);
    this.hammer.position.set(0, 0.092, 0.01);
    this.muzzle.position.set(0, AXIS, FRONT + style.barrel);
    this.add(mesh(parts.body), this.cylinder, this.hammer, this.muzzle);
    this.scale.setScalar(GUN_SCALE);
  }

  /** Cocks the hammer and advances one chamber. */
  cock(): void {
    this.#hammerBack = 1;
  }

  fire(): void {
    this.#hammerBack = 0;
    this.#targetAngle += Math.PI / 3;
  }

  spinCylinder(): void {
    this.#targetAngle += Math.PI * 4;
  }

  update(dt: number): void {
    const k = 1 - Math.exp(-14 * dt);
    this.#cylinderAngle += (this.#targetAngle - this.#cylinderAngle) * k;
    this.cylinder.rotation.z = this.#cylinderAngle;
    this.hammer.rotation.x += (-0.75 * this.#hammerBack - this.hammer.rotation.x) * (1 - Math.exp(-40 * dt));
  }
}

const cache = new Map<string, Record<'body' | 'cylinder' | 'hammer', THREE.BufferGeometry>>();

function template(id: WeaponId, finish: string) {
  const key = `${id}/${finish}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const s = { ...STYLES[id], ...FINISHES[finish] };
  const body = new GeometryBuilder(STEEL);
  body.soft = 0.8;
  // Handle: one curved piece of wood, thin at the wrist and broad at the butt.
  body.add(
    loft(
      [
        { y: -0.074, rx: 0.014, rz: 0.017, z: -0.047, square: 2.6 },
        { y: -0.068, rx: 0.0185, rz: 0.026, z: -0.044, square: 2.6 },
        { y: -0.045, rx: 0.019, rz: 0.0265, z: -0.03, square: 2.6 },
        { y: -0.01, rx: 0.0165, rz: 0.021, z: -0.012, square: 2.6 },
        { y: 0.02, rx: 0.0165, rz: 0.021, z: -0.004, square: 2.6 },
        { y: 0.045, rx: 0.017, rz: 0.026, z: -0.002, square: 2.6 },
      ],
      14,
    ),
    s.grip,
    WOOD,
  );
  for (const x of [-1, 1])
    body.add(new THREE.SphereGeometry(0.0068, 10, 6), s.accent, { at: [x * 0.0165, 0, -0.009] });
  // Frame: a rounded block behind the cylinder, a bridge over it and another below.
  const slab = (y0: number, y1: number, rx: number, rz: number, z: number, square = 4) =>
    body.add(
      loft(
        [
          { y: y0, rx: rx * 0.8, rz: rz * 0.92, z, square },
          { y: y0 + 0.004, rx, rz, z, square },
          { y: y1 - 0.004, rx, rz, z, square },
          { y: y1, rx: rx * 0.8, rz: rz * 0.92, z, square },
        ],
        16,
      ),
      s.steel,
    );
  slab(0.036, 0.112, 0.021, 0.021, 0.022);
  slab(0.036, 0.05, 0.019, 0.055, 0.066);
  slab(0.108, 0.122, 0.0145, 0.052, 0.064);
  slab(0.04, AXIS + s.bore + 0.004, 0.022, 0.011, 0.109);
  // Trigger and its guard.
  body.add(new THREE.TorusGeometry(0.022, 0.0052, 6, 16, Math.PI), s.accent, {
    at: [0, 0.037, 0.05],
    rot: [180, 90, 0],
  });
  body.box(0.008, 0.024, 0.008, s.steel, { at: [0, 0.027, 0.046], rot: [20, 0, 0] });
  // Barrel with a heavy ring at the mouth and the ejector below.
  const sides = s.octagonal ? 8 : 18;
  const tube = (from: number, to: number, r: number, color: string) =>
    body.cylinder(r, r, to - from, sides, color, {
      at: [0, AXIS, FRONT + (from + to) / 2],
      rot: [90, 0, 0],
      ...(s.octagonal && { rot: [90, 22.5, 0] as const }),
    });
  tube(0, s.barrel - 0.004, s.bore, s.steel);
  tube(s.barrel - 0.022, s.barrel, s.bore * 1.13, s.steel);
  tube(0.004, 0.012, s.bore * 1.1, s.accent);
  body.cylinder(s.bore * 0.62, s.bore * 0.62, 0.002, 16, '#0c0b0a', {
    at: [0, AXIS, FRONT + 0.0005 + s.barrel],
    rot: [90, 0, 0],
  });
  body.cylinder(0.0095, 0.0095, s.barrel * 0.78, 10, s.steel, {
    at: [0, AXIS - s.bore - 0.004, FRONT + s.barrel * 0.39],
    rot: [90, 0, 0],
  });
  body.box(0.0065, 0.016, 0.018, s.accent, { at: [0, AXIS + s.bore + 0.006, FRONT - 0.012 + s.barrel] });

  const cylinder = new GeometryBuilder(STEEL);
  cylinder.soft = 0.8;
  cylinder.add(
    loft(
      [
        { y: -0.029, rx: 0.031, rz: 0.031 },
        { y: -0.025, rx: 0.0355, rz: 0.0355 },
        { y: 0.024, rx: 0.0355, rz: 0.0355 },
        { y: 0.029, rx: 0.031, rz: 0.031 },
      ],
      24,
    ),
    s.steel,
    { rot: [90, 0, 0] },
  );
  const groove = mix(s.steel, '#14110f', 0.55);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const [x, y] = [Math.sin(a), Math.cos(a)];
    cylinder.cylinder(0.0075, 0.0075, 0.036, 8, groove, {
      at: [x * 0.0315, y * 0.0315, 0.0125],
      rot: [90, 0, 0],
    });
    const b = a + Math.PI / 6;
    cylinder.cylinder(0.0075, 0.0075, 0.003, 10, s.accent, {
      at: [Math.sin(b) * 0.021, Math.cos(b) * 0.021, -0.029],
      rot: [90, 0, 0],
    });
  }
  const hammer = new GeometryBuilder(STEEL);
  hammer.soft = 0.8;
  hammer.box(0.013, 0.036, 0.014, s.steel, { at: [0, 0.014, 0] });
  hammer.add(new THREE.SphereGeometry(0.0095, 10, 7), s.accent, {
    at: [0, 0.033, -0.009],
    scale: [1, 0.7, 1.4],
  });
  const parts = { body: body.build(), cylinder: cylinder.build(), hammer: hammer.build() };
  cache.set(key, parts);
  return parts;
}
