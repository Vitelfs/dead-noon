import * as THREE from 'three';
import { FABRICS, paintFabric, tileOf, type Tile } from '../assets/fabrics.ts';
import {
  type AddOptions,
  cloth,
  GeometryBuilder,
  lock,
  loft,
  patch,
  type Weights,
} from '../assets/GeometryBuilder.ts';
import { hash, mix, noise, Painter } from '../assets/Painter.ts';
import type { Face, Look } from './looks.ts';
import { boneIndex } from './rig.ts';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const RAD = Math.PI / 180;

export const CHIN = 1.549;
export const HEIGHT = 0.208;
/** Where the hat sits, from the chin (0) to the top (1). */
const HAT_LINE = 0.765;

/** Reads a profile given as [position, value] pairs, with rounded transitions. */
function curve(points: readonly (readonly [number, number])[], t: number): number {
  let i = 0;
  while (i < points.length - 2 && t > points[i + 1]![0]) i++;
  const [a, b] = [points[i]!, points[i + 1]!];
  const k = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
  return lerp(a[1], b[1], k);
}
const bump = (d: number, width: number) => Math.exp(-((d / width) ** 2));

const FRONT = [
  [0, 0.066],
  [0.05, 0.079],
  [0.11, 0.08],
  [0.17, 0.0755],
  [0.21, 0.08],
  [0.25, 0.08],
  [0.3, 0.0765],
  [0.46, 0.08],
  [0.52, 0.0795],
  [0.6, 0.086],
  [0.74, 0.083],
  [0.88, 0.066],
  [0.96, 0.035],
  [1, 0],
] as const;
const BACK = [
  [0, 0.03],
  [0.2, 0.052],
  [0.4, 0.076],
  [0.62, 0.089],
  [0.8, 0.08],
  [0.92, 0.055],
  [1, 0],
] as const;
const SIDE = [
  [0, 0.034],
  [0.06, 0.048],
  [0.16, 0.0585],
  [0.3, 0.064],
  [0.42, 0.0665],
  [0.6, 0.068],
  [0.74, 0.0675],
  [0.88, 0.054],
  [0.96, 0.03],
  [1, 0],
] as const;

/** Surface of the head: `a` turns from the face (0) towards +X, `h` climbs from chin to top. */
export function onHead(face: Face, a: number, h: number, out = 0): THREE.Vector3 {
  const lower = 1 - smoothstep(h, 0.12, 0.5);
  const side = curve(SIDE, h) * lerp(1, face.jaw, lower) - face.age * 0.004 * bump(h - 0.27, 0.09);
  const [s, c] = [Math.sin(a), Math.cos(a)];
  // The face is flatter than an ellipse, and the skull behind it is not.
  const square = c > 0 ? 0.86 : 1;
  const x = Math.sign(s) * Math.abs(s) ** square * side;
  let z = Math.sign(c) * Math.abs(c) ** square * curve(c > 0 ? FRONT : BACK, h);
  if (c > 0) {
    const w = Math.abs(x);
    z += (face.chin - 1) * 0.05 * bump(h - 0.05, 0.08) * bump(w, 0.03);
    // Nose: starts between the eyes and ends over the lip.
    const along = clamp((0.56 - h) / 0.24, 0, 1);
    const tip = h < 0.32 ? smoothstep(h, 0.265, 0.32) : 1;
    z += 0.0265 * face.nose * along ** 1.15 * tip * bump(w, 0.009 + along * 0.0078 * face.nose);
    // Eye sockets, brow ridge and cheekbones.
    z -= 0.0075 * bump(w - 0.029, 0.014) * bump(h - 0.495, 0.055);
    z += (face.woman ? 0.0015 : 0.0062) * bump(w - 0.026, 0.024) * bump(h - 0.585, 0.035);
    z += 0.0035 * bump(w - 0.045, 0.016) * bump(h - 0.4, 0.07);
    z += (face.woman ? 0.0035 : 0.002) * bump(w, 0.017) * bump(h - 0.225, 0.045);
  }
  const p = new THREE.Vector3(x, CHIN + h * HEIGHT, z);
  if (out) {
    const outward = new THREE.Vector3(x / 0.068, clamp((h - 0.62) * 2, -0.4, 1.4), z / 0.085).normalize();
    p.addScaledVector(outward, out);
  }
  return p;
}

// ------------------------------------------------------------------ painting

const W = 256;
const FACE_H = 128;
/** Horizontal pixels per metre on the face. */
const PX = 545;

const CX = W / 2;

const FACE_TILE: Tile = [0, 0.5, 1, 0.5];
export const HAIR_TILE = tileOf(0, 0, 128, 128, W, W);
export const MASK_TILE = tileOf(128, 0, 128, 128, W, W);

/** Paints skin and expression. Everything is measured in metres from the middle of the face. */
function paintFace(p: Painter, face: Face): void {
  const { skin, hair, brows } = face;
  const deep = mix(skin, '#2a0f0a', 0.42);
  const shade = mix(skin, '#5a2418', 0.3);
  const light = mix(skin, '#ffe6c2', 0.3);
  const Y0 = FACE_H;
  const at = (x: number, h: number): [number, number] => [CX + x * PX, Y0 + h * FACE_H];
  const seed = skin.charCodeAt(1) + hair.charCodeAt(3);

  p.fill(0, Y0, W, FACE_H, (u, v, x, y) => {
    const tone = noise(u * 26, v * 14, seed) * 0.6 + hash(x, y, seed) * 0.4;
    return [mix(tone > 0.5 ? light : shade, skin, 1 - Math.abs(tone - 0.5) * 0.3), 1];
  });
  const oval = (x: number, h: number, rx: number, rh: number, color: string, alpha: number, soft = 0.8) => {
    for (const s of x ? [-1, 1] : [1]) p.ellipse(...at(s * x, h), rx * PX, rh * FACE_H, color, alpha, soft);
  };
  // Broad light and shadow, as the sun from above would leave them.
  oval(0, 0.72, 0.04, 0.1, light, 0.4);
  oval(0.036, 0.4, 0.018, 0.05, light, 0.42);
  oval(0.04, 0.35, 0.016, 0.06, mix(skin, '#b8412c', 0.4), 0.3);
  oval(0.05, 0.26, 0.02, 0.13, shade, 0.35 + face.age * 0.4);
  oval(0.0665, 0.58, 0.016, 0.14, shade, 0.5);
  p.fill(0, Y0, W, 12, (_, v) => [deep, 0.5 * (1 - v)]);
  oval(0.03, 0.5, 0.0215, 0.062, deep, face.woman ? 0.34 : 0.5, 0.7);

  // Beard shadow, thicker over the lip and along the jaw.
  const stubble = Math.max(face.stubble ?? 0, face.facialHair === 'full' ? 1 : 0);
  if (stubble) {
    const root = mix(skin, hair, 0.72);
    p.fill(0, Y0, W, FACE_H, (_, v, px, py) => {
      const x = Math.abs(px - CX) / PX;
      if (x > 0.092) return null;
      const top = x < 0.024 ? 0.3 : 0.24 + clamp((x - 0.024) / 0.05, 0, 1) ** 1.6 * 0.2;
      const lips = Math.hypot(x / 0.019, (v - 0.205) / 0.042) < 1;
      const depth = (top - v) / 0.07 + (hash(px, py, seed) - 0.5) * 1.1;
      return lips || depth < 0.35 ? null : [root, Math.min(1, depth) * (0.3 + stubble * 0.4)];
    });
  }

  // Nose: lit bridge, shaded sides, nostrils.
  p.stroke([at(0, 0.56), at(0, 0.36)], 3, light, 0.45);
  for (const s of [-1, 1]) {
    p.stroke([at(s * 0.0095, 0.56), at(s * 0.0085, 0.46), at(s * 0.0135, 0.35)], 2, shade, 0.65);
    p.ellipse(...at(s * 0.0125 * face.nose, 0.322), 3.2 * face.nose, 3, shade, 0.7);
    p.ellipse(...at(s * 0.0072 * face.nose, 0.3), 2.3, 1.5, mix(deep, '#120605', 0.6), 0.95);
  }
  p.ellipse(...at(0, 0.335), 2.6, 2.6, light, 0.7);
  p.stroke([at(-0.009, 0.285), at(0.009, 0.285)], 2, shade, 0.7);

  // Eyes, a pixel at a time: lid, white, iris, light.
  const open = lerp(0.066, 0.034, face.squint);
  const ink = mix(deep, '#0c0504', 0.75);
  const [halfW, halfH] = [0.0172 * PX, open * FACE_H];
  for (const s of [-1, 1]) {
    const [ex, ey] = at(s * 0.0312, 0.492);
    const lidY = (k: number) => (1 - k * k) * halfH * 0.95;
    for (let dx = -Math.ceil(halfW); dx <= halfW; dx++) {
      const k = dx / halfW;
      // The outer corner sits a little higher.
      const slant = s * k * (face.woman ? 1.5 : 0.7);
      const [top, bottom] = [lidY(k) + slant, -lidY(k) * 0.62 + slant];
      for (let dy = Math.round(bottom); dy <= Math.round(top); dy++) {
        p.blend(ex + dx, ey + dy, dy > top - 1.5 ? '#b9a596' : '#efe6da');
      }
      p.blend(ex + dx, ey + Math.round(top) + 1, ink);
      if (face.woman || Math.abs(k) > 0.55) p.blend(ex + dx, ey + Math.round(top) + 2, ink, 0.8);
      p.blend(ex + dx, ey + Math.round(bottom) - 1, deep, 0.75);
      // Fold of the upper lid.
      p.blend(ex + dx, ey + Math.round(top) + 4 + Math.round(face.squint < 0.4 ? 1 : 0), deep, 0.55);
    }
    for (let dy = -6; dy <= 6; dy++) {
      for (let dx = -6; dx <= 6; dx++) {
        const r = Math.hypot(dx, dy);
        const slack = dy > lidY(0) || dy < -lidY(0) * 0.66;
        if (r > 5.2 || slack) continue;
        p.blend(
          ex + dx,
          ey + dy,
          r < 2.2 ? '#0d0706' : r > 4.2 ? mix(face.eyes, '#0d0706', 0.55) : face.eyes,
        );
      }
    }
    for (const d of [-1, -2]) p.blend(ex + d, ey + Math.min(3, Math.round(halfH * 0.5)), '#ffffff');
    if (face.woman) {
      const [ox, oy] = [ex + s * halfW, ey + 1.5];
      p.stroke(
        [
          [ox - s, oy],
          [ox + s * 3, oy + 3],
        ],
        1.4,
        ink,
        0.95,
      );
      if (face.makeup) p.ellipse(ex + s * 1.5, ey + halfH + 4, 9, 4, face.makeup, 0.5, 0.6);
    }
    // Brows tell most of the mood.
    const [inner, outer] = [0.612 - face.frown * 0.045, 0.626 + face.frown * 0.022];
    const thick = face.woman ? 3.6 : 7.5;
    const arch = face.woman ? 0.03 : 0.014;
    p.stroke(
      [at(s * 0.0125, inner), at(s * 0.027, (inner + outer) / 2 + arch), at(s * 0.051, outer - 0.012)],
      thick,
      brows,
      0.95,
    );
    p.stroke(
      [at(s * 0.0125, inner + 0.012), at(s * 0.024, (inner + outer) / 2 + arch + 0.014)],
      face.woman ? 2 : 3.4,
      brows,
      0.8,
    );
    if (face.frown > 0.35)
      p.stroke([at(s * 0.0058, 0.575), at(s * 0.0068, 0.63)], 1.2, deep, face.frown * 0.7);
  }

  // Mouth.
  const corner = (s: number) => face.smile * 0.02 + (s > 0 ? (face.smirk ?? 0) * 0.026 : 0);
  const half = face.woman ? 0.0195 : 0.0215;
  const mouth = 0.205;
  p.ellipse(...at(0, mouth + 0.016), half * PX * 0.82, 3, face.lips, 0.9);
  p.ellipse(...at(0, mouth - 0.02), half * PX * 0.68, face.woman ? 4 : 3, mix(face.lips, light, 0.28), 0.9);
  p.stroke(
    [
      at(-half, mouth + corner(-1)),
      at(-0.009, mouth - 0.001),
      at(0.009, mouth - 0.001),
      at(half, mouth + corner(1)),
    ],
    1.5,
    mix(ink, face.lips, 0.2),
    0.95,
  );
  oval(0, 0.145, 0.013, 0.018, shade, 0.7, 0.5);
  if (face.smirk)
    p.stroke([at(half + 0.004, mouth - 0.01), at(half + 0.006, mouth + 0.045)], 1.3, shade, face.smirk);

  // What the years and the fights left.
  if (face.age > 0.2) {
    const k = face.age;
    for (const s of [-1, 1]) {
      p.stroke([at(s * 0.0165, 0.33), at(s * 0.025, 0.255), at(s * 0.0275, 0.19)], 1.6, deep, 0.6 * k);
      p.stroke([at(s * 0.019, 0.435), at(s * 0.03, 0.42), at(s * 0.04, 0.435)], 1.4, deep, 0.5 * k);
      for (const d of [-0.028, 0, 0.028]) {
        p.stroke([at(s * 0.0475, 0.5 + d * 0.4), at(s * 0.0565, 0.5 + d)], 1.1, deep, 0.55 * k);
      }
    }
    for (const h of [0.655, 0.69]) {
      p.stroke([at(-0.03, h), at(0, h + 0.012), at(0.03, h)], 1.2, deep, 0.4 * k);
    }
  }
  if (face.freckles) {
    for (let i = 0; i < 46; i++) {
      const x = (hash(i, 1, 5) - 0.5) * 0.096;
      p.blend(...at(x, 0.36 + hash(i, 2, 5) * 0.09), mix(skin, '#8c3d17', 0.6), 0.75);
    }
  }
  const scar = mix(skin, '#f2b9a2', 0.55);
  const slash = (points: [number, number][]) => {
    p.stroke(
      points.map(([x, h]) => at(x, h)),
      3,
      mix(skin, '#7c2417', 0.5),
      0.75,
    );
    p.stroke(
      points.map(([x, h]) => at(x, h)),
      1.2,
      scar,
      1,
    );
  };
  if (face.scar === 'cheek')
    slash([
      [0.02, 0.43],
      [0.036, 0.35],
      [0.045, 0.24],
    ]);
  if (face.scar === 'brow')
    slash([
      [-0.022, 0.69],
      [-0.03, 0.57],
      [-0.041, 0.4],
    ]);
  if (face.scar === 'lip')
    slash([
      [0.008, 0.31],
      [0.013, 0.2],
      [0.012, 0.13],
    ]);
  if (face.facialHair === 'pencil') {
    for (const s of [-1, 1]) p.stroke([at(s * 0.003, 0.262), at(s * 0.02, 0.246)], 2.2, hair, 0.95);
  }
}

export function headTexture(look: Look, mask: string | null): THREE.DataTexture {
  const p = new Painter(W, W);
  paintFace(p, look.face);
  paintFabric(p, 'hair', 0, 0);
  if (mask === 'skull') {
    // The mask is cloth with a skull painted on it, so it folds and frays like cloth.
    p.fill(128, 0, 128, 128, (u, v, x, y) => {
      const k = 0.82 + noise(u * 9, v * 9, 3) * 0.12 + (hash(x, y) - 0.5) * 0.08;
      return [mix('#17120f', '#efe6d2', k), 1];
    });
  } else paintFabric(p, 'cloth', 128, 0);
  const texture = p.texture();
  // Brush strokes, not pixels.
  texture.magFilter = THREE.LinearFilter;
  return texture;
}

// ------------------------------------------------------------------ geometry

/** Closer together around the features, wider at the back. */
const COLUMNS = [0, 5, 10, 16, 23, 31, 40, 52, 66, 84, 105, 130, 155, 180];
const ANGLES = [
  ...COLUMNS.slice(1)
    .reverse()
    .map((a) => -a),
  ...COLUMNS,
].map((a) => a * RAD);
const ROWS = [
  0, 0.05, 0.11, 0.165, 0.205, 0.24, 0.27, 0.3, 0.335, 0.38, 0.43, 0.48, 0.53, 0.58, 0.64, 0.72, 0.82, 0.92,
  1,
];

const only = (bone: 'head' | 'chest'): Weights => [[boneIndex(bone), 1]];

export function buildHead(b: GeometryBuilder, look: Look, mask: string): void {
  const { face } = look;
  const head = only('head');
  const angle = (u: number) => ANGLES[Math.round(u * (ANGLES.length - 1))]!;
  const row = (v: number) => ROWS[Math.round(v * (ROWS.length - 1))]!;
  const skin: AddOptions = { weights: head, faceVary: 0, roughness: 0.72, smooth: 0.72 };
  b.add(
    patch(
      ANGLES.length - 1,
      ROWS.length - 1,
      (u, v) => onHead(face, angle(u), row(v)),
      // Painted by width, so the drawing does not stretch around the cheeks.
      (u, v) => {
        const a = angle(u);
        const x = onHead(face, a, row(v)).x;
        const flat = Math.abs(a) < 75 * RAD ? (x * PX) / W : 0;
        const wrap = a / (2 * Math.PI);
        const k = smoothstep(Math.abs(a), 40 * RAD, 75 * RAD);
        return [
          FACE_TILE[0] + (0.5 + lerp(flat, wrap * 0.95, k)) * FACE_TILE[2],
          FACE_TILE[1] + (0.004 + row(v) * 0.992) * FACE_TILE[3],
        ];
      },
    ),
    '#ffffff',
    { ...skin, ownUv: true },
  );
  // Underside of the jaw, back to the neck.
  b.add(
    patch(12, 1, (u, v) => {
      const p = onHead(face, (u - 0.5) * 2 * 130 * RAD, 0);
      return v ? p : new THREE.Vector3(p.x * 0.7, CHIN - 0.004, Math.min(p.z, 0.02));
    }),
    mix(face.skin, '#3a1510', 0.35),
    { ...skin, smooth: 0 },
  );
  for (const s of [-1, 1]) {
    const ear = loft(
      [
        { y: -0.029, rx: 0.006, rz: 0.007, z: 0.005 },
        { y: -0.012, rx: 0.01, rz: 0.013, z: 0.001 },
        { y: 0.011, rx: 0.012, rz: 0.02, z: -0.004 },
        { y: 0.025, rx: 0.01, rz: 0.017, z: -0.005 },
        { y: 0.032, rx: 0.004, rz: 0.008, z: -0.005 },
      ],
      7,
    );
    b.add(ear, mix(face.skin, '#8c2f20', 0.12), {
      at: [s * 0.0735, CHIN + 0.45 * HEIGHT, -0.008],
      rot: [8, s * 30, s * -12],
      ...skin,
      smooth: 0.3,
    });
  }
  buildHair(b, look);
  if (mask === 'bandana') buildBandana(b, look);
  else if (mask === 'skull') buildSkull(b, look);
  else buildFacialHair(b, look);
}

/** Lock or beard: a volume over the head that fades into it at the edges. */
function tuft(
  b: GeometryBuilder,
  face: Face,
  color: string,
  [a0, a1]: readonly [number, number],
  bottom: (a: number) => number,
  top: (a: number) => number,
  thickness: (u: number, v: number) => number,
  cols = 14,
  rows = 5,
): void {
  const at = (u: number, v: number) => {
    const a = lerp(a0, a1, u) * RAD;
    const h = lerp(bottom(a), top(a), v);
    const out = thickness(u, v) * (0.82 + hash(Math.round(u * cols), Math.round(v * rows), 9) * 0.36);
    // Below the chin it keeps hanging instead of following the throat.
    const p = onHead(face, a, Math.max(0, h), out);
    if (h < 0) p.y += h * HEIGHT;
    return p;
  };
  b.add(patch(cols, rows, at), color, {
    weights: only('head'),
    tile: HAIR_TILE,
    faceVary: 0.07,
    roughness: 0.82,
    smooth: 0.25,
  });
}

function buildFacialHair(b: GeometryBuilder, look: Look): void {
  const { face } = look;
  const { facialHair: style, hair } = face;
  if (!style || style === 'pencil') return;
  const head = only('head');
  const lock = (points: [number, number, number][], r: number) => {
    // Each point: angle in degrees, height on the face and relative thickness.
    const path = points.map(([a, h, k]) => ({ p: onHead(face, a * RAD, Math.max(0, h), r * k * 0.6), k, h }));
    for (const x of path) if (x.h < 0) x.p.y += x.h * HEIGHT;
    for (let i = 0; i < path.length - 1; i++) {
      const [from, to] = [path[i]!, path[i + 1]!];
      const d = new THREE.Vector3().subVectors(to.p, from.p);
      const g = new THREE.CylinderGeometry(r * to.k, r * from.k, d.length() * 1.12, 6);
      g.applyQuaternion(
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()),
      );
      g.translate(...from.p.clone().addScaledVector(d, 0.5).toArray());
      b.add(g, hair, { weights: head, tile: HAIR_TILE, faceVary: 0.08, roughness: 0.82 });
    }
  };
  const both = (points: [number, number, number][], r: number) => {
    for (const s of [-1, 1])
      lock(
        points.map(([a, h, k]) => [s * a, h, k]),
        r,
      );
  };
  if (style === 'full') {
    // Sides and chin, leaving the lips free.
    for (const s of [-1, 1]) {
      tuft(
        b,
        face,
        hair,
        s > 0 ? [17, 96] : [-96, -17],
        () => -0.05,
        (a) => 0.2 + Math.min(1, (Math.abs(a) / RAD - 17) / 60) * 0.27,
        (_, v) => 0.011 * (1 - v * 0.75),
        8,
      );
    }
    tuft(
      b,
      face,
      hair,
      [-30, 30],
      () => -0.13,
      () => 0.155,
      (_, v) => 0.012 * (1 - v * 0.6),
      9,
      4,
    );
    both(
      [
        [2, 0.272, 0.9],
        [13, 0.262, 1.1],
        [23, 0.215, 0.8],
        [26, 0.16, 0.5],
      ],
      0.0062,
    );
  }
  if (style === 'chevron')
    both(
      [
        [2, 0.272, 1],
        [13, 0.258, 1.1],
        [22, 0.222, 0.5],
      ],
      0.0062,
    );
  if (style === 'horseshoe') {
    both(
      [
        [2, 0.274, 1],
        [12, 0.264, 1.15],
        [20, 0.235, 1],
        [23, 0.17, 0.95],
        [23, 0.09, 0.8],
        [22, 0.03, 0.5],
      ],
      0.0064,
    );
  }
  if (style === 'handlebar')
    both(
      [
        [2, 0.27, 1],
        [14, 0.255, 1],
        [25, 0.235, 0.75],
        [34, 0.27, 0.45],
        [36, 0.315, 0.2],
      ],
      0.0062,
    );
  if (style === 'circle' || style === 'goatee') {
    both(
      [
        [2, 0.272, 0.7],
        [13, 0.26, 0.8],
        [21, 0.22, 0.6],
        [21, 0.14, 0.6],
        [15, 0.08, 0.8],
      ],
      0.0052,
    );
    tuft(
      b,
      face,
      hair,
      [-20, 20],
      () => -0.07,
      () => 0.125,
      (_, v) => 0.0085 * (1 - v * 0.6),
      7,
      3,
    );
  }
}

/** Hair as a sculptor cuts it: a few thick locks instead of many thin ones. */
function buildLocks(b: GeometryBuilder, look: Look): void {
  const { face, hairStyle, bareheaded } = look;
  const { hair } = face;
  const o: AddOptions = { weights: only('head'), tile: HAIR_TILE, faceVary: 0.05, roughness: 0.78 };
  const middle = new THREE.Vector3(0, CHIN + 0.55 * HEIGHT, -0.006);
  const outward = (p: THREE.Vector3) => p.clone().sub(middle);
  const lighter = mix(hair, '#ffe2b8', 0.09);
  const darker = mix(hair, '#0c0608', 0.22);
  const add = (path: THREE.Vector3[], width: number, thick: number, color: string, blunt = 0.35) =>
    b.add(
      lock(
        path,
        outward,
        (k) => width * (1 - Math.max(0, k - 0.45) * (1 - blunt) * 1.75),
        (k) => thick * (1 - Math.max(0, k - 0.5) * 1.1),
      ),
      color,
      o,
    );
  /** Follows the skull: degrees around it, height on the face and distance from the skin. */
  const along = (points: readonly (readonly [a: number, h: number, out: number])[]) =>
    points.map(([a, h, out]) => {
      const p = onHead(face, a * RAD, Math.max(0, h), out);
      if (h < 0) p.y += h * HEIGHT;
      return p;
    });
  const nape = hairStyle === 'long' ? -0.12 : hairStyle === 'curls' ? 0 : 0.12;
  if (!face.woman && hairStyle !== 'shaved') {
    for (const s of [-1, 1]) {
      // Sideburns, wide at the jaw.
      add(
        along([
          [s * 78, 0.7, 0.006],
          [s * 74, 0.5, 0.009],
          [s * 68, 0.3, 0.012],
          [s * 57, 0.13, 0.009],
        ]),
        0.0145,
        0.009,
        hair,
        0.6,
      );
    }
  }
  if (hairStyle === 'shaved') return;
  // Locks that leave the hat behind and flick out at the nape.
  const count = face.woman ? 7 : 8;
  for (let i = 0; i < count; i++) {
    const a = lerp(108, 252, i / (count - 1));
    const swing = (hash(i, 3) - 0.5) * 12;
    add(
      along([
        [a, 0.72, 0.005],
        [a + swing * 0.3, 0.48, 0.013],
        [a + swing, nape + 0.18, 0.014],
        [a + swing * 1.6, nape + hash(i, 4) * 0.08, 0.024],
      ]),
      0.021,
      0.0105,
      i % 3 === 1 ? lighter : i % 3 === 2 ? darker : hair,
    );
  }
  // Forelocks under the brim.
  if (!bareheaded && hairStyle !== 'slick' && face.age < 0.9) {
    for (const [a, h, turn] of [
      [-34, 0.63, -10],
      [-12, 0.66, -13],
      [40, 0.62, 12],
    ] as const)
      add(
        along([
          [a, 0.76, 0.003],
          [a + turn * 0.4, 0.71, 0.01],
          [a + turn, h, 0.007],
        ]),
        0.0125,
        0.007,
        a < -20 ? lighter : hair,
        0.1,
      );
  }
  if (!bareheaded) return;
  // Swept from the forehead over the top, the ones in front rising like a wave.
  const over = (across: number, turn: number, out: number) =>
    new THREE.Vector3(
      Math.sin(across) * (0.066 + out),
      Math.cos(across) * Math.sin(turn) * (0.09 + out),
      Math.cos(across) * Math.cos(turn) * (0.086 + out),
    ).add(middle);
  const rows = 7;
  for (let i = 0; i < rows; i++) {
    const k = (i / (rows - 1)) * 2 - 1;
    const across = k * 1.12;
    const rise = 0.034 * Math.exp(-(((k + 0.22) / 0.55) ** 2));
    const lean = -0.05 * (1 - Math.abs(k));
    const steps = [30, 48, 78, 112, 150, 182];
    add(
      steps.map((t, j) =>
        over(
          across + lean * j,
          t * RAD,
          [0.006, 0.016 + rise, 0.018 + rise * 0.9, 0.016 + rise * 0.3, 0.014, 0.016][j]!,
        ),
      ),
      0.0235,
      0.0145,
      i % 2 ? hair : i % 4 ? lighter : darker,
      0.5,
    );
  }
  // The quiff: three points that curl over the forehead, and one that never stays down.
  for (const [across, tip, height, color] of [
    [-0.5, -0.95, 0.036, lighter],
    [-0.16, -0.62, 0.05, hair],
    [0.24, -0.2, 0.044, lighter],
  ] as const)
    add(
      [
        over(across + 0.25, 96 * RAD, 0.012),
        over(across + 0.12, 66 * RAD, height),
        over(lerp(across, tip, 0.5), 42 * RAD, height * 0.86),
        over(tip, 34 * RAD, height * 0.62),
      ],
      0.022,
      0.014,
      color,
      0.05,
    );
  add(
    [over(0.1, 125 * RAD, 0.012), over(0.16, 138 * RAD, 0.034), over(0.3, 146 * RAD, 0.062)],
    0.016,
    0.011,
    hair,
    0.05,
  );
}

function buildHair(b: GeometryBuilder, look: Look): void {
  buildLocks(b, look);
  const { face, hairStyle: style } = look;
  const { hair } = face;
  const cap = (front: number, nape: number, thick: number, flare = 0) =>
    tuft(
      b,
      face,
      hair,
      [front, 360 - front],
      (a) => {
        const back = Math.abs(a / RAD - 180) / (180 - front);
        return lerp(nape, 0.4, back ** 3);
      },
      () => 0.985,
      (_, v) => thick * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, v + 0.25))) + flare * (1 - v) ** 2,
      22,
      7,
    );
  // Front hairline, seen when the hat comes off.
  const fringe = (h: number, thick: number) =>
    tuft(
      b,
      face,
      hair,
      [-70, 70],
      () => h,
      () => 0.985,
      (_, v) => thick * (0.4 + v * 0.6),
      12,
      4,
    );
  switch (style) {
    case 'shaved':
      cap(80, 0.3, 0.0025);
      return;
    case 'short':
      cap(66, 0.2, 0.0085);
      fringe(0.8, 0.008);
      return;
    case 'slick':
      cap(62, 0.18, 0.007);
      fringe(0.83, 0.007);
      return;
    case 'long':
      cap(64, -0.08, 0.0105, 0.016);
      fringe(0.79, 0.009);
      return;
    case 'curls':
      cap(60, 0.05, 0.02, 0.012);
      fringe(0.78, 0.014);
      return;
    default:
      cap(63, style === 'bun' ? 0.24 : 0.12, 0.009);
      fringe(0.79, 0.009);
  }
  if (style === 'bun') {
    b.add(new THREE.IcosahedronGeometry(0.036, 1), hair, {
      at: [0, CHIN + 0.4 * HEIGHT, -0.096],
      scale: [1.1, 0.95, 0.85],
      weights: only('head'),
      tile: HAIR_TILE,
      faceVary: 0.08,
      roughness: 0.8,
    });
    for (const s of [-1, 1]) {
      b.add(new THREE.OctahedronGeometry(0.0055, 1), look.metal, {
        at: [s * 0.0725, CHIN + 0.3 * HEIGHT, -0.004],
        weights: only('head'),
        roughness: 0.3,
        metalness: 0.8,
      });
    }
  }
}

/** Hair long enough to rest on the back. It moves with the chest, and uses the shared fabrics. */
export function buildLongHair(b: GeometryBuilder, look: Look): void {
  const { face, hairStyle } = look;
  const strand = (path: [number, number, number][], r: number, tie: string | null, plait: boolean) => {
    path.forEach(([x, y, z], i) => {
      const k = 1 - (i / path.length) * 0.45;
      b.add(
        plait
          ? new THREE.OctahedronGeometry(r * k, 1)
          : new THREE.CylinderGeometry(r * k, r * k * 0.92, 0.036, 6),
        face.hair,
        {
          at: [x + (plait ? (i % 2 ? 1 : -1) * r * 0.24 * k : 0), y, z],
          scale: plait ? [1, 0.95, 0.8] : 1,
          rot: [0, 0, plait ? (i % 2 ? 24 : -24) : 0],
          weights: only(y > 1.555 ? 'head' : 'chest'),
          tile: FABRICS.hair,
          faceVary: 0.12,
          roughness: 0.82,
        },
      );
    });
    const [x, y, z] = path.at(-1)!;
    if (tie) {
      b.cylinder(r * 0.72, r * 0.72, 0.016, 7, tie, {
        at: [x, y + 0.006, z],
        weights: only('chest'),
        tile: FABRICS.cloth,
      });
      b.add(new THREE.ConeGeometry(r * 0.6, 0.045, 6), face.hair, {
        at: [x, y - 0.028, z],
        rot: [180, 0, 0],
        weights: only('chest'),
        tile: FABRICS.hair,
      });
    }
  };
  /** Falls over the back or the chest, following it from a small distance. */
  const fall = (x: number, front: number, count: number, drop: number): [number, number, number][] =>
    Array.from({ length: count }, (_, i) => {
      const y = 1.552 - i * drop;
      const k = Math.min(1, (i * drop) / 0.09);
      return [x * (0.55 + 0.45 * k), y, front * (0.062 + 0.072 * k + (front > 0 ? 0.014 * k : 0.012 * k))];
    });
  const tie = look.scarf ?? look.hatBand;
  if (hairStyle === 'braid') strand(fall(0.045, -1, 17, 0.0205), 0.0235, tie, true);
  if (hairStyle === 'twinBraids') {
    for (const s of [-1, 1]) {
      const path = fall(s * 0.092, 1, 19, 0.0195);
      path[0] = [s * 0.066, 1.556, -0.004];
      path[1] = [s * 0.071, 1.54, 0.018];
      path[2] = [s * 0.077, 1.522, 0.044];
      path[3] = [s * 0.083, 1.502, 0.068];
      strand(path, 0.0185, tie, true);
    }
  }
  if (hairStyle === 'locs') {
    for (const [i, x] of [-0.075, -0.05, -0.025, 0, 0.025, 0.05, 0.075].entries()) {
      strand(fall(x * 1.1, -1, 8 + ((i * 5) % 4), 0.026), 0.0125, i % 3 === 1 ? look.metal : null, false);
    }
  }
}

function buildBandana(b: GeometryBuilder, look: Look): void {
  const { face } = look;
  const color = look.scarf ?? '#8f2418';
  const at = (u: number, v: number, inside: boolean) => {
    const a = lerp(-100, 100, u) * RAD;
    const middle = Math.cos(a) ** 2;
    const h = lerp(-0.12 - 0.34 * middle, 0.36 + 0.02 * middle, v);
    const crease = 0.0022 * Math.sin(u * 40 + v * 9) * (1 - v * 0.6);
    const p = onHead(face, a, Math.max(0.06, h), (inside ? 0.002 : 0.0065) + crease);
    // Tent of cloth from the nose down: it never sinks into the mouth.
    p.z = Math.max(p.z, lerp(0.078, 0.104 + 0.006 * face.nose, v) * middle ** 1.4);
    if (h < 0.06) p.y += (h - 0.06) * HEIGHT;
    return p;
  };
  addCloth(b, cloth(18, 7, at), color, mix(color, '#120a08', 0.45));
  const knot: AddOptions = { weights: only('head'), tile: MASK_TILE, roughness: 0.95, faceVary: 0.05 };
  b.add(
    patch(10, 1, (u, v) => onHead(face, lerp(98, 262, u) * RAD, lerp(0.24, 0.36, v), 0.0145)),
    color,
    knot,
  );
  b.add(new THREE.OctahedronGeometry(0.014, 1), color, { ...knot, at: [0, CHIN + 0.29 * HEIGHT, -0.092] });
  for (const s of [-1, 1]) {
    b.box(0.022, 0.07, 0.005, color, {
      ...knot,
      at: [s * 0.014, CHIN + 0.1 * HEIGHT, -0.098],
      rot: [10, 0, s * 16],
    });
  }
}

function addCloth(b: GeometryBuilder, g: ReturnType<typeof cloth>, color: string, lining: string): void {
  const o: AddOptions = { weights: only('head'), tile: MASK_TILE, roughness: 0.95, faceVary: 0.04 };
  b.add(g.outer, color, { ...o, smooth: 0.3 });
  b.add(g.lining, lining, o);
  b.add(g.edge, mix(color, '#120a08', 0.25), o);
}

function buildSkull(b: GeometryBuilder, look: Look): void {
  const { face } = look;
  const at = (u: number, v: number, inside: boolean) =>
    onHead(face, lerp(-84, 84, u) * RAD, lerp(-0.0, 0.7, v), inside ? 0.002 : 0.0075);
  addCloth(b, cloth(16, 10, at), '#e9e0cb', '#6b6252');
  const ink = '#130d0b';
  const mark = (a: number, h: number, w: number, tall: number, color = ink, out = 0.0095, round = true) => {
    const p = onHead(face, a * RAD, h, out);
    const g = round ? new THREE.CircleGeometry(1, 10) : new THREE.PlaneGeometry(2, 2);
    b.add(g, color, {
      at: [p.x, p.y, p.z],
      rot: [0, a * 0.9, 0],
      scale: [w, tall, 1],
      weights: only('head'),
      faceVary: 0,
    });
  };
  for (const s of [-1, 1]) {
    mark(s * 25, 0.5, 0.0185, 0.0165, ink, 0.0125);
    mark(s * 25, 0.5, 0.0042, 0.0042, '#e2b65a', 0.0135);
    mark(s * 5, 0.33, 0.0038, 0.009, ink, 0.0105);
    mark(s * 46, 0.3, 0.007, 0.018);
  }
  mark(0, 0.185, 0.027, 0.0012, ink, 0.0105, false);
  for (let i = -3; i <= 3; i++) mark(i * 6, 0.185, 0.0011, 0.0125, ink, 0.0105, false);
}

export { HAT_LINE };
