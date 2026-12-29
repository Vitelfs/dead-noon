import type { BodyPart } from '@dead-noon/shared-types';
import * as THREE from 'three';
import { FABRICS, type Fabric } from '../assets/fabrics.ts';
import {
  type AddOptions,
  cloth,
  deform,
  GeometryBuilder,
  loft,
  onRing,
  patch,
  ribbon,
  type Ring,
  type Weights,
} from '../assets/GeometryBuilder.ts';
import { characterMaterial, dressMaterial, outlineMaterial } from '../assets/materials.ts';
import { hash, mix, noise } from '../assets/Painter.ts';
import { buildHead, buildLongHair, CHIN, HAT_LINE, headTexture, HEIGHT } from './head.ts';
import { type Appearance, appearanceKey, type Look, lookOf } from './looks.ts';
import { type BoneName, boneIndex, createBones, SHOULDER, stylize } from './rig.ts';

export { appearanceKey };

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const RAD = Math.PI / 180;
type Side = 'R' | 'L';

/** How each material answers to light. */
const LEATHER = { roughness: 0.58, tile: FABRICS.leather } satisfies AddOptions;
const METAL = { roughness: 0.34, metalness: 0.75, tile: FABRICS.metal } satisfies AddOptions;
const fabric = (name: Fabric): AddOptions => ({ roughness: 0.95, tile: FABRICS[name] });

// ------------------------------------------------------------------ weights

const only = (bone: BoneName): Weights => [[boneIndex(bone), 1]];

/** Blends between two bones around a joint height; `lower` applies below it. */
function joint(upper: BoneName, lower: BoneName, y: number, softness = 0.05) {
  const u = boneIndex(upper);
  const l = boneIndex(lower);
  return (p: THREE.Vector3): Weights => {
    const k = smoothstep(p.y, y - softness, y + softness);
    return [
      [u, k],
      [l, 1 - k],
    ];
  };
}

function torsoWeights(p: THREE.Vector3): Weights {
  const chain: [BoneName, number][] = [
    ['hips', 1.0],
    ['spine', 1.14],
    ['chest', 1.485],
    ['neck', 9],
  ];
  for (let i = 0; i < chain.length - 1; i++) {
    const [bone, top] = chain[i]!;
    if (p.y > top + 0.045) continue;
    const k = smoothstep(p.y, top - 0.045, top + 0.045);
    return [
      [boneIndex(bone), 1 - k],
      [boneIndex(chain[i + 1]![0]), k],
    ];
  }
  return only('neck');
}

/** Cloth over the legs: it follows both thighs a little and swings with its own bone. */
function skirtWeights(p: THREE.Vector3): Weights {
  if (p.y > 1.0) return torsoWeights(p);
  const k = smoothstep(1.0 - p.y, 0, 0.3);
  const right = smoothstep(-p.x, -0.12, 0.12);
  const front = p.z > 0 ? 0.62 : 0.3;
  return [
    [boneIndex('hips'), 1 - k],
    [boneIndex('thighR'), k * front * right],
    [boneIndex('thighL'), k * front * (1 - right)],
    [boneIndex('tails'), k * (1 - front)],
  ];
}

function legWeights(side: Side) {
  const knee = joint(`thigh${side}`, `shin${side}`, 0.49);
  return (p: THREE.Vector3): Weights => {
    if (p.y < 0.62) return knee(p);
    const h = smoothstep(p.y, 0.8, 0.96) * 0.75;
    return [
      [boneIndex(`thigh${side}`), 1 - h],
      [boneIndex('hips'), h],
    ];
  };
}

function armWeights(side: Side) {
  const elbow = joint(`upperArm${side}`, `foreArm${side}`, 1.15, 0.045);
  return (p: THREE.Vector3): Weights => {
    if (p.y < 1.3) return elbow(p);
    const c = smoothstep(p.y, 1.42, 1.49) * 0.45;
    return [
      [boneIndex(`upperArm${side}`), 1 - c],
      [boneIndex('chest'), c],
    ];
  };
}

// ------------------------------------------------------------------ torso

/** The trunk from hips to neck. Everything worn over it is measured from this surface. */
class Trunk {
  readonly rings: Ring[];
  constructor({ build: k, face, shoulders }: Look) {
    const w = face.woman;
    const s = shoulders;
    this.rings = w
      ? [
          { y: 0.82, rx: 0.1, rz: 0.086 },
          { y: 0.88, rx: 0.158, rz: 0.112, z: -0.008 },
          { y: 0.95, rx: 0.164, rz: 0.114, z: -0.008 },
          { y: 1.03, rx: 0.134, rz: 0.098 },
          { y: 1.1, rx: 0.115, rz: 0.089 },
          { y: 1.18, rx: 0.123, rz: 0.094 },
          { y: 1.26, rx: 0.142 * s, rz: 0.1, front: 1.24, square: 2.2 },
          { y: 1.315, rx: 0.152 * s, rz: 0.099, front: 1.26, square: 2.2 },
          { y: 1.38, rx: 0.162 * s, rz: 0.096, front: 1.05, square: 2.2 },
          { y: 1.43, rx: 0.165 * s, rz: 0.084 },
          { y: 1.462, rx: 0.124 * s, rz: 0.072 },
          { y: 1.485, rx: 0.078, rz: 0.062 },
          { y: 1.512, rx: 0.05, rz: 0.053 },
        ]
      : [
          { y: 0.82, rx: 0.1 * k, rz: 0.09 },
          { y: 0.88, rx: 0.155 * k, rz: 0.108 * k },
          { y: 0.95, rx: 0.162 * k, rz: 0.11 * k },
          { y: 1.03, rx: 0.15 * k, rz: 0.104 * k },
          { y: 1.1, rx: 0.143 * k, rz: 0.102 * k },
          { y: 1.18, rx: 0.15 * k, rz: 0.106 * k, square: 2.2 },
          { y: 1.26, rx: 0.165 * k, rz: 0.112 * k, front: 1.05, square: 2.35 },
          { y: 1.325, rx: 0.177 * k, rz: 0.115 * k, front: 1.07, square: 2.35 },
          { y: 1.385, rx: 0.182 * s, rz: 0.108 * k, front: 1.04, square: 2.3 },
          { y: 1.435, rx: 0.176 * s, rz: 0.092 * k },
          { y: 1.468, rx: 0.138 * s, rz: 0.08 },
          { y: 1.495, rx: 0.09, rz: 0.069 },
          { y: 1.522, rx: 0.06, rz: 0.059 },
        ];
  }

  /** Point of the surface at an angle (0 in front, towards +X) and a height. */
  at(a: number, y: number, out = 0): THREE.Vector3 {
    const { rings } = this;
    let i = 0;
    while (i < rings.length - 2 && y > rings[i + 1]!.y) i++;
    const [below, above] = [rings[i]!, rings[i + 1]!];
    const k = clamp((y - below.y) / (above.y - below.y), 0, 1);
    const p = onRing(below, a, out).lerp(onRing(above, a, out), k);
    p.y = y;
    return p;
  }

  outward = (p: THREE.Vector3) => new THREE.Vector3(p.x * 0.55, 0, p.z);

  /** Belt all the way around, at a height that may change with the angle. */
  belt(height: (a: number) => number, width: number, out: number, thickness: number, steps = 26) {
    const path = Array.from({ length: steps + 1 }, (_, i) => {
      const a = (i / steps) * Math.PI * 2;
      return this.at(a, height(a), out);
    });
    return ribbon(path, this.outward, width, thickness);
  }
}

function addCloth(
  b: GeometryBuilder,
  g: ReturnType<typeof cloth>,
  color: string | ((p: THREE.Vector3) => string),
  lining: string,
  o: AddOptions,
): void {
  b.add(g.outer, color, { faceVary: 0.04, ...o });
  b.add(g.lining, lining, { ...o, tile: FABRICS.cloth });
  b.add(g.edge, typeof color === 'string' ? mix(color, '#140b08', 0.3) : lining, o);
}

function buildTrunk(b: GeometryBuilder, look: Look, trunk: Trunk): void {
  const { rings } = trunk;
  const { leather, metal } = look;
  b.add(loft(rings.slice(0, 4), 18), look.pants, { ...fabric(look.pantsFabric), weights: torsoWeights });
  b.add(loft(rings.slice(3), 20), look.shirt, {
    ...fabric(look.shirtFabric),
    weights: torsoWeights,
    smooth: 0.15,
  });
  b.add(
    loft(
      [
        { y: 1.47, rx: 0.053, rz: 0.055, z: -0.008 },
        { y: 1.53, rx: look.face.woman ? 0.043 : 0.055, rz: 0.054, z: -0.004 },
        { y: 1.6, rx: look.face.woman ? 0.042 : 0.054, rz: 0.054, z: 0 },
      ],
      12,
    ),
    look.face.skin,
    { weights: only('neck'), roughness: 0.72, tile: FABRICS.skin, smooth: 0.7 },
  );

  // Belts: one for the trousers, and the gun belt hanging towards the holster.
  b.add(
    trunk.belt(() => 1.03, 0.03, 0.004, 0.006),
    leather,
    { ...LEATHER, weights: only('hips') },
  );
  const slope = (a: number) => 0.968 + Math.sin(a) * 0.026;
  b.add(trunk.belt(slope, 0.066, 0.011, 0.011), leather, { ...LEATHER, weights: only('hips') });
  for (const y of [-0.03, 0.03]) {
    b.add(
      trunk.belt((a) => slope(a) + y, 0.008, 0.02, 0.005),
      mix(leather, '#120a08', 0.35),
      { ...LEATHER, weights: only('hips') },
    );
  }
  if (!look.apron) {
    // Buckle: a horseshoe with its nails, open side down.
    const plate = trunk.at(0, slope(0), 0.028);
    b.add(new THREE.TorusGeometry(0.031, 0.0095, 7, 18, Math.PI * 1.42), metal, {
      ...METAL,
      at: [plate.x, plate.y + 0.002, plate.z],
      rot: [0, 0, -37.8],
      scale: [1, 1.06, 0.75],
      weights: only('hips'),
    });
    for (const s of [-1, 1]) {
      b.box(0.024, 0.014, 0.012, metal, {
        ...METAL,
        at: [plate.x + s * 0.024, plate.y - 0.029, plate.z],
        weights: only('hips'),
      });
    }
  }
  // Loops with cartridges as thick as a finger, wherever nothing covers the belt.
  const coat = look.coat && look.coatStyle !== 'poncho' && look.coatStyle !== 'jacket';
  const loops = coat
    ? [-27, -44, -61]
    : [44, 63, 82, 135, 154, 173, 192, 211, 230].filter((a) => !look.apron || a > 80);
  for (const angle of loops) {
    const a = angle * RAD;
    const p = trunk.at(a, slope(a), 0.026);
    const o = { ...METAL, weights: only('hips') };
    b.cylinder(0.0088, 0.0092, 0.04, 8, '#d9a441', { ...o, at: [p.x, p.y - 0.006, p.z] });
    b.add(new THREE.SphereGeometry(0.0084, 8, 5), '#a9683a', { ...o, at: [p.x, p.y + 0.015, p.z] });
    b.cylinder(0.0106, 0.0106, 0.014, 8, leather, {
      ...LEATHER,
      at: [p.x, p.y - 0.008, p.z],
      weights: only('hips'),
    });
  }
}

function buildVest(b: GeometryBuilder, look: Look, trunk: Trunk): void {
  if (!look.vest) return;
  const color = look.vest;
  const open = (y: number) =>
    (y < 1.22 ? 3 + (1.02 - Math.min(y, 1.02)) * 160 : 3 + ((y - 1.22) / 0.2) * 34) * RAD;
  const at = (u: number, v: number, inside: boolean) => {
    const a = u * Math.PI * 2;
    // Points at the front, straight at the back.
    const dip = Math.max(0, Math.cos(a)) ** 6 * 0.05;
    const y = lerp(0.995 - dip, 1.435, v);
    const gap = open(y);
    return trunk.at(gap + u * (Math.PI * 2 - gap * 2), y, inside ? 0.003 : 0.011);
  };
  addCloth(b, cloth(24, 8, at), color, mix(color, '#120a08', 0.4), {
    ...fabric(look.vestFabric),
    weights: torsoWeights,
  });
  // Lapels follow the opening.
  for (const s of [-1, 1]) {
    const path = Array.from({ length: 6 }, (_, i) => {
      const y = lerp(1.225, 1.44, i / 5);
      return trunk.at(s * (open(y) + 0.09), y, 0.012);
    });
    b.add(ribbon(path, trunk.outward, 0.03, 0.005), mix(color, '#120a08', 0.3), {
      ...fabric('cloth'),
      weights: torsoWeights,
    });
  }
  for (let i = 0; i < 4; i++) {
    const p = trunk.at(0.075, 1.03 + i * 0.05, 0.013);
    b.add(new THREE.SphereGeometry(0.0062, 6, 4), look.metal, {
      ...METAL,
      at: p.toArray(),
      weights: torsoWeights,
    });
  }
  if (look.chain) {
    const path = Array.from({ length: 9 }, (_, i) => {
      const k = i / 8;
      return trunk.at(lerp(0.08, 0.85, k), 1.13 - Math.sin(k * Math.PI) * 0.035, 0.0135);
    });
    b.add(ribbon(path, trunk.outward, 0.0055, 0.003), look.metal, { ...METAL, weights: torsoWeights });
  }
}

/** Strap over one shoulder down to the opposite hip, loaded with cartridges. */
function buildBandolier(b: GeometryBuilder, look: Look, trunk: Trunk, s: 1 | -1, out: number): void {
  const point = (k: number, back: boolean) => {
    const a = lerp(0.95, -1.25, k) * s;
    const y = lerp(1.43, 1.045, k);
    return trunk.at(back ? Math.PI - a : a, y, out);
  };
  const steps = 12;
  const front = Array.from({ length: steps + 1 }, (_, i) => point(i / steps, false));
  const rear = Array.from({ length: steps + 1 }, (_, i) => point(1 - i / steps, true));
  const over = trunk.at((Math.PI / 2) * s * 0.92, 1.462, out + 0.004);
  const under = trunk.at((-Math.PI / 2) * s, 1.03, out);
  const path = [over, ...front, under, ...rear, over.clone()];
  b.add(
    ribbon(path, (p) => new THREE.Vector3(p.x * 0.6, Math.max(0, p.y - 1.42) * 6, p.z), 0.05, 0.007),
    look.leather,
    {
      ...LEATHER,
      weights: torsoWeights,
    },
  );
  for (let i = 1; i < 15; i++) {
    const k = i / 15;
    const p = point(k, false);
    const q = point(k + 0.02, false);
    const outward = trunk.outward(p).normalize();
    p.addScaledVector(outward, 0.011);
    const along = q.sub(point(k, false)).normalize();
    // Cartridges lie across the strap.
    const across = along.clone().cross(outward);
    const g = new THREE.CylinderGeometry(0.0055, 0.0055, 0.04, 6);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), across));
    b.add(g, '#cf9f48', { ...METAL, at: p.toArray(), weights: torsoWeights });
  }
}

function buildNeck(b: GeometryBuilder, look: Look, trunk: Trunk): void {
  const chest = only('chest');
  const { scarf } = look;
  if (!scarf || look.scarfStyle === 'tie' || look.scarfStyle === 'cravat') {
    // Collar: a band around the neck and two points that fold over it.
    const band = (u: number, v: number, inside: boolean) => {
      const a = lerp(16, 344, u) * RAD;
      const r = lerp(0.066, 0.061, v) - (inside ? 0.004 : 0);
      return new THREE.Vector3(
        Math.sin(a) * r,
        lerp(1.482, 1.535 - Math.max(0, Math.cos(a)) * 0.014, v),
        Math.cos(a) * r - 0.004,
      );
    };
    addCloth(b, cloth(14, 1, band), look.shirt, mix(look.shirt, '#120a08', 0.35), {
      ...fabric('cloth'),
      weights: chest,
    });
    for (const s of [-1, 1]) {
      const flap = patch(2, 2, (u, v) => {
        const x = lerp(0.008, 0.052 - v * 0.012, u);
        const y = lerp(1.474 + u * 0.022 - (1 - u) * 0.004, 1.524, v);
        return new THREE.Vector3(x, y, 0.074 - u * u * 0.018 - v * 0.012);
      });
      b.add(flap, look.shirt, { ...fabric('cloth'), scale: [s, 1, 1], weights: chest });
    }
  }
  if (!scarf) return;
  const o: AddOptions = { ...fabric('cloth'), weights: torsoWeights, faceVary: 0.06 };
  if (look.scarfStyle === 'tie') {
    b.box(0.022, 0.02, 0.014, scarf, { ...o, at: [0, 1.476, 0.076], rot: [-20, 0, 0] });
    for (const s of [-1, 1]) {
      const path = Array.from({ length: 5 }, (_, i) =>
        trunk.at(s * (0.04 + i * 0.045), 1.468 - i * 0.026, 0.014),
      );
      b.add(ribbon(path, trunk.outward, 0.013, 0.003), scarf, o);
      b.add(
        patch(
          1,
          1,
          (u, v) =>
            new THREE.Vector3(
              s * lerp(0.004, 0.044, u),
              1.478 + (v - 0.5) * 0.026 * (0.4 + u),
              0.083 - u * 0.014,
            ),
        ),
        scarf,
        {
          ...o,
          scale: 1,
        },
      );
    }
    return;
  }
  if (look.scarfStyle === 'cravat') {
    const at = (u: number, v: number, inside: boolean) => {
      const a = lerp(-0.34, 0.34, u) * (0.55 + 0.45 * Math.sin(Math.PI * (0.2 + (1 - v) * 0.7)));
      const p = trunk.at(a, lerp(1.335, 1.488, v), (inside ? 0.006 : 0.02) + Math.cos(u * 18) * 0.0025);
      return p;
    };
    addCloth(b, cloth(8, 5, at), scarf, mix(scarf, '#120a08', 0.35), o);
    b.add(new THREE.OctahedronGeometry(0.0085, 1), look.metal, {
      ...METAL,
      at: trunk.at(0, 1.43, 0.026).toArray(),
      weights: only('chest'),
    });
    return;
  }
  if (look.scarfStyle === 'cowl') return buildCowl(b, look);
  // Bandana: a thick rumpled roll, knotted behind, with its point over the chest.
  const loose = look.scarfStyle === 'loose';
  const wrinkle = (a: number, y: number) => (noise(a * 2.6 + 9, y * 46, 21) - 0.5) * 0.017;
  const roll = (u: number, v: number, inside: boolean) => {
    const a = u * Math.PI * 2;
    const front = Math.max(0, Math.cos(a));
    const swell = Math.sin(v * Math.PI) ** 0.7;
    const r = 0.066 + swell * (loose ? 0.031 : 0.021) + front * 0.008 + (inside ? -0.012 : wrinkle(a, v));
    const y = lerp(1.448 - front * 0.012, (loose ? 1.558 : 1.545) - front * 0.016, v);
    return new THREE.Vector3(Math.sin(a) * r * 1.06, y, Math.cos(a) * r - 0.004);
  };
  addCloth(b, cloth(16, 5, roll, true), scarf, mix(scarf, '#120a08', 0.5), o);
  const length = loose ? 0.16 : 0.12;
  const width = loose ? 0.82 : 0.66;
  const drape = (u: number, v: number, inside: boolean) => {
    const point = 1 - Math.abs(u - 0.5) * 2;
    const y = lerp(1.462 - length * point, 1.478, v);
    const a = (u - 0.5) * 2 * width;
    return trunk.at(
      a,
      y,
      (inside ? 0.016 : 0.023) + wrinkle(a * 2, v * 2) * 0.5 + (1 - Math.abs(u - 0.5) * 2) * 0.006,
    );
  };
  addCloth(b, cloth(10, 4, drape), scarf, mix(scarf, '#120a08', 0.5), o);
  b.add(new THREE.OctahedronGeometry(0.018, 1), scarf, {
    ...o,
    at: [0.004, 1.49, -0.088],
    weights: only('chest'),
  });
  for (const s of [-1, 1]) {
    b.box(0.026, 0.075, 0.006, scarf, {
      ...o,
      at: [s * 0.02, 1.452, -0.1],
      rot: [12, 0, s * 20],
      weights: only('chest'),
    });
  }
}

/** Corners of a hem cut in square teeth: angle and depth of each column of cloth. */
function toothed(from: number, to: number, teeth: number, seed: number) {
  const steps = teeth * 2;
  return {
    cols: steps * 2 - 1,
    at: (u: number) => {
      const i = Math.round(u * (steps * 2 - 1));
      const edge = Math.floor((i + 1) / 2);
      const tooth = Math.floor(i / 2);
      const uneven = edge > 0 && edge < steps ? (hash(edge, seed) - 0.5) * 0.5 : 0;
      return {
        a: lerp(from, to, (edge + uneven) / steps) * RAD,
        cut: tooth % 2 ? 0.026 + hash(tooth, seed + 1) * 0.026 : hash(tooth, seed + 2) * 0.012,
      };
    },
  };
}

/** Hood lowered around the neck in thick folds, and a short cape down to the ribs. */
function buildCowl(b: GeometryBuilder, look: Look): void {
  const color = look.scarf!;
  const dark = mix(color, '#1a0808', 0.42);
  const chest = boneIndex('chest');
  const weights = (p: THREE.Vector3): Weights => {
    const arm = smoothstep(Math.abs(p.x), 0.15, 0.29) * 0.42;
    return [
      [chest, 1 - arm],
      [boneIndex(p.x > 0 ? 'upperArmL' : 'upperArmR'), arm],
    ];
  };
  const o: AddOptions = { ...fabric('cloth'), weights };
  const hem = toothed(180, 540, 15, 5);
  const cape = (u: number, v: number, inside: boolean) => {
    const { a, cut } = hem.at(u);
    const [s, c] = [Math.sin(a), Math.cos(a)];
    // Longer behind, and a point in front.
    const low = (c > 0 ? 1.13 - 0.05 * c ** 3 : 1.13 + 0.1 * c) + cut * (1 - v) ** 6;
    const y = lerp(low, 1.505, v ** 0.85);
    const k = clamp((1.505 - y) / 0.38, 0, 1);
    const slope = Math.sqrt(Math.min(1, k * 4.6));
    const wave = (Math.sin(a * 6 + 0.7) * 0.01 + Math.sin(a * 11) * 0.004) * k;
    const out = wave + k * 0.02 - (inside ? 0.01 : 0);
    return new THREE.Vector3(
      s * (lerp(0.07, 0.29, slope) + out),
      y,
      c * (lerp(0.07, c > 0 ? 0.142 : 0.128, slope) + out + (c < 0 ? 0.03 * k : 0.012 * k)),
    );
  };
  addCloth(b, cloth(hem.cols, 9, cape, true), color, dark, o);
  // Three folds, each one wider and lower than the one before, sagging over the chest.
  for (const [i, [r, y, thick, sag]] of (
    [
      [0.118, 1.47, 0.03, 0.05],
      [0.098, 1.505, 0.027, 0.034],
      [0.084, 1.54, 0.02, 0.022],
    ] as const
  ).entries()) {
    b.add(
      patch(30, 9, (u, v) => {
        const a = u * Math.PI * 2;
        const t = v * Math.PI * 2;
        const front = Math.max(0, Math.cos(a));
        const back = Math.max(0, -Math.cos(a));
        const k = thick * (1 + 0.2 * Math.sin(a * 3 + i * 2) + back * 0.3);
        const out = r + front * 0.012 + Math.cos(t) * k * 0.85;
        return new THREE.Vector3(
          Math.sin(a) * out * 1.12,
          y - front ** 1.4 * sag + back * 0.012 + Math.sin(t) * k + Math.sin(a * 2 + i) * 0.005,
          Math.cos(a) * out,
        );
      }),
      i % 2 ? mix(color, '#1a0808', 0.1) : color,
      { ...o, weights: only('chest') },
    );
  }
  // The hood itself hangs behind.
  addCloth(
    b,
    cloth(14, 8, (u, down, inside) => {
      const v = 1 - down;
      const a = lerp(105, 255, u) * RAD;
      const swell = Math.sin(v * Math.PI) ** 0.8;
      const middle = Math.sin(u * Math.PI);
      const r = 0.1 + swell * 0.05 * middle - (inside ? 0.012 : 0);
      return new THREE.Vector3(
        Math.sin(a) * r * 1.2,
        lerp(1.545, 1.36, v) + (1 - middle) * 0.06 * v,
        Math.cos(a) * r - 0.012,
      );
    }),
    mix(color, '#1a0808', 0.06),
    dark,
    { ...o, weights: only('chest') },
  );
}

function buildExtras(b: GeometryBuilder, look: Look, trunk: Trunk): void {
  if (look.badge) {
    const star = new THREE.CylinderGeometry(0.034, 0.034, 0.006, 10);
    deform(star, (p) => {
      const step = Math.round((Math.atan2(p.x, p.z) / Math.PI) * 5);
      if (Math.hypot(p.x, p.z) > 0.01 && step % 2) p.multiply(new THREE.Vector3(0.46, 1, 0.46));
    });
    star.rotateX(Math.PI / 2);
    const p = trunk.at(0.72, 1.345, 0.017);
    b.add(star, '#f2c14c', { ...METAL, at: p.toArray(), rot: [-6, 34, 8], weights: only('chest') });
    b.add(new THREE.SphereGeometry(0.0085, 8, 5), '#c98f2c', {
      ...METAL,
      at: trunk.at(0.72, 1.345, 0.02).toArray(),
      weights: only('chest'),
    });
  }
  if (look.suspenders) {
    for (const s of [-1, 1]) {
      const front = Array.from({ length: 8 }, (_, i) =>
        trunk.at(s * lerp(0.55, 0.85, i / 7), lerp(1.03, 1.43, i / 7), 0.005),
      );
      const back = Array.from({ length: 8 }, (_, i) =>
        trunk.at(s * lerp(2.2, 2.95, i / 7), lerp(1.43, 1.03, i / 7), 0.005),
      );
      const over = trunk.at(s * 1.5, 1.468, 0.008);
      b.add(
        ribbon(
          [...front, over, ...back],
          (p) => new THREE.Vector3(p.x * 0.5, Math.max(0, p.y - 1.42) * 6, p.z),
          0.032,
          0.005,
        ),
        look.suspenders,
        { ...LEATHER, weights: torsoWeights },
      );
    }
  }
  if (look.apron) {
    const at = (u: number, v: number, inside: boolean) => {
      const y = lerp(0.52, 1.35, v);
      const reach = (y > 1.08 ? lerp(62, 40, smoothstep(y, 1.08, 1.3)) : 62) * RAD;
      const a = lerp(-reach, reach, u);
      const p = trunk.at(a, Math.max(0.93, y), inside ? 0.022 : 0.029);
      if (y < 0.93) {
        p.z += (0.93 - y) * 0.1;
        p.x *= 1 + (0.93 - y) * 0.16;
        p.y = y;
      }
      return p;
    };
    addCloth(b, cloth(12, 12, at), look.apron, mix(look.apron, '#120a08', 0.35), {
      ...LEATHER,
      weights: skirtWeights,
    });
    b.add(
      trunk.belt(() => 1.075, 0.016, 0.028, 0.004),
      look.leather,
      { ...LEATHER, weights: torsoWeights },
    );
    for (const s of [-1, 1]) {
      const path = Array.from({ length: 6 }, (_, i) =>
        trunk.at(s * lerp(0.6, 0.95, i / 5), lerp(1.34, 1.46, i / 5), 0.022),
      );
      b.add(ribbon(path, trunk.outward, 0.02, 0.004), look.leather, { ...LEATHER, weights: torsoWeights });
    }
    b.box(0.085, 0.07, 0.006, mix(look.apron, '#120a08', 0.18), {
      ...LEATHER,
      at: trunk.at(0.1, 1.21, 0.033).toArray(),
      weights: torsoWeights,
    });
  }
  for (let i = 0; i < (look.bandoliers ?? 0); i++)
    buildBandolier(b, look, trunk, i ? -1 : 1, 0.017 + i * 0.012);
}

// ------------------------------------------------------------------ outer layers

/** Lower edge, flare at the hem and front opening of each coat, in degrees and metres. */
const COATS = {
  duster: { hem: 0.27, flare: 0.1, open: 17, collar: 0.075, cape: true },
  leather: { hem: 0.42, flare: 0.085, open: 20, collar: 0.055, cape: false },
  frock: { hem: 0.5, flare: 0.065, open: 15, collar: 0.045, cape: false },
  gown: { hem: 0.2, flare: 0.16, open: 7, collar: 0.05, cape: false },
  jacket: { hem: 0.985, flare: 0.014, open: 15, collar: 0.045, cape: false },
} as const;

function buildCoat(b: GeometryBuilder, look: Look, trunk: Trunk): void {
  if (!look.coat || look.coatStyle === 'poncho') return;
  const color = look.coat;
  const { hem, flare, open, collar, cape } = COATS[look.coatStyle];
  const skin = look.coatStyle === 'leather' ? LEATHER : fabric('coat');
  const fold = (a: number, y: number) =>
    y < 0.98 ? Math.sin(a * 9 + 0.6) * 0.011 * smoothstep(0.98 - y, 0, 0.4) : 0;
  const surface = (a: number, y: number, out: number) => {
    // Over the gun belt.
    const p = trunk.at(a, Math.max(0.95, y), out + 0.013 * (1 - smoothstep(y, 1, 1.08)));
    if (y < 0.95) {
      const k = (0.95 - y) / (0.95 - hem);
      const spread = 1 + (flare * k + fold(a, y)) / 0.16;
      p.set(p.x * spread, y, p.z * spread * (1 + 0.12 * k));
    }
    return p;
  };
  const at = (u: number, v: number, inside: boolean) => {
    const y = lerp(hem, 1.452, v);
    // The gun side is swept behind the holster, as whoever expects to draw would do.
    const swept = smoothstep(1.06 - y, 0, 0.16);
    const chest = smoothstep(y, 1.2, 1.44);
    const left = lerp(lerp(open, 27, chest), open + 12, swept) * RAD;
    const right = lerp(lerp(open, 27, chest), 128, swept) * RAD;
    const a = lerp(left, Math.PI * 2 - right, u);
    return surface(a, y, inside ? 0.014 : 0.024);
  };
  const rows = look.coatStyle === 'jacket' ? 8 : 16;
  addCloth(b, cloth(26, rows, at), color, look.lining, { ...skin, weights: skirtWeights });

  const dark = mix(color, '#120a08', 0.22);
  for (const s of [-1, 1]) {
    // Lapel: narrow at the waist, wide at the chest.
    const lapel = patch(2, 6, (u, v) => {
      const y = lerp(1.17, 1.455, v);
      const edge = lerp(open, 27, smoothstep(y, 1.2, 1.44)) * RAD;
      const width = 0.32 * Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.62) + 0.02;
      return trunk.at(edge + width * u, y, 0.03 + u * 0.004);
    });
    b.add(lapel, dark, { ...skin, scale: [s, 1, 1], weights: torsoWeights });
    // Pocket flaps; the one on the gun side stays behind, with the rest of the cloth.
    if (s > 0 && look.coatStyle !== 'jacket') {
      const flap = patch(4, 1, (u, v) => surface(lerp(0.85, 1.5, u), lerp(0.845, 0.89, v), 0.031));
      b.add(flap, dark, { ...skin, weights: skirtWeights });
    }
  }
  const neck = (u: number, v: number, inside: boolean) => {
    const a = lerp(38, 322, u) * RAD;
    const lean = v * (look.coatStyle === 'duster' ? 0.012 : 0.02);
    const r = 0.098 + lean - (inside ? 0.007 : 0);
    const y = 1.458 + v * collar * (1 - 0.25 * Math.max(0, Math.cos(a)));
    return new THREE.Vector3(Math.sin(a) * r * 1.06, y, Math.cos(a) * r * 0.92 - 0.008);
  };
  addCloth(b, cloth(14, 2, neck), dark, look.lining, { ...skin, weights: only('chest') });
  if (cape) {
    const cover = (u: number, v: number, inside: boolean) => {
      const a = lerp(34, 326, u) * RAD;
      const y = lerp(1.225 + 0.035 * Math.max(0, Math.cos(a)), 1.462, v);
      const p = trunk.at(a, y, (inside ? 0.03 : 0.038) + (1 - v) * 0.02);
      p.x *= 1 + (1 - v) * 0.12;
      return p;
    };
    addCloth(b, cloth(20, 5, cover), mix(color, '#d9c4a0', 0.05), look.lining, {
      ...skin,
      weights: only('chest'),
    });
  }
}

/** Covers the left arm and is thrown over the right shoulder, so the gun hand is free. */
function buildPoncho(b: GeometryBuilder, look: Look): void {
  if (!look.coat || look.coatStyle !== 'poncho') return;
  const color = look.coat;
  const band = mix(color, '#e2c896', 0.55);
  const edge = toothed(-38, 236, 13, 8);
  const at = (u: number, v: number, inside: boolean) => {
    // From the front right, over the chest and the left arm, to the back right.
    const { a, cut } = edge.at(u);
    const corner = Math.abs(Math.sin(a * 2)) * 0.05;
    const hem =
      0.96 - corner + (a < 0 ? -a * 0.32 : 0) + (a > Math.PI ? (a - Math.PI) * 0.18 : 0) + cut * (1 - v) ** 6;
    const y = lerp(hem, 1.5, v ** 0.9);
    const k = clamp((1.5 - y) / 0.5, 0, 1);
    const wave = Math.sin(a * 7) * 0.013 * k;
    const slope = Math.sqrt(Math.min(1, k * 5.2));
    const rx = lerp(0.082, 0.292, slope) + k * 0.05 + wave - (inside ? 0.008 : 0);
    const rz = lerp(0.082, 0.15, slope) + k * 0.05 + wave - (inside ? 0.008 : 0);
    const left = Math.max(0, Math.sin(a));
    return new THREE.Vector3(
      Math.sin(a) * lerp(lerp(0.082, 0.19, slope) + k * 0.03, rx, left),
      y + left * Math.sin(slope * Math.PI) * 0.012,
      Math.cos(a) * rz,
    );
  };
  const weights = (p: THREE.Vector3): Weights => {
    const arm = smoothstep(p.x, 0.13, 0.27) * 0.5;
    const low = smoothstep(1.3 - p.y, 0, 0.35) * (1 - arm) * 0.5;
    return [
      [boneIndex('chest'), 1 - arm - low],
      [boneIndex('upperArmL'), arm],
      [boneIndex('spine'), low],
    ];
  };
  const paint = (p: THREE.Vector3) => {
    const k = (p.y - 0.96) % 0.16;
    return k > 0.045 && k < 0.085 ? band : color;
  };
  addCloth(b, cloth(edge.cols, 11, at), paint, look.lining, { ...fabric('poncho'), weights });
  // The rest of the cloth, gathered on the gun shoulder.
  const heap = (u: number, v: number) => {
    const a = lerp(-0.5, 3.6, u);
    const r = 0.03 + noise(u * 5, v * 6, 31) * 0.014;
    const along = v * Math.PI * 2;
    return new THREE.Vector3(
      -0.128 + Math.cos(along) * r * 0.8,
      1.452 + Math.sin(a) * 0.034 + Math.sin(along) * r * 0.45,
      Math.cos(a) * 0.098,
    );
  };
  b.add(patch(12, 7, heap), color, { ...fabric('poncho'), weights: only('chest'), faceVary: 0.08 });
}

// ------------------------------------------------------------------ limbs

function buildArm(b: GeometryBuilder, look: Look, side: Side): void {
  const s = side === 'R' ? -1 : 1;
  const x = s * SHOULDER * look.shoulders;
  const k = (look.face.woman ? 0.98 : 1.02) * look.build;
  const weights = armWeights(side);
  const covered = look.coat && look.coatStyle !== 'poncho';
  const arm: Ring[] = [
    { y: 0.896, x, rx: 0.026 * k, rz: 0.031 * k },
    { y: 0.95, x, rx: 0.031 * k, rz: 0.036 * k },
    { y: 1.02, x, rx: 0.039 * k, rz: 0.043 * k },
    { y: 1.085, x, rx: 0.043 * k, rz: 0.047 * k, z: 0.002 },
    { y: 1.15, x, rx: 0.039 * k, rz: 0.044 * k, z: -0.003 },
    { y: 1.205, x, rx: 0.043 * k, rz: 0.049 * k },
    { y: 1.285, x, rx: 0.047 * k, rz: 0.055 * k, z: 0.002 },
    { y: 1.36, x: x + s * 0.002, rx: 0.05 * k, rz: 0.06 * k },
    { y: 1.405, x: x - s * 0.002, rx: 0.049 * k, rz: 0.056 * k },
    { y: 1.434, x: x - s * 0.02, rx: 0.042 * k, rz: 0.047 * k },
    { y: 1.45, x: x - s * 0.044, rx: 0.03, rz: 0.034 },
  ];
  const rolled = look.sleeves === 'rolled' && !covered;
  // Sleeves are looser than the arm, and gather at the elbow and over the cuff.
  const loose = (covered ? 0.0115 : 0.006) * (look.face.woman ? 0.8 : 1);
  const sleeve = arm
    .filter((r) => r.y > (rolled ? 1.12 : look.gloves ? 1 : 0))
    .map((r) => ({ ...r, rx: r.rx + loose, rz: r.rz + loose }));
  const color = covered ? look.coat! : look.shirt;
  const wear = covered ? (look.coatStyle === 'leather' ? LEATHER : fabric('coat')) : fabric('cloth');
  const g = loft(sleeve, 11);
  deform(g, (p) => {
    const crease = Math.sin(p.y * 105 + p.z * 40) * 0.0032 * Math.exp(-(((p.y - 1.14) / 0.09) ** 2));
    const slack = (noise(p.y * 24, p.z * 30 + s * 7, 41) - 0.5) * 0.006;
    p.x += (p.x - x) * (crease + slack) * 18;
    p.z *= 1 + (crease + slack) * 14;
  });
  b.add(g, color, { ...wear, weights, smooth: 0.12 });
  if (rolled) {
    b.add(loft(arm.slice(0, 5), 11), look.face.skin, {
      roughness: 0.7,
      tile: FABRICS.skin,
      weights,
      smooth: 0.5,
    });
    b.add(
      loft(
        [
          { y: 1.108, x, rx: 0.051 * k, rz: 0.055 * k },
          { y: 1.125, x, rx: 0.057 * k, rz: 0.061 * k },
          { y: 1.15, x, rx: 0.056 * k, rz: 0.061 * k },
        ],
        11,
      ),
      mix(color, '#120a08', 0.12),
      { ...wear, weights },
    );
  } else if (!look.gloves) {
    const cuff = covered ? 0.062 : 0.038;
    const r = covered ? 0.043 : 0.037;
    b.add(
      loft(
        [
          { y: 0.886, x, rx: r * k, rz: (r + 0.004) * k },
          { y: 0.886 + cuff * 0.5, x, rx: (r + 0.003) * k, rz: (r + 0.007) * k },
          { y: 0.886 + cuff, x, rx: (r + 0.004) * k, rz: (r + 0.008) * k },
        ],
        11,
      ),
      mix(color, '#120a08', 0.16),
      { ...wear, weights: only(`foreArm${side}`) },
    );
  }
  buildHand(b, look, side, x, s);
}

/** Tapered finger bone between two heights, slightly thicker at the knuckle. */
function phalanx(
  top: number,
  bottom: number,
  r0: number,
  r1: number,
  x: number,
  z: number,
): THREE.BufferGeometry {
  return loft(
    [
      { y: bottom, x, z, rx: r1 * 0.72, rz: r1 * 0.72 },
      { y: bottom + 0.005, x, z, rx: r1, rz: r1 },
      { y: top - 0.004, x, z, rx: r0, rz: r0 },
      { y: top + 0.003, x, z, rx: r0 * 0.9, rz: r0 * 0.9 },
    ],
    6,
  );
}

function buildHand(b: GeometryBuilder, look: Look, side: Side, x: number, s: number): void {
  const k = look.face.woman ? 0.88 : clamp(look.build, 0.95, 1.1);
  const { gloves } = look;
  const color = gloves ?? look.face.skin;
  const o: AddOptions = gloves
    ? { ...LEATHER, faceVary: 0.05 }
    : { roughness: 0.7, tile: FABRICS.skin, smooth: 0.25, faceVary: 0.02 };
  const hand = only(`hand${side}`);
  // Palm facing the body, thumb to the front.
  b.add(
    loft(
      [
        { y: 0.812, x, rx: 0.0115 * k, rz: 0.038 * k, square: 3 },
        { y: 0.83, x, rx: 0.0145 * k, rz: 0.041 * k, square: 3 },
        { y: 0.862, x, rx: 0.0165 * k, rz: 0.038 * k, square: 2.8 },
        { y: 0.89, x, rx: 0.0185 * k, rz: 0.028 * k },
        { y: 0.905, x, rx: 0.02 * k, rz: 0.026 * k },
      ],
      10,
    ),
    color,
    { ...o, weights: hand },
  );
  if (gloves) {
    // Gauntlet: tight at the wrist and flared up to the middle of the forearm.
    const cuff: AddOptions = { ...LEATHER, weights: only(`foreArm${side}`) };
    b.add(
      loft(
        [
          { y: 0.878, x, rx: 0.027 * k, rz: 0.032 * k },
          { y: 0.905, x, rx: 0.031 * k, rz: 0.036 * k },
          { y: 0.96, x, rx: 0.047 * k, rz: 0.052 * k },
          { y: 1.05, x, rx: 0.064 * k, rz: 0.069 * k },
          { y: 1.052, x, rx: 0.05 * k, rz: 0.055 * k },
        ],
        14,
      ),
      gloves,
      cuff,
    );
    for (const [y, r] of [
      [1.044, 0.063],
      [0.902, 0.031],
    ] as const) {
      b.add(
        loft(
          [
            { y: y - 0.011, x, rx: r * k, rz: (r + 0.005) * k },
            { y: y - 0.004, x, rx: (r + 0.005) * k, rz: (r + 0.01) * k },
            { y: y + 0.005, x, rx: (r + 0.005) * k, rz: (r + 0.01) * k },
            { y: y + 0.012, x, rx: r * k, rz: (r + 0.005) * k },
          ],
          14,
        ),
        mix(gloves, '#120a08', 0.25),
        cuff,
      );
    }
  }
  for (let i = 0; i < 4; i++) {
    const z = (0.0295 - i * 0.0197) * k;
    const r = [0.0104, 0.0108, 0.0104, 0.0094][i]! * k;
    const knuckle = 0.816 - [0.002, 0, 0.002, 0.007][i]!;
    const middle = knuckle - [0.036, 0.039, 0.037, 0.03][i]!;
    const end = middle - [0.036, 0.04, 0.037, 0.029][i]!;
    const trigger = i === 0 && side === 'R';
    b.add(phalanx(knuckle, middle, r, r * 0.92, x, z), color, {
      ...o,
      weights: only(trigger ? 'indexR' : `fingers${side}`),
    });
    b.add(phalanx(middle, end, r * 0.92, r * 0.74, x - s * 0.001, z), color, {
      ...o,
      weights: only(trigger ? 'indexR' : `tips${side}`),
    });
  }
  const thumb = (y: number, z: number, length: number, r: number, tilt: number, inward: number) =>
    b.add(phalanx(length / 2, -length / 2, r, r * 0.8, 0, 0), color, {
      ...o,
      at: [x - s * inward, y, z * k],
      rot: [-tilt, 0, s * -14],
      weights: hand,
    });
  thumb(0.86, 0.042, 0.046, 0.0115 * k, 38, 0.007);
  thumb(0.828, 0.0585, 0.036, 0.0098 * k, 14, 0.015);
}

function buildLeg(b: GeometryBuilder, look: Look, side: Side): void {
  const s = side === 'R' ? -1 : 1;
  const x = s * 0.1;
  const k = look.face.woman ? 0.95 : 0.5 + look.build * 0.5;
  const weights = legWeights(side);
  const trousers = loft(
    [
      { y: 0.33, x, rx: 0.053 * k, rz: 0.058 * k, z: -0.006 },
      { y: 0.375, x, rx: 0.058 * k, rz: 0.064 * k, z: -0.008 },
      { y: 0.405, x, rx: 0.075 * k, rz: 0.081 * k, z: -0.004 },
      { y: 0.46, x, rx: 0.081 * k, rz: 0.087 * k, z: 0.002 },
      { y: 0.55, x, rx: 0.077 * k, rz: 0.083 * k, z: 0.004 },
      { y: 0.66, x, rx: 0.079 * k, rz: 0.086 * k },
      { y: 0.78, x: x * 0.98, rx: 0.084 * k, rz: 0.091 * k },
      { y: 0.87, x: x * 0.93, rx: 0.086 * k, rz: 0.1 * k },
      { y: 0.94, x: x * 0.8, rx: 0.08 * k, rz: 0.098 * k },
    ],
    12,
  );
  deform(trousers, (p) => {
    const knee = Math.sin(p.y * 90 + p.x * 30) * 0.045 * Math.exp(-(((p.y - 0.47) / 0.08) ** 2));
    const slack = (noise(p.y * 16, p.z * 22 + s * 5, 51) - 0.5) * 0.07;
    p.x += (p.x - x) * (knee + slack);
    p.z *= 1 + knee + slack;
  });
  b.add(trousers, look.pants, { ...fabric(look.pantsFabric), weights, smooth: 0.12 });

  const shin = only(`shin${side}`);
  const foot = only(`foot${side}`);
  const boot = look.boots;
  const shaft = loft(
    [
      { y: 0.075, x, rx: 0.034, rz: 0.045, z: -0.012 },
      { y: 0.125, x, rx: 0.0355, rz: 0.045, z: -0.014 },
      { y: 0.19, x, rx: 0.044, rz: 0.052, z: -0.016 },
      { y: 0.27, x, rx: 0.0565 * k, rz: 0.063 * k, z: -0.013 },
      { y: 0.36, x, rx: 0.063 * k, rz: 0.07 * k, z: -0.008 },
      { y: 0.372, x, rx: 0.061 * k, rz: 0.068 * k, z: -0.008 },
    ],
    12,
  );
  // The top dips to the sides, as on every riding boot.
  deform(shaft, (p) => {
    if (p.y > 0.3) p.y += (Math.abs(p.z + 0.008) / 0.07) ** 2 * 0.036 - 0.014;
    if (p.y > 0.08 && p.y < 0.17) p.z += Math.sin(p.y * 120) * 0.002;
  });
  b.add(shaft, boot, { ...LEATHER, roughness: 0.5, weights: shin, smooth: 0.2 });
  // Folded top.
  const fold = loft(
    [
      { y: 0.312, x, rx: 0.069 * k, rz: 0.076 * k, z: -0.01 },
      { y: 0.318, x, rx: 0.075 * k, rz: 0.082 * k, z: -0.01 },
      { y: 0.35, x, rx: 0.073 * k, rz: 0.08 * k, z: -0.009 },
      { y: 0.385, x, rx: 0.07 * k, rz: 0.077 * k, z: -0.008 },
      { y: 0.391, x, rx: 0.062 * k, rz: 0.068 * k, z: -0.008 },
    ],
    14,
  );
  deform(fold, (p) => {
    if (p.y < 0.33) p.y -= Math.abs((p.x - x) / 0.07) ** 2 * 0.022;
  });
  b.add(fold, mix(boot, '#e0a878', 0.12), { ...LEATHER, weights: shin });
  // Foot, built along its length: heel, arch, ball and a broad round toe.
  const last = loft(
    [
      { y: -0.078, rx: 0.026, rz: 0.03, z: 0.045 },
      { y: -0.05, rx: 0.037, rz: 0.044, z: 0.052 },
      { y: 0.005, rx: 0.038, rz: 0.049, z: 0.056 },
      { y: 0.05, rx: 0.041, rz: 0.041, z: 0.05 },
      { y: 0.095, rx: 0.046, rz: 0.034, z: 0.042 },
      { y: 0.13, rx: 0.044, rz: 0.029, z: 0.038 },
      { y: 0.152, rx: 0.034, rz: 0.021, z: 0.034 },
      { y: 0.162, rx: 0.016, rz: 0.01, z: 0.03 },
    ],
    14,
  );
  deform(last, (p) => p.set(-p.x, Math.max(p.y < 0.03 ? 0.02 : 0.013, p.z), p.y));
  const onFoot: AddOptions = { ...LEATHER, at: [x, 0, 0], weights: foot };
  b.add(last, boot, { ...onFoot, roughness: 0.5 });
  // Steel over the toes and under the whole foot.
  const steel = mix(look.metal, '#8b919a', 0.85);
  const cap = loft(
    [
      { y: 0.098, rx: 0.049, rz: 0.037, z: 0.042 },
      { y: 0.132, rx: 0.047, rz: 0.032, z: 0.038 },
      { y: 0.156, rx: 0.037, rz: 0.024, z: 0.034 },
      { y: 0.168, rx: 0.018, rz: 0.012, z: 0.03 },
    ],
    14,
  );
  deform(cap, (p) => p.set(-p.x, Math.max(0.01, p.z), p.y));
  b.add(cap, steel, { ...onFoot, ...METAL });
  const sole = loft(
    [
      { y: 0, rx: 0.044, rz: 0.084, z: 0.086 },
      { y: 0.016, rx: 0.05, rz: 0.09, z: 0.084 },
      { y: 0.02, rx: 0.044, rz: 0.084, z: 0.084 },
    ],
    16,
  );
  b.add(sole, mix(steel, '#1c120d', 0.25), { ...onFoot, ...METAL });
  b.box(0.066, 0.026, 0.056, mix(steel, '#1c120d', 0.25), { ...onFoot, ...METAL, at: [x, 0.013, -0.048] });
  b.box(0.086, 0.018, 0.02, mix(boot, '#120a08', 0.35), {
    ...onFoot,
    at: [x, 0.083, 0.018],
    rot: [-28, 0, 0],
  });
  b.box(0.012, 0.013, 0.045, look.metal, { ...METAL, at: [x, 0.07, -0.096], weights: foot });
  b.cylinder(0.022, 0.022, 0.007, 8, look.metal, {
    ...METAL,
    at: [x, 0.07, -0.124],
    rot: [0, 0, 90],
    weights: foot,
  });

  if (look.chaps) {
    const leather = look.chaps;
    const at = (u: number, v: number, inside: boolean) => {
      const y = lerp(0.1, 0.93, v);
      // Around the outside of the leg, wide open behind the calf.
      const a = lerp(-52, 168, u) * RAD;
      const swell = 0.083 * k + (y > 0.6 ? (y - 0.6) * 0.075 : (0.6 - y) * 0.03);
      const r = swell - (inside ? 0.006 : 0) + Math.sin(a * 5 + y * 8) * 0.0025;
      return new THREE.Vector3(x * lerp(1, 0.93, v) + s * Math.sin(a) * r, y, Math.cos(a) * r * 1.09);
    };
    const g = cloth(12, 9, at);
    const o: AddOptions = { ...LEATHER, roughness: 0.75, weights };
    // Mirrored surfaces face inwards, so the right side swaps cloth and lining.
    if (s > 0) addCloth(b, g, leather, mix(leather, '#120a08', 0.35), o);
    else {
      const flip = (u: number, v: number, inside: boolean) => at(1 - u, v, inside);
      addCloth(b, cloth(12, 9, flip), leather, mix(leather, '#120a08', 0.35), o);
    }
    for (let i = 0; i < 17; i++) {
      const y = 0.13 + i * 0.044;
      const p = at(0.62, (y - 0.1) / 0.83, false);
      b.box(0.034, 0.008, 0.005, mix(leather, '#e8cfa0', 0.15), {
        ...LEATHER,
        at: [p.x + s * 0.013, p.y - 0.006, p.z],
        rot: [0, s * 34, s * (-26 - hash(i, 3) * 26)],
        weights,
        faceVary: 0.1,
      });
    }
  }
}

function buildHolster(b: GeometryBuilder, look: Look): void {
  const w = only('gunHolster');
  const x = -0.226;
  const o: AddOptions = { ...LEATHER, weights: w, faceVary: 0.05 };
  b.add(
    loft(
      [
        { y: 0.64, x, rx: 0.026, rz: 0.03, z: 0.024 },
        { y: 0.65, x, rx: 0.034, rz: 0.04, z: 0.022 },
        { y: 0.75, x, rx: 0.052, rz: 0.055, z: 0.014 },
        { y: 0.83, x, rx: 0.053, rz: 0.064, z: 0.006 },
      ],
      10,
    ),
    look.leather,
    o,
  );
  // Rim, straps and the piece that hangs it from the belt.
  const dark = mix(look.leather, '#120a08', 0.3);
  for (const [y, rx, rz, z] of [
    [0.822, 0.055, 0.066, 0.006],
    [0.7, 0.048, 0.051, 0.018],
  ] as const) {
    b.add(
      loft(
        [
          { y, x, rx, rz, z },
          { y: y + 0.016, x, rx: rx + 0.001, rz: rz + 0.002, z },
        ],
        10,
      ),
      dark,
      o,
    );
  }
  b.box(0.01, 0.17, 0.066, look.leather, { ...o, at: [x + 0.031, 0.885, 0.002], rot: [0, 0, 8] });
  b.add(new THREE.SphereGeometry(0.0085, 8, 5), look.metal, {
    ...METAL,
    at: [x - 0.05, 0.708, 0.018],
    weights: w,
  });
  const around = Array.from({ length: 15 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2;
    return new THREE.Vector3(-0.1 + Math.sin(a) * 0.084, 0.655, Math.cos(a) * 0.09);
  });
  b.add(
    ribbon(around, (p) => new THREE.Vector3(p.x + 0.1, 0, p.z), 0.03, 0.006),
    dark,
    { ...o, weights: only('thighR') },
  );
}

// ------------------------------------------------------------------ hat

function buildHat(b: GeometryBuilder, look: Look): void {
  if (look.bareheaded) return;
  const shape = look.hatShape;
  const w = only('hat');
  // Hats grow with the head, their brims a little less.
  const [bx, bz] = [shape.brim[0] * 0.86, shape.brim[1] * 0.86];
  const base = CHIN + HAT_LINE * HEIGHT;
  const roomy = look.hairStyle === 'shaved' ? 0 : 0.004;
  const [cx, cz] = [0.076 + roomy, 0.096 + roomy];
  const tilt = (shape.tilt ?? 0) * RAD;
  const place = (p: THREE.Vector3) => {
    p.applyAxisAngle(new THREE.Vector3(0, 0, 1), tilt);
    p.y += base;
    p.z -= 0.003;
    return p;
  };
  const felt: AddOptions = { ...fabric('felt'), weights: w, faceVary: 0.03 };
  const brim = (u: number, v: number, inside: boolean) => {
    const a = u * Math.PI * 2;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const ragged = shape.worn && v < 0.2 ? (hash(Math.round(u * 32), 7) - 0.5) * 0.012 * shape.worn : 0;
    const x = s * lerp(bx + ragged, cx * 0.94, v);
    const z = c * lerp(bz + ragged, cz * 0.94, v);
    const far = 1 - v;
    const sag = (c > 0 ? shape.dip[0] : shape.dip[1]) * c * c * far ** 1.7;
    const curl = shape.curl * Math.abs(s) ** 2.2 * far ** 2;
    const wave = (shape.worn ?? 0) * Math.sin(a * 3 + 1) * 0.007 * far;
    return place(new THREE.Vector3(x, curl - sag + wave - (inside ? 0.009 : 0), z));
  };
  const rim = cloth(32, 4, brim, true);
  b.add(rim.outer, look.hat, felt);
  b.add(rim.lining, mix(look.hat, '#120a08', 0.35), felt);
  b.add(rim.edge, mix(look.hat, '#120a08', 0.25), felt);

  const { height, taper, crease } = shape;
  const crown = (u: number, v: number) => {
    const a = u * Math.PI * 2;
    // Walls first, then the top closes towards the middle.
    const wall = Math.min(1, v / 0.72);
    const close = clamp((v - 0.72) / 0.28, 0, 1);
    const round = crease === 'round';
    const narrow = lerp(1, taper, round ? wall ** 2.4 : wall);
    const r = narrow * (1 - (round ? close ** 1.6 : close));
    const x = Math.sin(a) * cx * r;
    let z = Math.cos(a) * cz * r;
    let px = x;
    let y = height * (round ? wall * 0.82 + Math.sin((close * Math.PI) / 2) * 0.18 : wall);
    const top = smoothstep(wall, 0.45, 1);
    if (crease === 'cattleman') {
      // Two dents in front and a long crease along the top.
      px *= 1 - top * 0.34 * smoothstep(z, 0.01, 0.07);
      y -= top * Math.max(0, 0.032 - Math.abs(px) * 0.75) - top * (Math.abs(z) / 0.09) * 0.004;
    } else if (crease === 'pinch') {
      const dent = Math.abs(Math.sin(a * 2)) ** 3 * top * (1 - close);
      px *= 1 - dent * 0.26;
      z *= 1 - dent * 0.26;
      y += close * 0.012;
    } else if (crease === 'flat') y -= close * 0.006;
    if (shape.worn) y += (noise(x * 40, z * 40, 61) - 0.5) * 0.012 * shape.worn * top;
    return place(new THREE.Vector3(px, y, z));
  };
  b.add(patch(24, 9, crown), look.hat, { ...felt, smooth: 0.15 });
  const ring = (y: number, out: number) => (_: number, i: number) => {
    const a = (i / 24) * Math.PI * 2;
    const r = lerp(1, taper, crease === 'round' ? 0 : y / height);
    return place(new THREE.Vector3(Math.sin(a) * (cx * r + out), y, Math.cos(a) * (cz * r + out)));
  };
  const band = Array.from({ length: 25 }, (_, i) => ring(0.017, 0.0005)(0, i));
  b.add(
    ribbon(band, (p) => new THREE.Vector3(p.x, 0, p.z), 0.026, 0.004),
    look.hatBand,
    {
      ...fabric('cloth'),
      weights: w,
    },
  );
  if (shape.concho) {
    for (let i = 0; i < 8; i++) {
      const p = ring(0.017, 0.006)(0, i * 3);
      b.cylinder(0.009, 0.009, 0.004, 8, look.metal, {
        ...METAL,
        at: p.toArray(),
        rot: [90, 0, -(i * 45)],
        weights: w,
      });
    }
  }
  if (shape.feather) {
    for (const [i, lean] of [18, 32].entries()) {
      const quill = patch(2, 6, (u, v) => {
        const width = Math.sin(Math.min(1, v * 1.1 + 0.12) * Math.PI) * 0.013;
        return new THREE.Vector3((u - 0.5) * 2 * width, v * (0.125 - i * 0.03), -v * v * 0.05);
      });
      for (const turn of [90, -90]) {
        b.add(quill.clone(), i ? mix(shape.feather, '#120a08', 0.35) : shape.feather, {
          ...fabric('hair'),
          at: place(new THREE.Vector3(cx + 0.006, 0.012, -0.014 - i * 0.012)).toArray(),
          rot: [-lean, turn, 0],
          weights: w,
          scale: turn > 0 ? 1 : [1, 1, -1],
        });
      }
    }
  }
}

// ------------------------------------------------------------------ assembly

/** A character is one mesh per piece that can come off, all moved by the same skeleton. */
export type CharacterPart = 'body' | 'hat' | BodyPart;
export const OUTLINE = 'outline';

const bones = (...names: BoneName[]) => names.map(boneIndex);
const HAT = bones('hat');
const HEAD = bones('head');
/** Arms separate halfway up the upper arm and legs at the knee, where the mesh has a ring. */
const LIMBS: [CharacterPart, number[], number][] = [
  ['gunArm', bones('foreArmR', 'handR', 'fingersR', 'tipsR', 'indexR'), 0.4],
  ['offArm', bones('foreArmL', 'handL', 'fingersL', 'tipsL'), 0.4],
  ['gunLeg', bones('shinR', 'footR'), 0.9],
  ['offLeg', bones('shinL', 'footL'), 0.9],
];

/** Shadow that the parts cast on each other, and the dust of the road. */
function grade(look: Look) {
  const dirt = new THREE.Color('#b98c5c');
  return (p: THREE.Vector3, normal: THREE.Vector3, color: THREE.Color) => {
    const reach = Math.abs(p.x);
    let light = 1 - Math.max(0, -normal.y) * 0.32;
    // Under the arms, between the legs, under the chin and under the hat.
    light *=
      1 -
      0.36 *
        smoothstep(reach, 0.11, 0.17) *
        (1 - smoothstep(reach, 0.17, 0.2)) *
        smoothstep(p.y, 1.08, 1.3) *
        (1 - smoothstep(p.y, 1.4, 1.46));
    light *=
      1 -
      0.4 *
        (1 - smoothstep(reach, 0.02, 0.07)) *
        smoothstep(p.y, 0.55, 0.86) *
        (1 - smoothstep(p.y, 0.86, 0.95));
    light *= 1 - 0.34 * Math.exp(-(((p.y - 1.535) / 0.03) ** 2)) * (reach < 0.08 ? 1 : 0);
    const hat = CHIN + HAT_LINE * HEIGHT;
    if (reach < 0.09 && p.y > 1.6 && p.y < hat) light *= 1 - 0.3 * smoothstep(p.y, hat - 0.045, hat);
    // Black cloth is never fully black in the sun.
    color.r = 0.011 + color.r * 0.989;
    color.g = 0.009 + color.g * 0.991;
    color.b = 0.009 + color.b * 0.991;
    color.multiplyScalar(light);
    const dust = look.dust * (0.62 * (1 - smoothstep(p.y, 0.02, 0.5)) + 0.16 * Math.max(0, normal.y));
    if (dust > 0) color.lerp(dirt, dust * (0.55 + 0.45 * noise(p.x * 30, p.y * 30 + p.z * 20, 71)));
  };
}

const cache = new Map<string, THREE.Group>();

/** Original low-poly gunslinger with a real skeleton, built once per look and then cloned. */
export function characterTemplate(appearance: Appearance): THREE.Group {
  const key = appearanceKey(appearance);
  const cached = cache.get(key);
  if (cached) return cached;
  const look = lookOf(appearance);
  const trunk = new Trunk(look);
  const b = new GeometryBuilder();
  b.grade = grade(look);
  b.soft = 0.85;
  buildTrunk(b, look, trunk);
  buildVest(b, look, trunk);
  buildExtras(b, look, trunk);
  buildNeck(b, look, trunk);
  buildCoat(b, look, trunk);
  buildPoncho(b, look);
  for (const side of ['R', 'L'] as const) {
    buildArm(b, look, side);
    buildLeg(b, look, side);
  }
  buildHolster(b, look);
  buildHead(b, look, appearance.face);
  buildLongHair(b, look);
  buildHat(b, look);

  b.warp(stylize(look.shoulders));

  const root = new THREE.Group();
  root.name = `character-${appearance.character}`;
  const skeletonBones = createBones(look.shoulders);
  root.add(skeletonBones[0]!);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(skeletonBones);
  const parts = b.split<CharacterPart>((weight) => {
    if (weight(HAT).min > 0.9) return 'hat';
    if (weight(HEAD).min > 0.9) return 'head';
    return LIMBS.find(([, limb, least]) => weight(limb).max > least)?.[0] ?? 'body';
  });
  for (const [part, geometry] of parts) {
    const material =
      part === 'head' ? dressMaterial(headTexture(look, appearance.face), 1.12) : characterMaterial;
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.name = part;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const line = new THREE.SkinnedMesh(geometry, outlineMaterial);
    line.name = OUTLINE;
    mesh.add(line);
    for (const m of [mesh, line]) {
      m.bind(skeleton, new THREE.Matrix4());
      // Falls and close-ups move vertices outside the rest-pose bounds.
      m.frustumCulled = false;
    }
    root.add(mesh);
  }
  cache.set(key, root);
  return root;
}
