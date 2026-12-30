import {
  type Door,
  DOORS,
  type Frame,
  type Gable,
  type Landmark,
  type OutlawMap,
  PANES,
  type Piece,
} from '@dead-noon/game-core';
import type { Point } from '@dead-noon/shared-types';
import * as THREE from 'three';
import { GeometryBuilder } from '../assets/GeometryBuilder.ts';
import { paintedMaterial } from '../assets/materials.ts';
import { Arena, createSign, sequence } from '../environment/Arena.ts';
import * as props from '../environment/props.ts';
import { headframe, rails } from '../environment/SilverGulch.ts';
import { carWheels, locomotive, type Scenery, SCENERY, taken, windmill, windmillWheel } from './scenery.ts';
import { drawObject } from './objects.ts';

/** Side of the blocks in which the town is merged, so that what is behind the camera is skipped. */
const BLOCK = 16;
const BOARD = 0.26;

const GREY = new THREE.Color();
const shade = (color: string, k: number) => new THREE.Color(color).multiplyScalar(k);

const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);

/** A sheet of glass seen from close: hardly there, with the sky across it. */
function streaks(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d')!;
  c.fillStyle = 'rgba(190,220,226,0.2)';
  c.fillRect(0, 0, 128, 128);
  for (const [x, w, a] of [
    [20, 16, 0.32],
    [44, 6, 0.26],
    [92, 22, 0.22],
  ] as const) {
    c.fillStyle = `rgba(255,255,255,${a})`;
    c.beginPath();
    c.moveTo(x + 30, 0);
    c.lineTo(x + 30 + w, 0);
    c.lineTo(x - 30 + w, 128);
    c.lineTo(x - 30, 128);
    c.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** How far a door opens, in radians: almost against the wall. */
const OPEN = 1.72;

interface Leaf {
  pivot: THREE.Group;
  latch: THREE.Mesh | null;
  door: Door;
  open: boolean;
  side: 1 | -1;
  /** From 0, closed, to OPEN. */
  angle: number;
  velocity: number;
  /** Seconds since somebody touched it. */
  since: number;
  shudder: number;
  resting: boolean;
}

/** A town as a place to walk through. Everything solid is drawn from the same plan as its colliders. */
export class Town extends Arena {
  readonly arenaId;
  /** A leaf reached the wall or its frame, with a strength from 0 to 1. */
  onKnock: (door: Door, open: boolean, strength: number) => void = () => {};
  readonly #scenery: Scenery;
  #mill: THREE.Mesh | null = null;
  #blocks = new Map<string, GeometryBuilder>();
  #lamps: Point[] = [];
  #leaves: Leaf[] = [];
  #batwings: { pivot: THREE.Group; frame: Frame; side: number; angle: number; velocity: number }[] = [];
  #rnd = sequence(311);
  /** Where the corners of each object that can break are, inside the mesh of its block. */
  #breakable = new Map<number, { block: GeometryBuilder; from: number; to: number }>();
  #standing = new Map<number, { position: THREE.BufferAttribute; from: number; shape: Float32Array }>();
  #broken = new Set<number>();
  #glass: { whole: THREE.InstancedMesh; shards: THREE.InstancedMesh; matrices: THREE.Matrix4[] } | null =
    null;

  constructor(private readonly map: OutlawMap) {
    super(SCENERY[map.id].palette, Math.max(0, map.bounds.max[0] - 24));
    this.arenaId = map.id;
    this.#scenery = SCENERY[map.id];
    const shadow = this.sun.shadow.camera;
    [shadow.left, shadow.right, shadow.top, shadow.bottom] = [-52, 52, 36, -36];
    shadow.updateProjectionMatrix();
    this.#toSun = this.sun.position.clone();
    this.#sunAxes = new THREE.Matrix4().lookAt(this.sun.position, this.sun.target.position, this.up);

    this.#placeLamps();
    for (const piece of map.pieces) this.#piece(piece);
    for (const frame of map.frames) this.#frame(frame);
    for (const gable of map.gables) this.#gable(gable);
    for (const l of map.ladders) this.#ladder(l.min, l.max);
    this.#furnish();
    this.#surroundings();
    const meshes = new Map([...this.#blocks.values()].map((b) => [b, this.addPainted(b, true)]));
    for (const [id, { block, from, to }] of this.#breakable) {
      const position = meshes.get(block)!.geometry.getAttribute('position') as THREE.BufferAttribute;
      const shape = (position.array as Float32Array).slice(from * 3, to * 3);
      this.#standing.set(id, { position, from, shape });
    }
    this.#breakable.clear();
    this.#blocks.clear();
    for (const s of map.signs) {
      const matrix = new THREE.Matrix4()
        .makeRotationY(Math.atan2(s.facing[0], s.facing[1]))
        .setPosition(...s.at);
      const width = Math.max(2.4, s.text.length * 0.36);
      this.add(createSign({ text: s.text, width, height: 0.75, board: s.board, ink: '#f2e4c3', matrix }));
    }
    for (const door of map.doors) this.#leaf(door);
    this.#glaze();

    const far = new GeometryBuilder();
    this.#scenery.far(far, this.#extra);
    this.addPainted(far, false);
    this.#grass();
    this.own();
  }

  // ---------------------------------------------------------------- light

  /** Metres that the town grew on each side. */
  get #extra(): number {
    return Math.max(0, this.map.bounds.max[0] - 24);
  }

  #toSun: THREE.Vector3;
  #sunAxes: THREE.Matrix4;
  /**
   * The shadows of a large town do not fit in one picture, so it goes along with whoever looks. It
   * moves in whole texels, or the edges of the shadows would crawl.
   */
  followShadows(x: number, z: number): void {
    if (this.map.size !== 'large') return;
    const texel = 104 / Math.max(1, this.sun.shadow.mapSize.x);
    const at = new THREE.Vector3(x, 0, z).applyMatrix4(this.#sunAxes.clone().invert());
    at.set(Math.round(at.x / texel) * texel, Math.round(at.y / texel) * texel, at.z);
    this.sun.target.position.copy(at.applyMatrix4(this.#sunAxes));
    this.sun.position.copy(this.sun.target.position).add(this.#toSun);
  }

  /** Rooms are darker than the street and warm around their lamps. All of it is baked. */
  #light = (p: THREE.Vector3, normal: THREE.Vector3, color: THREE.Color) => {
    // A step towards the side that is seen tells on which side of the wall the face is.
    const [x, y, z] = [p.x + normal.x * 0.3, p.y + normal.y * 0.3, p.z + normal.z * 0.3];
    const inside = this.map.rooms.some(
      ({ min, max }) => x > min[0] && x < max[0] && y > min[1] && y < max[1] && z > min[2] && z < max[2],
    );
    if (!inside) return;
    let warm = 0;
    for (const l of this.#lamps) {
      const d2 = (x - l[0]) ** 2 + ((y - l[1]) * 1.3) ** 2 + (z - l[2]) ** 2;
      if (d2 < 40) warm += 0.75 * Math.exp(-d2 / 9);
    }
    warm = Math.min(0.9, warm);
    const base = this.#scenery.indoors;
    // Light that bounces off the ground is orange, and ceilings would take all of it.
    if (normal.y < -0.5) color.lerp(GREY.setScalar(color.g), 0.55);
    color.r *= base + warm;
    color.g *= base * 0.97 + warm * 0.78;
    color.b *= base * 0.95 + warm * 0.42;
  };

  /** One hanging lamp in the middle of each stretch of a storey, away from walls. */
  #placeLamps(): void {
    for (const { min, max } of this.map.rooms) {
      for (let y = 0.2; y < max[1] - 2; y += 3.3) {
        const nx = Math.max(1, Math.round((max[0] - min[0]) / 6));
        const nz = Math.max(1, Math.round((max[2] - min[2]) / 6));
        for (let i = 0; i < nx; i++) {
          for (let k = 0; k < nz; k++) {
            const x = min[0] + ((max[0] - min[0]) * (i + 0.5)) / nx;
            const z = min[2] + ((max[2] - min[2]) * (k + 0.5)) / nz;
            const top = Math.min(y + 3.1, max[1] - 0.2);
            const blocked = this.map.solids.some(
              (s) =>
                x > s.min[0] - 0.2 &&
                x < s.max[0] + 0.2 &&
                z > s.min[2] - 0.2 &&
                z < s.max[2] + 0.2 &&
                top - 0.5 < s.max[1] &&
                top - 0.1 > s.min[1],
            );
            // Something has to hold it.
            const held = this.map.solids.some(
              (s) =>
                x > s.min[0] &&
                x < s.max[0] &&
                z > s.min[2] &&
                z < s.max[2] &&
                Math.abs(s.min[1] - top) < 0.25,
            );
            if (!blocked && held) this.#lamps.push([x, top - 0.36, z]);
          }
        }
      }
    }
  }

  // ---------------------------------------------------------------- building

  #at(x: number, z: number): GeometryBuilder {
    const key = `${Math.floor(x / BLOCK)},${Math.floor(z / BLOCK)}`;
    let b = this.#blocks.get(key);
    if (!b) {
      b = new GeometryBuilder();
      b.grade = this.#light;
      this.#blocks.set(key, b);
    }
    return b;
  }

  #piece(p: Piece): void {
    const { min, max } = p;
    const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]] as const;
    const at = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2] as const;
    const b = this.#at(at[0], at[2]);
    switch (p.kind) {
      case 'wall':
        return p.brick ? this.#bricks(b, p) : this.#boards(b, p);
      case 'counter':
        b.box(size[0] + 0.12, 0.06, size[2] + 0.12, p.colors[1], { at: [at[0], max[1] - 0.03, at[2]] });
        return this.#boards(b, { ...p, max: [max[0], max[1] - 0.06, max[2]] });
      case 'floor':
      case 'roof':
        return this.#planks(b, p);
      case 'step':
        // Only the tread and the riser are ever seen.
        b.box(...size, shade(p.colors[0], 0.78), { at, vary: 0.05 });
        b.box(size[0] + 0.03, 0.045, size[2] + 0.03, p.colors[1], {
          at: [at[0], max[1] - 0.02, at[2]],
          vary: 0.08,
        });
        return;
      case 'post':
        if (p.brick) return this.#bricks(b, p);
        b.box(...size, p.colors[0], { at });
        b.box(size[0] + 0.08, 0.12, size[2] + 0.08, p.colors[0], { at: [at[0], max[1] - 0.06, at[2]] });
        return;
      case 'bars':
      case 'rail':
        return this.#rail(b, p);
      case 'fence': {
        const alongX = size[0] > size[2];
        props.fence(
          b,
          alongX ? [min[0], 0, at[2]] : [at[0], 0, min[2]],
          alongX ? [max[0], 0, at[2]] : [at[0], 0, max[2]],
        );
      }
    }
  }

  /** Vertical boards on both faces of a dark core. They line up across windows and doors. */
  #boards(b: GeometryBuilder, { min, max, colors, kind }: Piece): void {
    const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]] as const;
    const at = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2] as const;
    b.box(...size, shade(colors[0], 0.5), { at });
    const alongX = size[0] >= size[2];
    const [from, to] = alongX ? [min[0], max[0]] : [min[2], max[2]];
    for (let k = Math.floor(from / BOARD); k * BOARD < to; k++) {
      const a = Math.max(from, k * BOARD + 0.006);
      const c = Math.min(to, (k + 1) * BOARD - 0.006);
      if (c - a < 0.01) continue;
      for (const s of [0, 1] as const) {
        const normal = s ? 1 : -1;
        const out = 0.012 + this.#rnd() * 0.008;
        const plane = new THREE.PlaneGeometry(c - a, size[1], 1, size[1] > 2 ? 2 : 1);
        const middle = (a + c) / 2;
        const color = shade(colors[s], 0.93 + ((k * 7919) % 13) / 90);
        if (alongX) {
          b.add(plane, color, {
            at: [middle, at[1], (s ? max[2] : min[2]) + normal * out],
            rot: [0, s ? 0 : 180, 0],
          });
        } else {
          b.add(plane, color, {
            at: [(s ? max[0] : min[0]) + normal * out, at[1], middle],
            rot: [0, normal * 90, 0],
          });
        }
      }
    }
    // Skirting and top rail hide the ends of the boards.
    if (kind !== 'wall' || size[1] < 2.6) return;
    for (const s of [0, 1] as const) {
      const normal = s ? 0.025 : -0.025;
      const w = alongX ? size[0] : 0.03;
      const d = alongX ? 0.03 : size[2];
      const x = alongX ? at[0] : (s ? max[0] : min[0]) + normal;
      const z = alongX ? (s ? max[2] : min[2]) + normal : at[2];
      b.box(w, 0.14, d, shade(colors[s], 0.72), { at: [x, min[1] + 0.27, z] });
      b.box(w, 0.1, d, shade(colors[s], 0.72), { at: [x, max[1] - 0.05, z] });
    }
  }

  #bricks(b: GeometryBuilder, { min, max, colors }: Piece): void {
    const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]] as const;
    const at = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2] as const;
    b.box(...size, '#b3a48d', { at });
    const [long, high] = [0.5, 0.2];
    for (const alongX of [true, false]) {
      const [from, to] = alongX ? [min[0], max[0]] : [min[2], max[2]];
      for (let row = Math.floor(min[1] / high); row * high < max[1]; row++) {
        const y0 = Math.max(min[1], row * high + 0.01);
        const y1 = Math.min(max[1], (row + 1) * high - 0.01);
        if (y1 - y0 < 0.02) continue;
        const shift = row % 2 ? long / 2 : 0;
        for (let k = Math.floor((from - shift) / long); k * long + shift < to; k++) {
          const a = Math.max(from, k * long + shift + 0.01);
          const c = Math.min(to, (k + 1) * long + shift - 0.01);
          if (c - a < 0.02) continue;
          for (const s of [0, 1] as const) {
            const normal = s ? 1 : -1;
            const color = shade(colors[s], 0.84 + this.#rnd() * 0.28);
            const plane = new THREE.PlaneGeometry(c - a, y1 - y0);
            const [m, y] = [(a + c) / 2, (y0 + y1) / 2];
            if (alongX)
              b.add(plane, color, {
                at: [m, y, (s ? max[2] : min[2]) + normal * 0.012],
                rot: [0, s ? 0 : 180, 0],
              });
            else
              b.add(plane, color, {
                at: [(s ? max[0] : min[0]) + normal * 0.012, y, m],
                rot: [0, normal * 90, 0],
              });
          }
        }
      }
    }
  }

  /** Floor boards above and a plain ceiling with beams below. */
  #planks(b: GeometryBuilder, { min, max, colors, kind }: Piece): void {
    const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]] as const;
    const at = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2] as const;
    b.box(...size, shade(colors[1], 0.55), { at });
    const alongX = size[0] >= size[2];
    const [from, to] = alongX ? [min[2], max[2]] : [min[0], max[0]];
    const width = 0.24;
    // Short stretches, so that light can change along a plank.
    const parts = Math.max(1, Math.round((alongX ? size[0] : size[2]) / 2.5));
    for (let k = Math.floor(from / width); k * width < to; k++) {
      const a = Math.max(from, k * width + 0.005);
      const c = Math.min(to, (k + 1) * width - 0.005);
      if (c - a < 0.01) continue;
      const m = (a + c) / 2;
      const plane = alongX
        ? new THREE.PlaneGeometry(size[0], c - a, parts, 1)
        : new THREE.PlaneGeometry(c - a, size[2], 1, parts);
      b.add(plane, shade(colors[1], (kind === 'roof' ? 0.8 : 0.92) + this.#rnd() * 0.16), {
        at: alongX ? [at[0], max[1] + 0.004, m] : [m, max[1] + 0.004, at[2]],
        rot: [-90, 0, 0],
      });
    }
    if (min[1] < 1) return;
    const under = new THREE.PlaneGeometry(size[0], size[2], Math.ceil(size[0] / 2), Math.ceil(size[2] / 2));
    b.add(under, colors[0], { at: [at[0], min[1] - 0.004, at[2]], rot: [90, 0, 0] });
    if (Math.min(size[0], size[2]) < 2) return;
    const length = alongX ? size[0] : size[2];
    for (let d = 1; d < length; d += 2) {
      const beam = [alongX ? 0.14 : size[0], 0.13, alongX ? size[2] : 0.14] as const;
      b.box(...beam, shade(colors[0], 0.72), {
        at: [alongX ? min[0] + d : at[0], min[1] - 0.065, alongX ? at[2] : min[2] + d],
      });
    }
  }

  #rail(b: GeometryBuilder, { min, max, colors, kind }: Piece): void {
    const alongX = max[0] - min[0] > max[2] - min[2];
    const [from, to] = alongX ? [min[0], max[0]] : [min[2], max[2]];
    const fixed = alongX ? (min[2] + max[2]) / 2 : (min[0] + max[0]) / 2;
    const at = (k: number, y: number): [number, number, number] => (alongX ? [k, y, fixed] : [fixed, y, k]);
    const long = (y: number, h: number, d: number, color: string) =>
      b.box(alongX ? to - from : d, h, alongX ? d : to - from, color, { at: at((from + to) / 2, y) });
    const bars = kind === 'bars';
    const color = bars ? '#474b4e' : colors[0];
    long(max[1] - 0.04, 0.07, 0.09, color);
    long(min[1] + (bars ? 0.05 : 0.14), 0.05, 0.06, color);
    if (bars) long((min[1] + max[1]) / 2, 0.05, 0.06, color);
    const step = bars ? 0.15 : 0.24;
    const count = Math.max(1, Math.round((to - from) / step));
    for (let i = 0; i <= count; i++) {
      const post = !bars && i % 8 === 0;
      const w = bars ? 0.032 : post ? 0.09 : 0.035;
      const k = Math.min(to - w / 2, Math.max(from + w / 2, from + ((to - from) * i) / count));
      b.box(w, max[1] - min[1], w, color, { at: at(k, (min[1] + max[1]) / 2) });
    }
  }

  /** Trim of an opening. What fills it, if anything, is a door or a pair of swinging leaves. */
  #frame(f: Frame): void {
    const [x, y, z] = f.at;
    const b = this.#at(x, z);
    b.transform.makeRotationY(f.axis === 'x' ? 0 : Math.PI / 2).setPosition(x, y, z);
    const { width: w, height: h } = f;
    const depth = 0.27;
    if (f.kind === 'hole') {
      // Broken by the last robbery.
      for (let i = 0; i < 16; i++) {
        const s = i % 2 ? 1 : -1;
        b.box(0.16 + this.#rnd() * 0.16, 0.16, 0.24, '#8d5440', {
          at: [s * (w / 2 - 0.02 - this.#rnd() * 0.05), 0.1 + (i / 16) * h, 0],
          rot: [0, 0, this.#rnd() * 30 - 15],
          vary: 0.15,
        });
      }
      for (let i = 0; i < 12; i++)
        b.box(0.22, 0.12, 0.14, '#8d5440', {
          at: [(this.#rnd() - 0.5) * 2.4, 0.03, (this.#rnd() - 0.5) * 2.2],
          rot: [this.#rnd() * 40, this.#rnd() * 180, this.#rnd() * 40],
          vary: 0.2,
        });
      b.transform.identity();
      return;
    }
    for (const s of [-1, 1]) b.box(0.1, h + 0.1, depth, f.color, { at: [s * (w / 2 - 0.02), h / 2, 0] });
    b.box(w + 0.24, 0.14, depth + 0.04, f.color, { at: [0, h + 0.03, 0] });
    if (f.kind === 'window') {
      b.box(w + 0.2, 0.07, depth + 0.14, f.color, { at: [0, 0, 0] });
      // The upper sash has bars. The rest is one sheet of glass, which people jump through.
      for (const y of [h - 0.06, h - 0.36]) b.box(w - 0.1, 0.05, 0.05, f.color, { at: [0, y, 0] });
      for (const s of [-1, 0, 1]) b.box(0.04, 0.34, 0.04, f.color, { at: [s * (w / 2 - 0.08), h - 0.21, 0] });
      if (f.outside) {
        const side = f.axis === 'x' ? f.outside : f.outside;
        for (const s of [-1, 1]) {
          b.box(0.42, h, 0.04, shade(f.color, 0.72), { at: [s * (w / 2 + 0.27), h / 2, side * 0.14] });
          for (let i = 0; i < 7; i++)
            b.box(0.34, 0.03, 0.02, shade(f.color, 0.95), {
              at: [s * (w / 2 + 0.27), 0.14 + (i * (h - 0.28)) / 6, side * 0.165],
            });
        }
      }
    }
    b.transform.identity();
    if (f.kind === 'batwing') this.#addBatwing(f);
  }

  #gable({ min, max, ridge, color }: Gable): void {
    const b = this.#at((min[0] + max[0]) / 2, (min[2] + max[2]) / 2);
    const alongX = ridge === 'x';
    const run = alongX ? max[0] - min[0] : max[2] - min[2];
    const half = (alongX ? max[2] - min[2] : max[0] - min[0]) / 2;
    const h = max[1] - min[1];
    b.transform
      .makeRotationY(alongX ? Math.PI / 2 : 0)
      .setPosition((min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2);
    const slope = Math.hypot(half, h);
    const tilt = (Math.atan2(h, half) * 180) / Math.PI;
    const rows = Math.ceil(slope / 0.45);
    for (const s of [-1, 1]) {
      for (let i = 0; i < rows; i++) {
        const k = (i + 0.5) / rows;
        b.box(slope / rows + 0.06, 0.05, run, color, {
          at: [s * half * (1 - k), h * k + 0.03, 0],
          rot: [0, 0, s * -tilt],
          vary: 0.12,
        });
      }
    }
    b.box(0.18, 0.1, run + 0.1, shade(color, 0.7), { at: [0, h + 0.06, 0] });
    for (const s of [-1, 1]) {
      const end = new THREE.BufferGeometry();
      const z = s * (run / 2 - 0.3);
      const [x0, x1] = s > 0 ? [-half, half] : [half, -half];
      end.setAttribute('position', new THREE.Float32BufferAttribute([x0, 0, z, x1, 0, z, 0, h, z], 3));
      b.add(end, shade(color, 1.35));
    }
    b.transform.identity();
  }

  #ladder(min: Point, max: Point): void {
    const alongX = max[0] - min[0] > max[2] - min[2];
    const [x, z] = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2];
    const b = this.#at(x, z);
    // Close to the wall, which is the side of the box with something solid behind it.
    const wall = [-1, 1].find((s) =>
      this.map.solids.some((o) => {
        const [px, pz] = alongX ? [x, z + s * 0.4] : [x + s * 0.4, z];
        return px > o.min[0] && px < o.max[0] && pz > o.min[2] && pz < o.max[2] && o.max[1] > 2;
      }),
    );
    const shift = (wall ?? 1) * 0.16;
    b.transform
      .makeRotationY(alongX ? 0 : Math.PI / 2)
      .setPosition(alongX ? x : x + shift, 0, alongX ? z + shift : z);
    const top = max[1] + 0.9;
    for (const s of [-1, 1]) b.box(0.07, top, 0.07, '#7a5531', { at: [s * 0.27, top / 2, 0] });
    for (let y = 0.3; y < max[1]; y += 0.33) b.box(0.56, 0.05, 0.05, '#94693d', { at: [0, y, 0], vary: 0.1 });
    b.transform.identity();
  }

  #furnish(): void {
    const fragile = new Set(this.map.solids.map((s) => s.object));
    for (const [i, prop] of this.map.props.entries()) {
      const block = this.#at(prop.at[0], prop.at[2]);
      const from = block.corners;
      drawObject(block, prop, i, this.#scenery.rock);
      if (fragile.has(i)) this.#breakable.set(i, { block, from, to: block.corners });
    }
    for (const [x, y, z] of this.#lamps) props.lantern(this.#at(x, z), [x, y, z]);
  }

  /** Shows exactly these objects as broken. They share a mesh, so one is hidden by folding it into a point. */
  setBroken(ids: ReadonlySet<number>): void {
    for (const leaf of this.#leaves) leaf.pivot.visible = !ids.has(DOORS + leaf.door.id);
    if (this.#glass) {
      const { whole, shards, matrices } = this.#glass;
      for (const [i, matrix] of matrices.entries()) {
        const gone = ids.has(PANES + i);
        whole.setMatrixAt(i, gone ? NOWHERE : matrix);
        shards.setMatrixAt(i, gone ? matrix : NOWHERE);
      }
      whole.instanceMatrix.needsUpdate = shards.instanceMatrix.needsUpdate = true;
    }
    for (const [id, { position, from, shape }] of this.#standing) {
      const broken = ids.has(id);
      if (broken === this.#broken.has(id)) continue;
      if (broken) this.#broken.add(id);
      else this.#broken.delete(id);
      const array = position.array as Float32Array;
      if (broken) array.fill(0, from * 3, from * 3 + shape.length);
      else array.set(shape, from * 3);
      position.addUpdateRange(from * 3, shape.length);
      position.needsUpdate = true;
    }
  }

  /** Every pane of the town in one draw, and another for the splinters that stay in the frames. */
  #glaze(): void {
    const { panes } = this.map;
    if (!panes.length) return;
    const splinters: number[] = [];
    for (let i = 0; i < 22; i++) {
      const [side, at, wide, high] = [
        i % 4,
        this.#rnd() - 0.5,
        0.05 + this.#rnd() * 0.07,
        0.05 + this.#rnd() * 0.17,
      ];
      const edge = side < 2 ? -0.5 : 0.5;
      const inner = edge - Math.sign(edge) * high;
      const points = [
        [at - wide, edge],
        [at + wide, edge],
        [at + wide * (this.#rnd() - 0.5), inner],
      ];
      for (const [u, v] of points) splinters.push(...(side % 2 ? [u!, v!, 0] : [v!, u!, 0]));
    }
    const jagged = new THREE.BufferGeometry();
    jagged.setAttribute('position', new THREE.Float32BufferAttribute(splinters, 3));
    jagged.setAttribute(
      'uv',
      new THREE.Float32BufferAttribute(new Array((splinters.length / 3) * 2).fill(0.5), 2),
    );
    jagged.computeVertexNormals();
    const glass = (map: THREE.Texture | null, opacity: number) =>
      new THREE.MeshBasicMaterial({
        color: '#dceff2',
        map,
        transparent: true,
        opacity,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
    const whole = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      glass(streaks(), 0.85),
      panes.length,
    );
    const shards = new THREE.InstancedMesh(jagged, glass(null, 0.5), panes.length);
    const matrices = panes.map(({ at: [x, y, z], axis, width, height }) =>
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y + height / 2, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), axis === 'x' ? 0 : Math.PI / 2),
        new THREE.Vector3(width, height, 1),
      ),
    );
    matrices.forEach((m, i) => {
      whole.setMatrixAt(i, m);
      shards.setMatrixAt(i, NOWHERE);
    });
    whole.computeBoundingSphere();
    shards.boundingSphere = whole.boundingSphere!.clone();
    this.#glass = { whole, shards, matrices };
    this.add(whole, shards);
  }

  /** What can be seen but not reached. */
  #surroundings(): void {
    for (const l of this.map.landmarks) this.#landmark(l);
    const { min, max } = this.map.bounds;
    const edge = (from: Point, to: Point) => {
      const b = this.#at(from[0], from[2]);
      if (this.#scenery.fence === 'fence') return props.fence(b, from, to);
      const max: Point = [to[0], 1.5, to[2]];
      this.#rail(b, { kind: 'bars', min: from, max, colors: ['', ''], brick: false });
    };
    // A little further than where the way ends, so nobody stops short of nothing.
    const [x0, x1, z0, z1] = [min[0] - 0.35, max[0] + 0.35, min[2] - 0.35, max[2] + 0.35];
    for (let i = 0; i < 6; i++) {
      const [a, c] = [i / 6, (i + 1) / 6].map((k) => z0 + (z1 - z0) * k) as [number, number];
      edge([x0, 0, a], [x0, 0, c]);
      edge([x1, 0, a], [x1, 0, c]);
    }
    for (let i = 0; i < 4; i++) {
      const [a, c] = [i / 4, (i + 1) / 4].map((k) => x0 + (x1 - x0) * k) as [number, number];
      edge([a, 0, z0], [c, 0, z0]);
      edge([a, 0, z1], [c, 0, z1]);
    }
    const b = this.#at(200, 200);
    for (let i = 0; i < 40; i++) {
      const s = i % 2 ? 1 : -1;
      const z = -85 + this.#rnd() * 170;
      const x =
        s * (Math.abs(z) > 48 ? this.#rnd() * (50 + this.#extra) : 27 + this.#extra + this.#rnd() * 34);
      this.#scenery.scatter(b, i, x, z, this.#rnd);
    }
  }

  #landmark({ kind, at: [x, , z], turn, length }: Landmark): void {
    const b = this.#at(x, z);
    if (kind === 'watertower') return props.waterTower(b, [x, 0, z]);
    if (kind === 'headframe') return headframe(b, x, z, 1);
    if (kind === 'locomotive') return locomotive(b, x, z);
    if (kind === 'wheels') return carWheels(b, x, z, length);
    if (kind === 'rails') {
      const a = (turn * Math.PI) / 180;
      return rails(b, [x, z], [x + Math.sin(a) * length, z + Math.cos(a) * length]);
    }
    windmill(b, x, z);
    this.#mill = new THREE.Mesh(windmillWheel().build(), paintedMaterial);
    this.#mill.castShadow = true;
    this.#mill.position.set(x, 8, z - 0.5);
    this.add(this.#mill);
  }

  /** Dry tufts where nobody walks, and never through a floor. */
  #grass(): void {
    const count = Math.round(this.#scenery.grass * (1 + this.#extra / 46));
    const mesh = new THREE.InstancedMesh(props.grassGeometry(), paintedMaterial, count);
    const matrix = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    let placed = 0;
    for (let tries = 0; placed < count && tries < 4000; tries++) {
      const x = (this.#rnd() - 0.5) * (92 + this.#extra * 2);
      const z = (this.#rnd() - 0.5) * 130;
      if (Math.abs(x) < 3.6 && Math.abs(z) < 46) continue;
      if (taken(this.map, x, z, 0.2)) continue;
      const size = 0.6 + this.#rnd() * 1.1;
      matrix.compose(
        new THREE.Vector3(x, 0, z),
        q.setFromAxisAngle(up, this.#rnd() * 6.3),
        new THREE.Vector3(size, size, size),
      );
      mesh.setMatrixAt(placed++, matrix);
    }
    mesh.count = placed;
    mesh.receiveShadow = true;
    this.add(mesh);
  }

  // ---------------------------------------------------------------- moving parts

  /** A hinge at a point, with +X along the closed leaf. */
  #hinge(at: Point, along: readonly [number, number], leaf: GeometryBuilder): THREE.Group {
    const place = new THREE.Group();
    place.position.set(...at);
    place.rotation.y = Math.atan2(-along[1], along[0]);
    const pivot = new THREE.Group();
    const mesh = new THREE.Mesh(leaf.build(), paintedMaterial);
    mesh.castShadow = mesh.receiveShadow = true;
    pivot.add(mesh);
    place.add(pivot);
    this.add(place);
    return pivot;
  }

  #leaf(door: Door): void {
    const b = new GeometryBuilder();
    const { width: w, height: h } = door;
    if (door.style === 'bars') {
      for (const y of [0.04, h / 2, h - 0.04]) b.box(w - 0.04, 0.07, 0.05, '#474b4e', { at: [w / 2, y, 0] });
      const n = Math.round(w / 0.14);
      for (let i = 0; i <= n; i++)
        b.box(0.032, h, 0.032, '#53585b', { at: [0.03 + ((w - 0.06) * i) / n, h / 2, 0] });
      b.box(0.14, 0.2, 0.08, '#3a3d40', { at: [w - 0.14, h * 0.45, 0] });
    } else if (door.style === 'vault') {
      b.box(w - 0.04, h - 0.02, 0.11, '#4a5055', { at: [w / 2, h / 2, 0] });
      for (const s of [-1, 1]) {
        b.box(w - 0.3, h - 0.3, 0.02, '#5d656b', { at: [w / 2, h / 2, s * 0.06] });
        b.add(new THREE.TorusGeometry(0.18, 0.022, 6, 18), '#c9a24f', { at: [w / 2, h * 0.5, s * 0.1] });
        for (const r of [0, 60, 120])
          b.box(0.38, 0.025, 0.025, '#c9a24f', { at: [w / 2, h * 0.5, s * 0.1], rot: [0, 0, r] });
      }
    } else {
      const n = 5;
      for (let i = 0; i < n; i++)
        b.box((w - 0.05) / n - 0.008, h - 0.03, 0.05, '#83552f', {
          at: [0.025 + ((i + 0.5) * (w - 0.05)) / n, h / 2, 0],
          vary: 0.1,
        });
      for (const s of [-1, 1]) {
        for (const y of [0.25, h / 2, h - 0.25])
          b.box(w - 0.12, 0.13, 0.025, '#6a4324', { at: [w / 2, y, s * 0.035] });
      }
    }
    const pivot = this.#hinge(door.hinge, door.along, b);
    let latch: THREE.Mesh | null = null;
    if (door.style === 'wood') {
      const handle = new GeometryBuilder();
      handle.cylinder(0.016, 0.016, 0.18, 7, '#8d6a2c', { rot: [90, 0, 0] });
      for (const s of [-1, 1]) {
        handle.box(0.05, 0.12, 0.012, '#8d6a2c', { at: [0, 0, s * 0.053] });
        handle.box(0.14, 0.024, 0.02, '#c9a24f', { at: [-0.055, 0, s * 0.09] });
        handle.add(new THREE.SphereGeometry(0.02, 7, 5), '#c9a24f', { at: [-0.125, 0, s * 0.09] });
      }
      latch = new THREE.Mesh(handle.build(), paintedMaterial);
      latch.position.set(w - 0.1, h * 0.46, 0);
      pivot.add(latch);
    }
    this.#leaves.push({
      pivot,
      latch,
      door,
      open: false,
      side: 1,
      angle: 0,
      velocity: 0,
      since: 9,
      shudder: 0,
      resting: true,
    });
  }

  #addBatwing(f: Frame): void {
    const half = f.width / 2 - 0.06;
    const direction = f.axis === 'x' ? ([1, 0] as const) : ([0, 1] as const);
    for (const side of [-1, 1]) {
      const b = new GeometryBuilder();
      const n = 7;
      for (let i = 0; i < n; i++)
        b.box(half / n - 0.012, 1.02, 0.03, '#8d5a34', {
          at: [((i + 0.5) * half) / n, 1.05 + Math.sin((i / (n - 1)) * Math.PI) * 0.05, 0],
          vary: 0.12,
        });
      for (const y of [0.62, 1.46]) b.box(half - 0.03, 0.1, 0.05, f.color, { at: [half / 2, y, 0] });
      const hinge: Point = [
        f.at[0] + direction[0] * side * half,
        f.at[1],
        f.at[2] + direction[1] * side * half,
      ];
      const pivot = this.#hinge(hinge, [-direction[0] * side, -direction[1] * side], b);
      this.#batwings.push({ pivot, frame: f, side, angle: 0, velocity: 0 });
    }
  }

  /** Doors swing with weight, and swinging leaves give way to who walks by. */
  animate(dt: number, doors: number, people: readonly { x: number; y: number; z: number }[]): void {
    super.update(dt);
    for (const leaf of this.#leaves) this.#swing(leaf, dt, (doors & (1 << leaf.door.id)) !== 0, people);
    if (this.#mill) this.#mill.rotation.z += dt * (0.9 + Math.sin(this.time * 0.3) * 0.4);
    const breeze = Math.sin(this.time * 1.7) * 0.05;
    for (const wing of this.#batwings) {
      const [x, y, z] = wing.frame.at;
      const alongX = wing.frame.axis === 'x';
      let push = 0;
      for (const p of people) {
        if (Math.abs(p.y - y) > 1.5) continue;
        const [across, along] = alongX ? [p.z - z, p.x - x] : [p.x - x, p.z - z];
        if (Math.abs(along) > 1 || Math.abs(across) > 0.95) continue;
        push = across > 0 ? 1 : -1;
      }
      // Each leaf opens away from the person, whatever side its hinge is on.
      const wanted = push * wing.side * (alongX ? -1 : 1) * 1.35 + breeze * wing.side;
      wing.velocity += ((wanted - wing.angle) * 70 - wing.velocity * (push ? 14 : 4.5)) * dt;
      wing.angle += wing.velocity * dt;
      wing.pivot.rotation.y = wing.angle;
    }
  }

  #swing(
    leaf: Leaf,
    dt: number,
    open: boolean,
    people: readonly { x: number; y: number; z: number }[],
  ): void {
    if (open !== leaf.open) {
      leaf.open = open;
      leaf.since = 0;
      leaf.resting = false;
      if (open && Math.abs(leaf.angle) < 0.3 && leaf.door.style === 'wood')
        leaf.side = this.#awayFrom(leaf.door, people);
    }
    if (leaf.resting) return;
    leaf.since += dt;
    // The latch goes first, and only then the leaf moves.
    const turn = Math.sin(Math.min(1, leaf.since / 0.3) * Math.PI);
    if (leaf.latch) leaf.latch.rotation.z = -0.8 * turn;
    if (leaf.since < 0.07) return;
    const heavy = leaf.door.style === 'vault' ? 0.45 : 1;
    const wanted = open ? OPEN : 0;
    // Pushed at first, then it only has its own weight and the friction of the hinges.
    const pull = (open ? 34 : 46) * heavy;
    leaf.velocity += ((wanted - leaf.angle) * pull - leaf.velocity * (open ? 5.4 : 4.2) * heavy ** 0.5) * dt;
    leaf.angle += leaf.velocity * dt;
    const limit = open ? OPEN + 0.12 : 0;
    const beyond = open ? leaf.angle > limit : leaf.angle < 0;
    if (beyond) {
      // Against the wall or the frame: a knock, and part of the way back.
      const speed = Math.abs(leaf.velocity);
      leaf.angle = limit;
      leaf.velocity *= -0.24;
      if (speed > 1.2) this.onKnock(leaf.door, open, Math.min(1, speed / 8));
      leaf.shudder = Math.min(1, speed / 7);
    }
    leaf.shudder *= Math.exp(-11 * dt);
    if (Math.abs(leaf.angle - wanted) < 0.002 && Math.abs(leaf.velocity) < 0.01 && leaf.since > 0.4) {
      leaf.angle = wanted;
      leaf.velocity = leaf.shudder = 0;
      leaf.resting = true;
    }
    leaf.pivot.rotation.y = -leaf.side * leaf.angle;
    // Boards flex when they hit something.
    leaf.pivot.rotation.x = Math.sin(leaf.since * 70) * 0.012 * leaf.shudder;
  }

  /** Which way a door gives when pushed by whoever is closest to it. */
  #awayFrom({ hinge, along, width }: Door, people: readonly { x: number; y: number; z: number }[]): 1 | -1 {
    let [closest, side]: [number, 1 | -1] = [2.6, 1];
    for (const p of people) {
      const [dx, dz] = [p.x - hinge[0] - (along[0] * width) / 2, p.z - hinge[2] - (along[1] * width) / 2];
      const distance = Math.hypot(dx, dz);
      if (Math.abs(p.y - hinge[1]) > 1.5 || distance > closest) continue;
      closest = distance;
      side = dx * -along[1] + dz * along[0] > 0 ? -1 : 1;
    }
    return side;
  }

  /** Whether a point is under a roof. */
  indoors(x: number, y: number, z: number): boolean {
    return this.map.rooms.some(
      ({ min, max }) => x > min[0] && x < max[0] && y >= min[1] && y < max[1] && z > min[2] && z < max[2],
    );
  }
}
