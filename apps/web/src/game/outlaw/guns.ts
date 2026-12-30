import {
  type AmmoType,
  type GunId,
  type HeldId,
  type LootItem,
  MELEE_IDS,
  type MeleeId,
  type WeaponId,
} from '@dead-noon/shared-types';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FABRICS } from '../assets/fabrics.ts';
import { type AddOptions, GeometryBuilder, loft } from '../assets/GeometryBuilder.ts';
import { characterMaterial, outlineMaterial } from '../assets/materials.ts';
import { gunSize, Revolver } from '../weapons/buildRevolver.ts';
import { Blade } from './blades.ts';

const STEEL = { roughness: 0.38, metalness: 0.6, tile: FABRICS.metal } satisfies AddOptions;
const WOOD = { roughness: 0.55, metalness: 0, tile: FABRICS.leather, smooth: 0.4 } satisfies AddOptions;

/** Handguns are the ones of the duel, so a gun means the same in both modes. */
const HANDGUNS: Partial<Record<GunId, WeaponId>> = {
  revolver: 'classic',
  heavy: 'handcannon',
  derringer: 'derringer',
};

type LongGun = Exclude<GunId, 'revolver' | 'heavy' | 'derringer'>;
type Part = 'body' | 'barrel' | 'lever' | 'hammer';

const cache = new Map<string, THREE.BufferGeometry>();

function stock(b: GeometryBuilder, color: string, butt: number, drop: number): void {
  // Built upright from the wrist to the butt, then laid back.
  b.add(
    loft(
      [
        { y: -0.015, rx: 0.017, rz: 0.021, square: 2.6 },
        { y: 0.07, rx: 0.0165, rz: 0.021, z: -drop * 0.18, square: 2.6 },
        { y: 0.16, rx: 0.019, rz: 0.033, z: -drop * 0.5, square: 2.8 },
        { y: butt, rx: 0.021, rz: 0.056, z: -drop, square: 3 },
        { y: butt + 0.008, rx: 0.02, rz: 0.053, z: -drop, square: 3 },
      ],
      10,
    ),
    color,
    { ...WOOD, at: [0, 0.018, -0.005], rot: [-90, 0, 0] },
  );
}

/** Block with rounded edges, for everything that would be a sharp box of steel. */
function block(
  b: GeometryBuilder,
  size: readonly [number, number, number],
  color: string,
  o: AddOptions,
): void {
  const g = new RoundedBoxGeometry(...size, 3, Math.min(...size) * 0.34);
  // Shared corners let the shading go around the edges.
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  b.add(mergeVertices(g, 1e-5), color, o);
}

function forend(b: GeometryBuilder, color: string, from: number, to: number, r: number, y: number): void {
  b.add(
    loft(
      [
        { y: from, rx: r * 0.9, rz: r * 0.8, square: 2.6 },
        { y: from + 0.02, rx: r, rz: r, square: 2.6 },
        { y: to - 0.03, rx: r * 0.92, rz: r * 0.92, square: 2.6 },
        { y: to, rx: r * 0.7, rz: r * 0.7, square: 2.6 },
      ],
      10,
    ),
    color,
    { ...WOOD, at: [0, y, 0], rot: [90, 0, 0] },
  );
}

const BUILDERS: Record<LongGun, () => Partial<Record<Part, GeometryBuilder>>> = {
  rifle: () => {
    const [wood, steel, brass] = ['#80461f', '#6d7784', '#d39c3d'];
    const body = new GeometryBuilder(STEEL);
    stock(body, wood, 0.31, 0.062);
    block(body, [0.034, 0.066, 0.2], brass, { at: [0, 0.045, 0.1] });
    block(body, [0.027, 0.03, 0.18], steel, { at: [0, 0.08, 0.1] });
    body.box(0.004, 0.024, 0.06, steel, { at: [-0.017, 0.055, 0.12] });
    forend(body, wood, 0.2, 0.47, 0.0215, 0.05);
    body.cylinder(0.0105, 0.0125, 0.52, 8, steel, { at: [0, 0.075, 0.44], rot: [90, 0, 0], faceVary: 0.05 });
    body.cylinder(0.0095, 0.0095, 0.46, 8, steel, { at: [0, 0.05, 0.43], rot: [90, 0, 0] });
    body.cylinder(0.006, 0.006, 0.002, 8, '#0c0b0a', { at: [0, 0.075, 0.701], rot: [90, 0, 0] });
    for (const z of [0.46, 0.64]) block(body, [0.032, 0.054, 0.02], brass, { at: [0, 0.063, z] });
    body.box(0.003, 0.018, 0.012, brass, { at: [0, 0.095, 0.685] });
    for (const x of [-0.006, 0.006]) body.box(0.004, 0.012, 0.01, steel, { at: [x, 0.093, 0.225] });
    body.box(0.006, 0.02, 0.006, steel, { at: [0, 0.006, 0.055], rot: [18, 0, 0] });
    const lever = new GeometryBuilder(STEEL);
    lever.add(new THREE.TorusGeometry(0.03, 0.0045, 5, 14), brass, {
      at: [0, -0.028, -0.07],
      rot: [0, 90, 0],
      scale: [1.45, 0.9, 1],
    });
    lever.box(0.008, 0.008, 0.07, brass, { at: [0, -0.006, -0.02] });
    const hammer = new GeometryBuilder(STEEL);
    block(hammer, [0.01, 0.03, 0.012], steel, { at: [0, 0.012, 0] });
    block(hammer, [0.012, 0.01, 0.02], brass, { at: [0, 0.027, -0.007], rot: [-18, 0, 0] });
    return { body, lever, hammer };
  },
  shotgun: () => {
    const [wood, steel, dark] = ['#6e3a1b', '#8f97a1', '#4d5560'];
    const body = new GeometryBuilder(STEEL);
    stock(body, wood, 0.3, 0.07);
    block(body, [0.044, 0.054, 0.13], steel, { at: [0, 0.05, 0.058] });
    body.add(new THREE.TorusGeometry(0.022, 0.0032, 4, 12, Math.PI), dark, {
      at: [0, 0.026, 0.05],
      rot: [180, 90, 0],
      scale: [1.3, 1, 1],
    });
    for (const z of [0.04, 0.062])
      body.box(0.005, 0.018, 0.005, dark, { at: [0, 0.016, z], rot: [18, 0, 0] });
    body.box(0.008, 0.008, 0.035, dark, { at: [0, 0.08, 0.02], rot: [10, 0, 0] });
    // The barrels tip down around the hinge pin, which is the origin of this part.
    const barrel = new GeometryBuilder(STEEL);
    for (const x of [-0.0135, 0.0135]) {
      barrel.cylinder(0.0128, 0.0145, 0.5, 9, dark, {
        at: [x, 0.028, 0.25],
        rot: [90, 0, 0],
        faceVary: 0.05,
      });
      barrel.cylinder(0.0085, 0.0085, 0.002, 8, '#0c0b0a', { at: [x, 0.028, 0.5015], rot: [90, 0, 0] });
      barrel.cylinder(0.0085, 0.0085, 0.002, 8, '#c9a24f', { at: [x, 0.028, -0.0008], rot: [90, 0, 0] });
    }
    barrel.box(0.008, 0.005, 0.49, dark, { at: [0, 0.041, 0.25] });
    barrel.add(new THREE.SphereGeometry(0.0035, 6, 5), '#e0c070', { at: [0, 0.046, 0.49] });
    forend(barrel, wood, 0.02, 0.25, 0.023, 0.008);
    const hammer = new GeometryBuilder(STEEL);
    for (const x of [-0.014, 0.014])
      block(hammer, [0.009, 0.03, 0.012], dark, { at: [x, 0.012, 0], rot: [-16, 0, 0] });
    return { body, barrel, hammer };
  },
  blunderbuss: () => {
    const [wood, brass, steel] = ['#5c3016', '#d9a441', '#6b727b'];
    const body = new GeometryBuilder(STEEL);
    stock(body, wood, 0.27, 0.075);
    forend(body, wood, -0.01, 0.34, 0.0275, 0.042);
    body.add(
      loft(
        [
          { y: 0.02, rx: 0.022, rz: 0.022 },
          { y: 0.2, rx: 0.019, rz: 0.019 },
          { y: 0.36, rx: 0.021, rz: 0.021 },
          { y: 0.43, rx: 0.033, rz: 0.033 },
          { y: 0.465, rx: 0.047, rz: 0.047 },
        ],
        14,
        false,
      ),
      brass,
      { ...STEEL, at: [0, 0.066, 0], rot: [90, 0, 0], smooth: 0.5 },
    );
    // Inside of the mouth
    const mouth = new THREE.CylinderGeometry(0.0405, 0.016, 0.1, 14, 1, true);
    body.add(mouth, '#1a1410', { at: [0, 0.066, 0.415], rot: [90, 0, 0], scale: [-1, 1, 1] });
    body.add(new THREE.TorusGeometry(0.0445, 0.0062, 8, 24), brass, { at: [0, 0.066, 0.463] });
    body.cylinder(0.016, 0.016, 0.002, 12, '#080706', { at: [0, 0.066, 0.367], rot: [90, 0, 0] });
    for (const z of [0.13, 0.29])
      body.add(new THREE.TorusGeometry(0.0295, 0.004, 4, 14), brass, { at: [0, 0.052, z] });
    block(body, [0.012, 0.03, 0.075], steel, { at: [-0.026, 0.055, 0.03] });
    body.add(new THREE.TorusGeometry(0.021, 0.0035, 4, 12, Math.PI), brass, {
      at: [0, 0.022, 0.045],
      rot: [180, 90, 0],
      scale: [1.2, 1, 1],
    });
    body.box(0.005, 0.018, 0.005, steel, { at: [0, 0.012, 0.045], rot: [18, 0, 0] });
    const hammer = new GeometryBuilder(STEEL);
    block(hammer, [0.01, 0.036, 0.013], steel, { at: [-0.026, 0.01, 0], rot: [-14, 0, 0] });
    block(hammer, [0.012, 0.014, 0.02], '#8d8a80', { at: [-0.026, 0.03, 0.006] });
    return {
      body,
      barrel: new GeometryBuilder(STEEL).box(0.004, 0.006, 0.01, steel, { at: [0, 0.03, 0.02] }),
      hammer,
    };
  },
  // A buffalo rifle: one heavy eight-sided barrel, and a block that the lever takes down to load.
  sharps: () => {
    const [wood, steel, brass] = ['#6b3517', '#3f4a57', '#d39c3d'];
    const body = new GeometryBuilder(STEEL);
    stock(body, wood, 0.32, 0.066);
    block(body, [0.04, 0.074, 0.15], '#7d8792', { at: [0, 0.048, 0.075] });
    block(body, [0.044, 0.02, 0.05], brass, { at: [0, 0.088, 0.09] });
    forend(body, wood, 0.15, 0.42, 0.0245, 0.05);
    body.cylinder(0.0155, 0.0195, 0.62, 8, steel, {
      at: [0, 0.073, 0.45],
      rot: [90, 22.5, 0],
      faceVary: 0.06,
    });
    body.cylinder(0.0075, 0.0075, 0.002, 8, '#0c0b0a', { at: [0, 0.073, 0.761], rot: [90, 0, 0] });
    block(body, [0.03, 0.05, 0.02], brass, { at: [0, 0.056, 0.41] });
    // Long brass telescope on two rings
    body.cylinder(0.0085, 0.0085, 0.5, 10, brass, { at: [0, 0.121, 0.24], rot: [90, 0, 0] });
    for (const z of [-0.01, 0.49])
      body.cylinder(0.0115, 0.0115, 0.03, 10, '#3a3d40', { at: [0, 0.121, z], rot: [90, 0, 0] });
    for (const z of [0.09, 0.42]) block(body, [0.012, 0.04, 0.014], '#3a3d40', { at: [0, 0.102, z] });
    body.box(0.006, 0.02, 0.006, steel, { at: [0, 0.006, 0.045], rot: [18, 0, 0] });
    const lever = new GeometryBuilder(STEEL);
    lever.add(new THREE.TorusGeometry(0.028, 0.005, 5, 14), steel, {
      at: [0, -0.022, -0.05],
      rot: [0, 90, 0],
      scale: [1.5, 0.8, 1],
    });
    const hammer = new GeometryBuilder(STEEL);
    block(hammer, [0.013, 0.04, 0.015], steel, { at: [0.016, 0.014, 0] });
    return { body, lever, hammer };
  },
};

const PIVOTS: Record<LongGun, Partial<Record<Part, readonly [number, number, number]>>> = {
  rifle: { lever: [0, 0.012, 0.07], hammer: [0, 0.075, -0.004] },
  shotgun: { barrel: [0, 0.034, 0.122], hammer: [0, 0.07, 0.012] },
  blunderbuss: { barrel: [0, 0.066, 0], hammer: [0, 0.055, 0] },
  sharps: { lever: [0, 0.012, 0.075], hammer: [0, 0.066, 0.005] },
};
/** Where the other hand goes, and where the sights are, in the frame of the gun. */
const HOLDS: Record<LongGun, { support: readonly [number, number, number]; sight: number; muzzle: number }> =
  {
    rifle: { support: [0, 0.028, 0.33], sight: 0.109, muzzle: 0.71 },
    shotgun: { support: [0, 0.018, 0.29], sight: 0.088, muzzle: 0.63 },
    blunderbuss: { support: [0, 0.015, 0.24], sight: 0.114, muzzle: 0.48 },
    sharps: { support: [0, 0.024, 0.31], sight: 0.134, muzzle: 0.77 },
  };
/** Long guns are measured from real ones and then made thick and stubby, like everything else. */
const CHUNK = new THREE.Vector3(1.55, 1.38, 0.86);
const GRIP_SUPPORT = [0.042, -0.05, 0.018] as const;

/** Any gun of the mode, with its grip at the origin and the barrel along +Z. */
export class Gun extends THREE.Group {
  readonly muzzle = new THREE.Object3D();
  readonly support: THREE.Vector3;
  /** Height of the line of sight over the grip. */
  readonly sight: number;
  readonly long: boolean;
  #revolver: Revolver | null = null;
  #parts: Partial<Record<Part, THREE.Mesh>> = {};
  #cocked = 0;

  constructor(
    readonly model: GunId,
    finish = 'default',
  ) {
    super();
    const handgun = HANDGUNS[model];
    this.long = !handgun;
    if (handgun) {
      this.support = new THREE.Vector3(...GRIP_SUPPORT);
      this.sight = gunSize(handgun).sight;
      this.#revolver = new Revolver(handgun, finish);
      this.add(this.#revolver);
      this.muzzle.position.copy(this.#revolver.muzzle.position).multiplyScalar(this.#revolver.scale.x);
    } else {
      const long = model as LongGun;
      const hold = HOLDS[long];
      this.support = new THREE.Vector3(...hold.support).multiply(CHUNK);
      this.sight = hold.sight * CHUNK.y;
      const pivots = PIVOTS[long];
      for (const part of ['body', 'barrel', 'lever', 'hammer'] as const) {
        const geometry = partGeometry(long, part);
        if (!geometry) continue;
        const mesh = new THREE.Mesh(geometry, characterMaterial);
        mesh.castShadow = true;
        mesh.add(new THREE.Mesh(geometry, outlineMaterial));
        mesh.scale.copy(CHUNK);
        mesh.position.set(...(pivots[part] ?? [0, 0, 0])).multiply(CHUNK);
        this.#parts[part] = mesh;
        this.add(mesh);
      }
      this.muzzle.position.set(0, 0.07, hold.muzzle).multiply(CHUNK);
    }
    this.add(this.muzzle);
  }

  fire(): void {
    this.#revolver?.fire();
    this.#cocked = 0;
  }

  cock(): void {
    this.#revolver?.cock();
    this.#cocked = 1;
  }

  /** `lever` from 0 (closed) to 1; `open` tips the barrels of whatever breaks open. */
  pose(lever: number, open: number): void {
    if (this.#parts.lever)
      this.#parts.lever.rotation.x = (this.model === 'sharps' ? Math.max(lever, open) : lever) * 0.95;
    if (this.model === 'shotgun') this.#parts.barrel!.rotation.x = open * 0.62;
    const revolver = this.#revolver;
    if (revolver) revolver.cylinder.position.x = open * 0.045;
  }

  update(dt: number): void {
    this.#revolver?.update(dt);
    const hammer = this.#parts.hammer;
    if (hammer) hammer.rotation.x += (-0.7 * this.#cocked - hammer.rotation.x) * (1 - Math.exp(-40 * dt));
  }
}

export type Held = Gun | Blade;
/** Whatever a hand can carry. The finish is that of the revolver that the player chose. */
export function heldModel(id: HeldId, finish: string): Held {
  if ((MELEE_IDS as readonly string[]).includes(id)) return new Blade(id as MeleeId);
  return new Gun(id as GunId, id === 'revolver' ? finish : 'default');
}

function partGeometry(id: LongGun, part: Part): THREE.BufferGeometry | undefined {
  const key = `${id}/${part}`;
  if (!cache.has(key)) {
    const built = BUILDERS[id]();
    for (const p of ['body', 'barrel', 'lever', 'hammer'] as const) {
      const b = built[p];
      if (!b) continue;
      b.soft = 0.75;
      cache.set(`${id}/${p}`, b.build());
    }
  }
  return cache.get(key);
}

const AMMO_LOOK: Record<AmmoType, { box: string; band: string }> = {
  revolver: { box: '#8c3b2c', band: '#efe0b8' },
  rifle: { box: '#38607a', band: '#efe0b8' },
  shell: { box: '#5d6b32', band: '#efe0b8' },
};

function supplies(kind: string): THREE.BufferGeometry {
  const key = `loot/${kind}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const b = new GeometryBuilder(WOOD);
  if (kind === 'bandage') {
    for (const [x, z, r] of [
      [0, 0, 0.055],
      [0.1, 0.03, 0.045],
    ] as const) {
      b.cylinder(r, r, 0.09, 12, '#ece3cc', { at: [x, 0.055, z], faceVary: 0.05 });
      b.cylinder(r * 0.4, r * 0.4, 0.094, 8, '#b9ab8c', { at: [x, 0.055, z] });
    }
    b.box(0.03, 0.003, 0.09, '#a5281c', { at: [0, 0.101, 0] });
    b.box(0.09, 0.003, 0.03, '#a5281c', { at: [0, 0.1015, 0] });
  } else {
    const { box, band } = AMMO_LOOK[kind as AmmoType];
    b.box(0.19, 0.1, 0.13, box, { at: [0, 0.05, 0] });
    b.box(0.194, 0.045, 0.134, band, { at: [0, 0.052, 0] });
    b.box(0.198, 0.018, 0.138, box, { at: [0, 0.098, 0] });
    b.box(0.1, 0.002, 0.07, band, { at: [0, 0.108, 0] });
    const shell = kind === 'shell';
    for (let i = 0; i < 3; i++) {
      b.cylinder(
        shell ? 0.011 : 0.007,
        shell ? 0.011 : 0.007,
        kind === 'rifle' ? 0.06 : 0.042,
        7,
        shell ? '#8c3b2c' : '#d3a94f',
        {
          at: [0.13 + (i % 2) * 0.03, 0.012, -0.03 + i * 0.03],
          rot: [90, 0, 20 + i * 35],
          metalness: 0.5,
          roughness: 0.4,
        },
      );
    }
  }
  const geometry = b.build();
  cache.set(key, geometry);
  return geometry;
}

/** Three sticks tied together, with the fuse on top. Upright, held by its middle. */
export function dynamiteModel(): THREE.Object3D {
  let geometry = cache.get('dynamite');
  if (!geometry) {
    const b = new GeometryBuilder(WOOD);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const [x, z] = [Math.sin(a) * 0.0165, Math.cos(a) * 0.0165];
      b.cylinder(0.0145, 0.0145, 0.19, 10, '#a5281c', { at: [x, 0, z], faceVary: 0.05 });
      for (const y of [-0.0955, 0.0955]) b.cylinder(0.0125, 0.0125, 0.003, 10, '#d9c39a', { at: [x, y, z] });
    }
    for (const y of [-0.045, 0.045]) b.cylinder(0.034, 0.034, 0.014, 12, '#3a2a1c', { at: [0, y, 0] });
    b.cylinder(0.003, 0.003, 0.07, 5, '#d8ceb4', { at: [0.006, 0.126, 0], rot: [0, 0, -14] });
    cache.set('dynamite', (geometry = b.build()));
  }
  const mesh = new THREE.Mesh(geometry, characterMaterial);
  mesh.castShadow = true;
  mesh.add(new THREE.Mesh(geometry, outlineMaterial));
  return mesh;
}
/** End of the fuse, in the frame of the model. */
export const FUSE = new THREE.Vector3(0.014, 0.16, 0);

/** The crate that everybody fights for. Its lid is the second child, and turns around its back edge. */
export function supplyModel(): THREE.Group {
  const parts = ['supply', 'supply/lid'].map((key) => {
    let geometry = cache.get(key);
    if (!geometry) {
      const b = new GeometryBuilder(WOOD);
      const [wood, iron, paint] = ['#7a4a26', '#3d4247', '#b3301f'];
      if (key === 'supply') {
        b.box(0.92, 0.46, 0.62, wood, { at: [0, 0.23, 0] });
        for (const s of [-1, 1]) {
          for (const y of [0.09, 0.24, 0.39])
            b.box(0.94, 0.125, 0.02, '#94602f', { at: [0, y, s * 0.312], vary: 0.08 });
          b.box(0.95, 0.07, 0.012, paint, { at: [0, 0.24, s * 0.324] });
          for (const x of [-0.34, 0.34])
            b.box(0.06, 0.47, 0.03, iron, { ...STEEL, at: [x, 0.235, s * 0.322] });
          b.add(new THREE.TorusGeometry(0.06, 0.012, 6, 14, Math.PI), iron, {
            ...STEEL,
            at: [s * 0.475, 0.3, 0],
            rot: [180, 90, 0],
          });
        }
        b.box(0.84, 0.01, 0.54, '#2a1a10', { at: [0, 0.462, 0] });
      } else {
        // From the hinge at the back.
        b.box(0.96, 0.05, 0.66, '#94602f', { at: [0, 0.03, 0.33], vary: 0.05 });
        b.box(0.97, 0.052, 0.09, paint, { at: [0, 0.031, 0.33] });
        for (const x of [-0.34, 0.34]) b.box(0.06, 0.06, 0.675, iron, { ...STEEL, at: [x, 0.032, 0.33] });
        b.box(0.1, 0.12, 0.03, '#d9a441', { ...STEEL, at: [0, -0.02, 0.67] });
      }
      cache.set(key, (geometry = b.build()));
    }
    const mesh = new THREE.Mesh(geometry, characterMaterial);
    mesh.castShadow = true;
    mesh.add(new THREE.Mesh(geometry, outlineMaterial));
    return mesh;
  });
  parts[1]!.position.set(0, 0.47, -0.33);
  return new THREE.Group().add(...parts);
}

/** An item as it lies in the town. */
export function lootModel(item: Pick<LootItem, 'kind' | 'type'>): THREE.Object3D {
  if (item.kind === 'weapon') {
    const gun = new Gun(item.type as GunId);
    // On its side, as guns lie.
    gun.rotation.z = Math.PI / 2;
    gun.position.y = 0.055;
    gun.position.z = gun.long ? -0.18 : -0.08;
    return new THREE.Group().add(gun);
  }
  if (item.kind === 'dynamite') {
    const bundle = dynamiteModel();
    bundle.scale.setScalar(1.25);
    bundle.rotation.z = Math.PI / 2;
    bundle.position.y = 0.045;
    return new THREE.Group().add(bundle);
  }
  const geometry = supplies(item.kind === 'bandage' ? 'bandage' : item.type);
  const mesh = new THREE.Mesh(geometry, characterMaterial);
  mesh.castShadow = true;
  mesh.add(new THREE.Mesh(geometry, outlineMaterial));
  return mesh;
}
