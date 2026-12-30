import * as THREE from 'three';
import { FABRICS, type Tile } from './fabrics.ts';

export type Weights = readonly (readonly [bone: number, weight: number])[];
export type ColorSource = THREE.ColorRepresentation | ((p: THREE.Vector3) => THREE.ColorRepresentation);

export interface AddOptions {
  at?: readonly [number, number, number];
  /** Degrees. */
  rot?: readonly [number, number, number];
  scale?: number | readonly [number, number, number];
  /** Brightness variation of the whole piece and of each face. */
  vary?: number;
  faceVary?: number;
  weights?: Weights | ((p: THREE.Vector3) => Weights);
  /** Part of the texture that wraps the piece, once around each side. Ignored when it brings its own. */
  tile?: Tile;
  /** Uses the texture coordinates of the geometry itself. */
  ownUv?: boolean;
  roughness?: number;
  metalness?: number;
  /** From 0, one flat shade per face, to 1, the curved look of the smooth surface. */
  smooth?: number;
}

const D = Math.PI / 180;
const tmpColor = new THREE.Color();
const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
const centroid = new THREE.Vector3();
const ab = new THREE.Vector3();
const ac = new THREE.Vector3();
const normal = new THREE.Vector3();
const normalMatrix = new THREE.Matrix3();
const shaded = new THREE.Color();

let seed = 1;
const rand = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

/**
 * Merges coloured primitives into one flat-shaded geometry, so that a building or a character with
 * hundreds of parts costs a single draw call.
 */
export class GeometryBuilder {
  /** With defaults, every piece carries what the character material needs, even without bones. */
  constructor(private readonly defaults: AddOptions | null = null) {}

  #position: number[] = [];
  #normal: number[] = [];
  #color: number[] = [];
  #skinIndex: number[] = [];
  #skinWeight: number[] = [];
  #uv: number[] = [];
  #surface: number[] = [];
  /** Final touch on every vertex colour, for shadows and dirt that depend on the place. */
  grade: ((p: THREE.Vector3, normal: THREE.Vector3, color: THREE.Color) => void) | null = null;
  /** Least roundness of every piece. Hand-painted characters have no visible facets. */
  soft = 0;
  /** Applied after each piece's own transform. */
  transform = new THREE.Matrix4();

  add(source: THREE.BufferGeometry, color: ColorSource, given: AddOptions = {}): this {
    const options = { ...this.defaults, ...given };
    const { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, vary = 0, faceVary = 0.025, weights } = options;
    const { tile, roughness = 0.9, metalness = 0 } = options;
    const smooth = Math.max(options.smooth ?? 0, this.soft);
    const s = typeof scale === 'number' ? ([scale, scale, scale] as const) : scale;
    m.compose(
      ab.set(...at).clone(),
      q.setFromEuler(e.set(rot[0] * D, rot[1] * D, rot[2] * D)),
      ac.set(...s).clone(),
    ).premultiply(this.transform);
    const flip = m.determinant() < 0;
    if (smooth) source.computeVertexNormals();
    const geometry = source.index ? source.toNonIndexed() : source;
    const position = geometry.getAttribute('position');
    const normals = smooth ? geometry.getAttribute('normal') : null;
    const ownUv = geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;
    if (tile) geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    if (normals) normalMatrix.getNormalMatrix(m);
    const piece = 1 + (rand() - 0.5) * 2 * vary;
    for (let i = 0; i < position.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        v[k]!.fromBufferAttribute(position, i + (flip ? 2 - k : k)).applyMatrix4(m);
      }
      ab.subVectors(v[1], v[0]);
      ac.subVectors(v[2], v[0]);
      ab.cross(ac);
      if (ab.lengthSq() < 1e-14) continue;
      ab.normalize();
      centroid.copy(v[0]).add(v[1]).add(v[2]).divideScalar(3);
      tmpColor.set(typeof color === 'function' ? color(centroid) : color);
      tmpColor.multiplyScalar(piece * (1 + (rand() - 0.5) * 2 * faceVary * (1 - this.soft)));
      for (let k = 0; k < 3; k++) {
        const p = v[k]!;
        const n = i + (flip ? 2 - k : k);
        this.#position.push(p.x, p.y, p.z);
        normal.copy(ab);
        if (normals)
          normal.lerp(ac.fromBufferAttribute(normals, n).applyMatrix3(normalMatrix), smooth).normalize();
        this.#normal.push(normal.x, normal.y, normal.z);
        shaded.copy(tmpColor);
        this.grade?.(p, normal, shaded);
        this.#color.push(shaded.r, shaded.g, shaded.b);
        this.#surface.push(roughness, metalness);
        if (tile && box) {
          const x = position.getX(n) - (box.min.x + box.max.x) / 2;
          const z = position.getZ(n) - (box.min.z + box.max.z) / 2;
          const height = box.max.y - box.min.y;
          const along = height > 1e-6 ? (position.getY(n) - box.min.y) / height : 0.5;
          this.#uv.push(
            tile[0] + (Math.abs(Math.atan2(x, z)) / Math.PI) * tile[2],
            tile[1] + along * tile[3],
          );
        } else if (ownUv && options.ownUv) this.#uv.push(ownUv.getX(n), ownUv.getY(n));
        else this.#uv.push(FABRICS.plain[0] + 0.05, FABRICS.plain[1] + 0.05);
        if (weights) {
          const w = typeof weights === 'function' ? weights(p) : weights;
          for (let k = 0; k < 4; k++) {
            this.#skinIndex.push(w[k]?.[0] ?? 0);
            this.#skinWeight.push(w[k]?.[1] ?? 0);
          }
        }
      }
    }
    if (geometry !== source) geometry.dispose();
    source.dispose();
    return this;
  }

  box(w: number, h: number, d: number, color: ColorSource, options?: AddOptions): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, options);
  }

  cylinder(top: number, bottom: number, h: number, sides: number, color: ColorSource, options?: AddOptions) {
    return this.add(new THREE.CylinderGeometry(top, bottom, h, sides), color, options);
  }

  /** Moves everything that has bones, all at once. */
  warp(fn: (p: THREE.Vector3, n: THREE.Vector3, bones: number[], weights: number[]) => void): void {
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (let i = 0; i < this.#position.length / 3; i++) {
      p.fromArray(this.#position, i * 3);
      n.fromArray(this.#normal, i * 3);
      fn(p, n, this.#skinIndex.slice(i * 4, i * 4 + 4), this.#skinWeight.slice(i * 4, i * 4 + 4));
      p.toArray(this.#position, i * 3);
      n.toArray(this.#normal, i * 3);
    }
  }

  /** Builds one geometry per part, sorting each skinned face by the bones that move it. */
  split<Part extends string>(
    partOf: (weight: (bones: readonly number[]) => { min: number; max: number }) => Part,
  ): Map<Part, THREE.BufferGeometry> {
    const faces = new Map<Part, GeometryBuilder>();
    for (let face = 0; face < this.#position.length / 9; face++) {
      const part = partOf((bones) => {
        const sums = [0, 1, 2].map((corner) => {
          let sum = 0;
          for (let k = 0; k < 4; k++) {
            const i = (face * 3 + corner) * 4 + k;
            if (bones.includes(this.#skinIndex[i]!)) sum += this.#skinWeight[i]!;
          }
          return sum;
        });
        return { min: Math.min(...sums), max: Math.max(...sums) };
      });
      let b = faces.get(part);
      if (!b) faces.set(part, (b = new GeometryBuilder()));
      b.#position.push(...this.#position.slice(face * 9, face * 9 + 9));
      b.#normal.push(...this.#normal.slice(face * 9, face * 9 + 9));
      b.#color.push(...this.#color.slice(face * 9, face * 9 + 9));
      b.#uv.push(...this.#uv.slice(face * 6, face * 6 + 6));
      b.#surface.push(...this.#surface.slice(face * 6, face * 6 + 6));
      b.#skinIndex.push(...this.#skinIndex.slice(face * 12, face * 12 + 12));
      b.#skinWeight.push(...this.#skinWeight.slice(face * 12, face * 12 + 12));
    }
    return new Map([...faces].map(([part, b]) => [part, b.build()]));
  }

  /** Corners added so far. */
  get corners(): number {
    return this.#position.length / 3;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.#position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.#normal, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.#color, 3));
    if (this.#skinIndex.length || this.defaults) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(this.#uv, 2));
      g.setAttribute('surface', new THREE.Float32BufferAttribute(this.#surface, 2));
      g.setAttribute('outline', outlineNormals(this.#position, this.#normal));
    }
    if (this.#skinIndex.length) {
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.#skinIndex, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.#skinWeight, 4));
    }
    g.computeBoundingSphere();
    return g;
  }
}

/** Average normal of every corner that shares a place, so a shell pushed along it has no gaps. */
function outlineNormals(position: readonly number[], normals: readonly number[]) {
  const sums = new Map<string, THREE.Vector3>();
  const keys: string[] = [];
  for (let i = 0; i < position.length; i += 3) {
    const key = `${Math.round(position[i]! * 5e3)},${Math.round(position[i + 1]! * 5e3)},${Math.round(position[i + 2]! * 5e3)}`;
    keys.push(key);
    let sum = sums.get(key);
    if (!sum) sums.set(key, (sum = new THREE.Vector3()));
    sum.x += normals[i]!;
    sum.y += normals[i + 1]!;
    sum.z += normals[i + 2]!;
  }
  for (const sum of sums.values()) sum.normalize();
  return new THREE.Float32BufferAttribute(
    keys.flatMap((key) => sums.get(key)!.toArray()),
    3,
  );
}

export interface Ring {
  y: number;
  rx: number;
  rz: number;
  x?: number;
  z?: number;
  /** Above 2 the section turns from an ellipse into a rounded box. */
  square?: number;
  /** Extra depth of the front half. */
  front?: number;
}

/** Point of a ring at an angle, where 0 is the front and positive angles go to +X. */
export function onRing(r: Ring, a: number, grow = 0): THREE.Vector3 {
  const [s, c] = [Math.sin(a), Math.cos(a)];
  const e = 2 / (r.square ?? 2);
  const bend = (k: number) => Math.sign(k) * Math.abs(k) ** e;
  const depth = r.rz * (c > 0 ? (r.front ?? 1) : 1);
  return new THREE.Vector3((r.x ?? 0) + bend(s) * (r.rx + grow), r.y, (r.z ?? 0) + bend(c) * (depth + grow));
}

/** Surface through horizontal elliptical rings, listed from bottom to top. */
export function loft(rings: readonly Ring[], sides: number, caps = true): THREE.BufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  for (const r of rings) {
    for (let i = 0; i < sides; i++) {
      const a = ((i + 0.5) / sides) * Math.PI * 2;
      positions.push(...onRing(r, a).toArray());
    }
  }
  for (let j = 0; j < rings.length - 1; j++) {
    for (let i = 0; i < sides; i++) {
      const a = j * sides + i;
      const b = j * sides + ((i + 1) % sides);
      index.push(a, b, b + sides, a, b + sides, a + sides);
    }
  }
  if (caps) {
    for (const [j, up] of [
      [0, false],
      [rings.length - 1, true],
    ] as const) {
      const r = rings[j]!;
      const c = positions.length / 3;
      positions.push(r.x ?? 0, r.y, r.z ?? 0);
      for (let i = 0; i < sides; i++) {
        const a = j * sides + i;
        const b = j * sides + ((i + 1) % sides);
        if (up) index.push(c, a, b);
        else index.push(c, b, a);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  return g;
}

/** Copy of a geometry with only the faces whose centre passes the test. */
export function keepFaces(
  source: THREE.BufferGeometry,
  test: (x: number, y: number, z: number) => boolean,
): THREE.BufferGeometry {
  const pos = source.toNonIndexed().getAttribute('position');
  const kept: number[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    const mean = (get: (n: number) => number) => (get(i) + get(i + 1) + get(i + 2)) / 3;
    if (
      !test(
        mean((n) => pos.getX(n)),
        mean((n) => pos.getY(n)),
        mean((n) => pos.getZ(n)),
      )
    )
      continue;
    for (let j = 0; j < 3; j++) kept.push(pos.getX(i + j), pos.getY(i + j), pos.getZ(i + j));
  }
  source.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(kept, 3));
  return g;
}

/** Moves every vertex of a geometry with a function. */
export function deform(g: THREE.BufferGeometry, fn: (p: THREE.Vector3) => void): THREE.BufferGeometry {
  const position = g.getAttribute('position');
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    fn(p);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  return g;
}

/** Grid of quads through a function of (0..1, 0..1). Its front follows u to the right and v upwards. */
export function patch(
  cols: number,
  rows: number,
  at: (u: number, v: number) => THREE.Vector3,
  uv?: (u: number, v: number) => readonly [number, number],
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      positions.push(...at(i / cols, j / rows).toArray());
      if (uv) uvs.push(...uv(i / cols, j / rows));
      if (i === cols || j === rows) continue;
      const a = j * (cols + 1) + i;
      const b = a + cols + 1;
      index.push(a, a + 1, b + 1, a, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  return g;
}

/** Cloth with both faces and visible thickness, from the outer surface and a point further in. */
export function cloth(
  cols: number,
  rows: number,
  at: (u: number, v: number, inside: boolean) => THREE.Vector3,
  /** Goes all the way around, so its sides have no edge. */
  closed = false,
): { outer: THREE.BufferGeometry; lining: THREE.BufferGeometry; edge: THREE.BufferGeometry } {
  const border: [number, number][] = [];
  for (let i = 0; i < cols; i++) border.push([i / cols, 0]);
  if (closed) border.push([1, 0]);
  else {
    for (let j = 0; j < rows; j++) border.push([1, j / rows]);
    for (let i = cols; i > 0; i--) border.push([i / cols, 1]);
    for (let j = rows; j >= 0; j--) border.push([0, j / rows]);
  }
  return {
    outer: patch(cols, rows, (u, v) => at(u, v, false)),
    lining: patch(cols, rows, (u, v) => at(1 - u, v, true)),
    edge: patch(border.length - 1, 1, (u, v) => {
      const [a, b] = border[Math.round(u * (border.length - 1))]!;
      return at(a, b, v < 0.5);
    }),
  };
}

/** Thick lock along a path, flattened against whatever it lies on and closed at both ends. */
export function lock(
  path: readonly THREE.Vector3[],
  outward: (p: THREE.Vector3) => THREE.Vector3,
  width: (k: number) => number,
  thickness: (k: number) => number,
  sides = 8,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([...path]);
  const rows = Math.max(5, path.length * 3);
  return patch(sides, rows, (u, v) => {
    const p = curve.getPoint(v);
    const along = curve.getTangent(v);
    const side = new THREE.Vector3().crossVectors(along, outward(p)).normalize();
    const out = new THREE.Vector3().crossVectors(side, along).normalize();
    // Rounded tips.
    const close = Math.min(1, Math.sqrt(Math.max(0, Math.min(v * rows * 0.7, (1 - v) * rows * 0.45))));
    const a = -u * Math.PI * 2;
    return p
      .addScaledVector(side, Math.cos(a) * width(v) * close)
      .addScaledVector(out, Math.sin(a) * thickness(v) * close);
  });
}

/** Flat strap along a path, with a thickness that lifts it from whatever it lies on. */
export function ribbon(
  path: readonly THREE.Vector3[],
  outward: (p: THREE.Vector3, i: number) => THREE.Vector3,
  width: number,
  thickness: number,
): THREE.BufferGeometry {
  const sides = path.map((p, i) => {
    const before = path[Math.max(0, i - 1)]!;
    const after = path[Math.min(path.length - 1, i + 1)]!;
    const out = outward(p, i).clone().normalize();
    const side = new THREE.Vector3().subVectors(after, before).cross(out).normalize();
    return { p, out, side };
  });
  const profile = [
    [-0.5, 0],
    [-0.5, 1],
    [0.5, 1],
    [0.5, 0],
  ] as const;
  return patch(3, path.length - 1, (u, v) => {
    const { p, out, side } = sides[Math.round(v * (path.length - 1))]!;
    const [across, lift] = profile[Math.round(u * 3)]!;
    return p
      .clone()
      .addScaledVector(side, across * width)
      .addScaledVector(out, lift * thickness);
  });
}
