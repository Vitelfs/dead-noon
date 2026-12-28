import type { WeaponId } from '@dead-noon/shared-types';
import * as THREE from 'three';
import { FABRICS } from '../assets/fabrics.ts';
import { type AddOptions, GeometryBuilder, loft } from '../assets/GeometryBuilder.ts';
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
  classic: { barrel: 0.15, bore: 0.0115, steel: '#7d8288', accent: '#5b6066', grip: '#6e3f20' },
  quickdraw: { barrel: 0.095, bore: 0.0115, steel: '#c9b06a', accent: '#8f7434', grip: '#e8dcc0' },
  longbarrel: {
    barrel: 0.27,
    bore: 0.013,
    steel: '#4f5a68',
    accent: '#39424d',
    grip: '#40220f',
    octagonal: true,
  },
  doubleaction: { barrel: 0.125, bore: 0.0145, steel: '#3a3b3f', accent: '#b98d3f', grip: '#1e1713' },
  derringer: { barrel: 0.055, bore: 0.0155, steel: '#b9bcc0', accent: '#8d7a4c', grip: '#7c2b22' },
  handcannon: { barrel: 0.215, bore: 0.0195, steel: '#4a4641', accent: '#8b5a35', grip: '#54301a' },
};

const FINISHES: Record<string, Pick<Style, 'steel' | 'accent' | 'grip'>> = {
  rust: { steel: '#7d4a2c', accent: '#55311d', grip: '#5b4a39' },
  gold: { steel: '#e6b84a', accent: '#a87a24', grip: '#f1e8d2' },
  obsidian: { steel: '#23212b', accent: '#7c4fd0', grip: '#0f0e13' },
};

/** Revolver pointing along +Z with its grip at the origin. */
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
    this.cylinder.position.set(0, 0.066, 0.068);
    this.hammer = mesh(parts.hammer);
    this.hammer.position.set(0, 0.075, 0.012);
    this.muzzle.position.set(0, 0.08, 0.1 + style.barrel);
    this.add(mesh(parts.body), this.cylinder, this.hammer, this.muzzle);
    this.scale.setScalar(1.28);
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
  // Plow handle: narrow behind the trigger, swept back and flared at the butt.
  body.add(
    loft(
      [
        { y: -0.066, rx: 0.0135, rz: 0.019, z: -0.036, square: 2.6 },
        { y: -0.058, rx: 0.0155, rz: 0.023, z: -0.032, square: 2.6 },
        { y: -0.036, rx: 0.0145, rz: 0.0205, z: -0.019, square: 2.6 },
        { y: -0.008, rx: 0.0125, rz: 0.0175, z: -0.008, square: 2.6 },
        { y: 0.018, rx: 0.0125, rz: 0.0165, z: -0.005, square: 2.6 },
        { y: 0.036, rx: 0.0125, rz: 0.02, z: -0.004, square: 2.6 },
      ],
      10,
    ),
    s.grip,
    { ...WOOD, smooth: 0.4 },
  );
  for (const x of [-1, 1]) {
    body.add(new THREE.SphereGeometry(0.0042, 8, 5), s.accent, {
      ...STEEL,
      at: [x * 0.0125, -0.004, -0.008],
    });
  }
  body.box(0.026, 0.022, 0.05, s.steel, { at: [0, 0.045, 0.012] });
  body.box(0.022, 0.05, 0.016, s.steel, { at: [0, 0.066, 0.034] });
  body.box(0.022, 0.012, 0.075, s.steel, { at: [0, 0.035, 0.066] });
  body.box(0.018, 0.01, 0.075, s.steel, { at: [0, 0.097, 0.066] });
  body.box(0.024, 0.058, 0.014, s.steel, { at: [0, 0.066, 0.1] });
  body.add(new THREE.TorusGeometry(0.019, 0.0032, 4, 10, Math.PI), s.accent, {
    at: [0, 0.03, 0.048],
    rot: [180, 90, 0],
  });
  body.box(0.006, 0.02, 0.006, s.accent, { at: [0, 0.021, 0.046], rot: [20, 0, 0] });
  const sides = s.octagonal ? 8 : 12;
  body.cylinder(s.bore, s.bore, s.barrel, sides, s.steel, {
    at: [0, 0.08, 0.1 + s.barrel / 2],
    rot: [90, 0, 0],
    faceVary: 0.05,
  });
  body.cylinder(s.bore * 0.55, s.bore * 0.55, 0.002, 8, '#0c0b0a', {
    at: [0, 0.08, 0.1005 + s.barrel],
    rot: [90, 0, 0],
  });
  body.cylinder(0.0055, 0.0055, s.barrel * 0.72, 6, s.accent, {
    at: [0.004, 0.061, 0.1 + s.barrel * 0.36],
    rot: [90, 0, 0],
  });
  body.box(0.003, 0.013, 0.014, s.accent, { at: [0, 0.08 + s.bore + 0.005, 0.09 + s.barrel] });

  const cylinder = new GeometryBuilder(STEEL);
  cylinder.cylinder(0.0245, 0.0245, 0.052, 12, s.steel, { rot: [90, 0, 0], faceVary: 0.1 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    cylinder.box(0.006, 0.003, 0.034, s.accent, {
      at: [Math.sin(a) * 0.0242, Math.cos(a) * 0.0242, 0.008],
      rot: [0, 0, (-a * 180) / Math.PI],
    });
  }
  const hammer = new GeometryBuilder(STEEL);
  hammer.box(0.008, 0.032, 0.01, s.accent, { at: [0, 0.014, 0] });
  hammer.box(0.01, 0.007, 0.018, s.accent, { at: [0, 0.03, -0.007], rot: [-18, 0, 0] });
  const parts = { body: body.build(), cylinder: cylinder.build(), hammer: hammer.build() };
  cache.set(key, parts);
  return parts;
}
