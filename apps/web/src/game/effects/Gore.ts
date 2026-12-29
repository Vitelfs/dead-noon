import type { BodyPart } from '@dead-noon/shared-types';
import * as THREE from 'three';
import { GeometryBuilder } from '../assets/GeometryBuilder.ts';
import { paintedMaterial } from '../assets/materials.ts';
import type { BurstOptions } from './Effects.ts';

const MAX_STAINS = 260;
const MAX_DEBRIS = 40;
const GRAVITY = 9.8;
const UP = new THREE.Vector3(0, 1, 0);

interface Debris {
  object: THREE.Object3D;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  /** Height of the centre when it lies on the ground. */
  radius: number;
  /** Longest direction in its own space: it ends up lying flat. */
  axis: THREE.Vector3;
  bleeds: number;
  resting: boolean;
  onLand: (() => void) | null;
  dispose: () => void;
}

interface Emitter {
  from: THREE.Object3D;
  left: number;
  next: number;
}

interface Stain {
  at: THREE.Vector3;
  delay: number;
  size: number;
  growth: number;
}

const random = (spread: number) => (Math.random() - 0.5) * 2 * spread;
const v = new THREE.Vector3();
const w = new THREE.Vector3();
const q = new THREE.Quaternion();
const m = new THREE.Matrix4();

/** Irregular puddle with a few loose drops around it. */
function stainGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const blob = (x: number, z: number, radius: number, sides: number, seed: number) => {
    const r = (i: number) =>
      radius * (0.78 + 0.22 * Math.sin(i * 2.4 + seed) + 0.12 * Math.sin(i * 5.1 + seed));
    for (let i = 0; i < sides; i++) {
      const [a, b] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
      const [ra, rb] = [r(i), r((i + 1) % sides)];
      positions.push(
        x,
        0,
        z,
        x + Math.sin(a) * ra,
        0,
        z + Math.cos(a) * ra,
        x + Math.sin(b) * rb,
        0,
        z + Math.cos(b) * rb,
      );
    }
  };
  blob(0, 0, 0.72, 16, 1);
  for (let i = 0; i < 6; i++)
    blob(Math.sin(i * 2.3) * (0.86 + (i % 3) * 0.12), Math.cos(i * 2.3) * 0.95, 0.07 + (i % 3) * 0.04, 7, i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.computeVertexNormals();
  return g;
}

function stumpGeometry(rx: number, rz: number): THREE.BufferGeometry {
  const b = new GeometryBuilder();
  // Flesh with a ragged rim, and the bone in the middle. It points along +Y.
  b.cylinder(rx * 0.8, rx * 0.98, 0.022, 11, '#7d1510', {
    at: [0, 0.006, 0],
    scale: [1, 1, rz / rx],
    faceVary: 0.2,
  });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    b.add(new THREE.ConeGeometry(rx * 0.24, 0.03 + (i % 3) * 0.014, 4), i % 2 ? '#971d14' : '#5c0d0a', {
      at: [Math.sin(a) * rx * 0.74, 0.018, Math.cos(a) * rz * 0.74],
      rot: [Math.cos(a) * 24, 0, -Math.sin(a) * 24],
    });
  }
  b.cylinder(rx * 0.24, rx * 0.3, 0.05, 7, '#e4d6b8', { at: [0, 0.03, 0], faceVary: 0.06 });
  return b.build();
}

/** Where each part comes off: bone it hangs from, height on that bone, and size of the cut. */
export const CUTS = {
  head: { bone: 'neck', y: 0.082, rx: 0.052, rz: 0.058, up: true },
  gunArm: { bone: 'upperArmR', y: -0.215, rx: 0.052, rz: 0.057, up: false },
  offArm: { bone: 'upperArmL', y: -0.215, rx: 0.052, rz: 0.057, up: false },
  gunLeg: { bone: 'thighR', y: -0.41, rx: 0.058, rz: 0.064, up: false },
  offLeg: { bone: 'thighL', y: -0.41, rx: 0.058, rz: 0.064, up: false },
} as const satisfies Record<BodyPart, object>;

const stumps = new Map<BodyPart, THREE.BufferGeometry>();
/** Open wound of a part. By default it faces away from the body. */
export function createStump(part: BodyPart, towardsBody = false): THREE.Mesh {
  const cut = CUTS[part];
  let geometry = stumps.get(part);
  if (!geometry) stumps.set(part, (geometry = stumpGeometry(cut.rx, cut.rz)));
  const mesh = new THREE.Mesh(geometry, paintedMaterial);
  if (cut.up === towardsBody) mesh.rotation.x = Math.PI;
  return mesh;
}

/** Freezes a skinned mesh in its current pose, centred on itself. */
export function freeze(mesh: THREE.SkinnedMesh): { geometry: THREE.BufferGeometry; center: THREE.Vector3 } {
  const source = mesh.geometry.getAttribute('position');
  const position = new Float32Array(source.count * 3);
  const center = new THREE.Vector3();
  for (let i = 0; i < source.count; i++) {
    v.fromBufferAttribute(source, i);
    mesh.applyBoneTransform(i, v).applyMatrix4(mesh.matrixWorld);
    v.toArray(position, i * 3);
    center.add(v);
  }
  center.divideScalar(source.count);
  for (let i = 0; i < position.length; i++) position[i]! -= center.getComponent(i % 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  for (const name of ['color', 'uv', 'surface']) {
    geometry.setAttribute(name, mesh.geometry.getAttribute(name).clone());
  }
  geometry.computeVertexNormals();
  return { geometry, center };
}

/** Blood, and everything that falls off. Particles belong to Effects; what stays lives here. */
export class Gore extends THREE.Group {
  /** When off there is no blood or dismemberment, only a gun that falls. */
  enabled = true;
  /** Height of whatever is under a point. The street of the duel is flat; a town has storeys. */
  floor: (x: number, y: number, z: number) => number = () => 0;
  #stains: THREE.InstancedMesh;
  #spots: { size: number; target: number; growth: number; at: THREE.Vector3; turn: number }[] = [];
  #cursor = 0;
  #pending: Stain[] = [];
  #debris: Debris[] = [];
  #emitters: Emitter[] = [];
  #chunks: THREE.BufferGeometry[] = [];

  constructor(
    private readonly burst: (at: THREE.Vector3, direction: THREE.Vector3, o: BurstOptions) => void,
  ) {
    super();
    this.#stains = new THREE.InstancedMesh(
      stainGeometry(),
      new THREE.MeshStandardMaterial({
        color: '#6d0d09',
        roughness: 0.42,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      MAX_STAINS,
    );
    this.#stains.count = 0;
    this.#stains.receiveShadow = true;
    this.#stains.frustumCulled = false;
    this.add(this.#stains);
    for (let i = 0; i < 5; i++) {
      const b = new GeometryBuilder();
      const chunk = new THREE.IcosahedronGeometry(1, 0);
      const color = ['#8c1a12', '#c08a66', '#e6dac0', '#6b110c', '#a3261b'][i]!;
      b.add(chunk, (p) => (p.y > 0.2 ? color : '#7a130e'), {
        scale: [1, 0.55 + i * 0.1, 0.8],
        faceVary: 0.2,
      });
      this.#chunks.push(b.build());
    }
  }

  /** Droplets in the air, and the marks they leave where they land. */
  spray(at: THREE.Vector3, direction: THREE.Vector3, amount: number): void {
    if (!this.enabled) return;
    const count = Math.round(26 * amount);
    this.burst(at, direction, {
      count,
      color: '#6a0a06',
      speed: 3.4,
      spread: 0.55,
      size: 0.04,
      grow: 0,
      life: 0.8,
      gravity: GRAVITY,
      opacity: 1,
      drag: 0.4,
    });
    this.burst(at, direction, {
      count: Math.round(9 * amount),
      color: '#6e0d08',
      speed: 1.5,
      spread: 0.7,
      size: 0.13,
      grow: 0.7,
      life: 0.5,
      gravity: 1.5,
      opacity: 0.32,
      drag: 3,
    });
    for (let i = 0; i < 5 * amount; i++) {
      const speed = 1 + Math.random() * 2.4;
      w.copy(direction).multiplyScalar(speed);
      w.x += random(0.9);
      w.y += random(0.9);
      w.z += random(0.9);
      const drop = at.y - this.floor(at.x, at.y, at.z);
      const time = (w.y + Math.sqrt(Math.max(0, w.y * w.y + 2 * GRAVITY * drop))) / GRAVITY;
      const landing = new THREE.Vector3(at.x + w.x * time, 0, at.z + w.z * time);
      landing.y = this.floor(landing.x, at.y, landing.z);
      this.#pending.push({ at: landing, delay: time, size: 0.03 + Math.random() ** 2 * 0.13, growth: 0 });
    }
  }

  /** Puddle that spreads slowly. */
  pool(at: THREE.Vector3, size = 0.6): void {
    if (this.enabled) this.#pending.push({ at: at.clone(), delay: 0.3, size, growth: size / 5 });
  }

  /** Pulses of blood out of a wound, along its +Y, for a few seconds. */
  bleed(from: THREE.Object3D, seconds: number): void {
    if (this.enabled) this.#emitters.push({ from, left: seconds, next: 0 });
  }

  throw(
    object: THREE.Object3D,
    velocity: THREE.Vector3,
    o: Partial<Pick<Debris, 'radius' | 'axis' | 'bleeds' | 'onLand' | 'dispose'>> & { spin?: number } = {},
  ): void {
    if (this.#debris.length >= MAX_DEBRIS) this.#remove(this.#debris[0]!);
    this.add(object);
    const spin = o.spin ?? 9;
    this.#debris.push({
      object,
      velocity: velocity.clone(),
      spin: new THREE.Vector3(random(spin), random(spin * 0.4), random(spin)),
      radius: o.radius ?? 0.05,
      axis: o.axis ?? UP,
      bleeds: o.bleeds ?? 0,
      resting: false,
      onLand: o.onLand ?? null,
      dispose: o.dispose ?? (() => {}),
    });
  }

  burstHead(at: THREE.Vector3, direction: THREE.Vector3): void {
    if (!this.enabled) return;
    this.spray(at, w.copy(direction).multiplyScalar(0.6).add(UP).normalize().clone(), 3.4);
    this.spray(at, direction, 2.2);
    for (let i = 0; i < 15; i++) {
      const chunk = new THREE.Mesh(this.#chunks[i % this.#chunks.length], paintedMaterial);
      chunk.scale.setScalar(0.016 + Math.random() * 0.03);
      chunk.castShadow = true;
      chunk.position.set(at.x + random(0.06), at.y + random(0.07), at.z + random(0.06));
      v.copy(direction).multiplyScalar(1 + Math.random() * 2.6);
      v.x += random(1.7);
      v.y += 1 + Math.random() * 2.8;
      v.z += random(1.7);
      this.throw(chunk, v, { radius: 0.02, spin: 20, bleeds: 0.35 });
    }
  }

  /** Between rounds pieces are cleaned up; the stains stay for the whole match. */
  clearDebris(): void {
    for (const d of [...this.#debris]) this.#remove(d);
    this.#emitters.length = 0;
  }

  wash(): void {
    this.clearDebris();
    this.#pending.length = 0;
    this.#spots.length = 0;
    this.#cursor = 0;
    this.#stains.count = 0;
  }

  #remove(d: Debris): void {
    d.object.removeFromParent();
    d.dispose();
    this.#debris.splice(this.#debris.indexOf(d), 1);
  }

  #place(i: number): void {
    const s = this.#spots[i]!;
    // A hair apart in height, so overlapping stains do not flicker.
    v.set(s.at.x, s.at.y + 0.022 + (i % 60) * 0.00012, s.at.z);
    m.compose(v, q.setFromAxisAngle(UP, s.turn), w.set(s.size, 1, s.size * (0.75 + (i % 5) * 0.1)));
    this.#stains.setMatrixAt(i, m);
    this.#stains.instanceMatrix.needsUpdate = true;
  }

  #stain(p: Stain): void {
    const i = this.#cursor;
    this.#cursor = (i + 1) % MAX_STAINS;
    this.#spots[i] = {
      at: p.at,
      size: p.growth ? 0.05 : p.size,
      target: p.size,
      growth: p.growth,
      turn: Math.random() * 6.3,
    };
    this.#stains.count = Math.max(this.#stains.count, i + 1);
    this.#place(i);
  }

  update(dt: number): void {
    for (let i = this.#pending.length - 1; i >= 0; i--) {
      const p = this.#pending[i]!;
      if ((p.delay -= dt) > 0) continue;
      this.#pending.splice(i, 1);
      this.#stain(p);
    }
    this.#spots.forEach((s, i) => {
      if (s.size >= s.target) return;
      s.size = Math.min(s.target, s.size + s.growth * dt);
      this.#place(i);
    });
    for (let i = this.#emitters.length - 1; i >= 0; i--) {
      const e = this.#emitters[i]!;
      e.left -= dt;
      if (e.left <= 0) this.#emitters.splice(i, 1);
      else if ((e.next -= dt) <= 0) {
        e.next = 0.16;
        const strength = Math.min(1, e.left / 2);
        e.from.updateWorldMatrix(true, false);
        const at = e.from.getWorldPosition(new THREE.Vector3());
        const out = new THREE.Vector3(0, 1, 0).transformDirection(e.from.matrixWorld);
        this.spray(at, out.multiplyScalar(0.35 + 0.45 * strength), 0.3 * strength + 0.1);
      }
    }
    for (const d of this.#debris) if (!d.resting) this.#simulate(d, dt);
  }

  #simulate(d: Debris, dt: number): void {
    const { object, velocity, spin } = d;
    velocity.y -= GRAVITY * dt;
    object.position.addScaledVector(velocity, dt);
    const speed = spin.length();
    if (speed > 0.01)
      object.quaternion.premultiply(q.setFromAxisAngle(v.copy(spin).divideScalar(speed), speed * dt));
    if (d.bleeds > 0 && this.enabled && (d.bleeds -= dt * (0.5 + Math.random())) <= 0) {
      this.spray(object.position, UP, 0.12);
      d.bleeds = velocity.lengthSq() > 1 ? 0.12 : 0;
    }
    const { x, y, z } = object.position;
    const ground = this.floor(x, y + 0.3, z) + d.radius;
    if (y > ground) return;
    object.position.y = ground;
    if (velocity.y < -0.6) {
      d.onLand?.();
      d.onLand = null;
      velocity.y *= -0.28;
    } else velocity.y = 0;
    const friction = Math.exp(-7 * dt);
    velocity.x *= friction;
    velocity.z *= friction;
    spin.multiplyScalar(Math.exp(-9 * dt));
    // Settles on its side instead of balancing on an end.
    v.copy(d.axis).applyQuaternion(object.quaternion);
    w.set(v.x, 0, v.z);
    if (w.lengthSq() < 1e-4) w.set(1, 0, 0);
    q.setFromUnitVectors(v, w.normalize());
    object.quaternion.premultiply(q.slerp(new THREE.Quaternion(), Math.exp(-12 * dt)));
    if (velocity.lengthSq() < 0.002 && Math.abs(v.y) < 0.02) d.resting = true;
  }

  override dispose(): void {
    this.wash();
    this.#stains.geometry.dispose();
    (this.#stains.material as THREE.Material).dispose();
    this.#stains.dispose();
    for (const g of this.#chunks) g.dispose();
  }
}
