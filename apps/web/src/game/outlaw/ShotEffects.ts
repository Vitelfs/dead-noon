import type { GunId, Impact, Point, Surface } from '@dead-noon/shared-types';
import * as THREE from 'three';
import { Effects } from '../effects/Effects.ts';

const TRACERS = 28;
const MARKS = 96;
const MARK_SECONDS = 25;
const SCORCHES = 24;
const SMOKE: Record<GunId, number> = {
  revolver: 1,
  heavy: 1.5,
  derringer: 0.8,
  rifle: 1.2,
  shotgun: 1.8,
  blunderbuss: 3,
  sharps: 2.6,
};
const DEBRIS = {
  dirt: { color: '#d8ae7c', count: 14, size: 0.13, speed: 2.4 },
  wood: { color: '#b98a56', count: 9, size: 0.06, speed: 2.6 },
  stone: { color: '#c9bda6', count: 10, size: 0.08, speed: 2.8 },
  metal: { color: '#ffce7a', count: 7, size: 0.02, speed: 6 },
  hay: { color: '#dcb963', count: 10, size: 0.07, speed: 1.6 },
  cloth: { color: '#cdbd9c', count: 8, size: 0.05, speed: 1.5 },
  glass: { color: '#e4f4f6', count: 9, size: 0.035, speed: 3.4 },
} as const satisfies Record<Surface, object>;
const up = new THREE.Vector3(0, 1, 0);

/** Soft disc of light. */
function glow(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d')!;
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,214,140,0.85)');
  g.addColorStop(0.6, 'rgba(255,120,40,0.28)');
  g.addColorStop(1, 'rgba(255,80,20,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

/** Shots of up to eight players at once, over the particles that both modes share. */
export class ShotEffects extends THREE.Group {
  readonly effects = new Effects();
  #tracers: { mesh: THREE.Mesh; age: number }[] = [];
  #marks: THREE.InstancedMesh;
  #markAge = new Float32Array(MARKS).fill(MARK_SECONDS);
  #markBase = Array.from({ length: MARKS }, () => new THREE.Matrix4());
  #cursor = 0;
  /** Always in the scene: a light that came and went would recompile every material. */
  #blaze = new THREE.PointLight('#ffb060', 0, 26, 1.6);
  #fireball: THREE.Sprite;
  #blastAge = 9;
  #scorches: THREE.InstancedMesh;
  #scorched = 0;
  #tracer = 0;

  constructor() {
    super();
    const g = new THREE.CylinderGeometry(0.004, 0.011, 1, 4, 1, true);
    g.rotateX(Math.PI / 2).translate(0, 0, 0.5);
    for (let i = 0; i < TRACERS; i++) {
      const mesh = new THREE.Mesh(
        g,
        new THREE.MeshBasicMaterial({
          color: '#ffdf9e',
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        }),
      );
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.#tracers.push({ mesh, age: 1 });
      this.add(mesh);
    }
    const mark = new THREE.CircleGeometry(1, 7);
    this.#marks = new THREE.InstancedMesh(
      mark,
      new THREE.MeshBasicMaterial({
        color: '#1c120b',
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
      MARKS,
    );
    this.#marks.frustumCulled = false;
    const nothing = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MARKS; i++) this.#marks.setMatrixAt(i, nothing);
    this.#fireball = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glow(),
        color: '#ffcf7a',
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        fog: false,
      }),
    );
    this.#fireball.visible = false;
    this.#fireball.renderOrder = 5;
    const burnt = new THREE.CircleGeometry(1, 22);
    burnt.rotateX(-Math.PI / 2);
    const edge = burnt.getAttribute('position');
    for (let i = 1; i < edge.count; i++) {
      const k = 0.74 + 0.26 * Math.abs(Math.sin(i * 2.7));
      edge.setXYZ(i, edge.getX(i) * k, 0, edge.getZ(i) * k);
    }
    this.#scorches = new THREE.InstancedMesh(
      burnt,
      new THREE.MeshBasicMaterial({
        color: '#1a120c',
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      }),
      SCORCHES,
    );
    this.#scorches.frustumCulled = false;
    this.#scorches.count = 0;
    this.add(this.effects, this.#marks, this.#blaze, this.#fireball, this.#scorches);
  }

  muzzle(gun: GunId, at: THREE.Vector3, direction: THREE.Vector3, camera: THREE.Camera): void {
    this.effects.muzzleFlash(at, direction, camera);
    const amount = SMOKE[gun];
    if (amount < 1.2) return;
    this.effects.burst(at, direction, {
      count: Math.round(amount * 12),
      color: '#a59a88',
      speed: 2.6 * amount,
      spread: 0.4,
      size: 0.12 * amount,
      grow: 0.7,
      life: 0.9 + amount * 0.4,
      gravity: -0.2,
      opacity: 0.2,
      drag: 3,
    });
  }

  tracer(from: THREE.Vector3, to: THREE.Vector3): void {
    const t = this.#tracers[this.#tracer++ % TRACERS]!;
    t.mesh.position.copy(from);
    t.mesh.lookAt(to);
    t.mesh.scale.set(1, 1, from.distanceTo(to));
    t.age = 0;
  }

  impact({ at, surface, normal: out }: Impact, incoming: THREE.Vector3): void {
    const p = new THREE.Vector3(...at);
    if (surface === 'none') return;
    if (surface === 'body') return this.effects.impactBody(p, incoming);
    const normal = out ? new THREE.Vector3(...out) : up;
    const { color, count, size, speed } = DEBRIS[surface];
    this.effects.burst(p, normal, {
      count,
      color,
      speed,
      spread: 0.65,
      size,
      grow: surface === 'dirt' ? 0.7 : 0.15,
      life: 0.55,
      gravity: surface === 'dirt' ? 1.5 : 7,
      opacity: surface === 'metal' ? 1 : 0.7,
      glow: surface === 'metal',
    });
    if (surface === 'dirt' || surface === 'glass') return;
    const i = this.#cursor++ % MARKS;
    this.#markBase[i]!.compose(
      p.addScaledVector(normal, 0.024),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal),
      new THREE.Vector3(1, 1, 1).multiplyScalar(0.018 + Math.random() * 0.012),
    );
    this.#marks.setMatrixAt(i, this.#markBase[i]!);
    this.#marks.instanceMatrix.needsUpdate = true;
    this.#markAge[i] = 0;
  }

  /** An object that falls apart, and takes the bullet holes that it had. */
  shatter(min: Point, max: Point, surface: Surface): void {
    const { color } = DEBRIS[surface];
    const at = new THREE.Vector3(...min).add(new THREE.Vector3(...max)).multiplyScalar(0.5);
    const glass = surface === 'glass';
    const size = glass ? 0.7 : Math.cbrt((max[0] - min[0]) * (max[1] - min[1]) * (max[2] - min[2]));
    for (const [count, grain, speed] of [
      [26, 0.16, 3.4],
      [40, 0.06, 4.6],
    ] as const)
      this.effects.burst(at, up, {
        count,
        color,
        speed: speed * Math.sqrt(size),
        spread: 1,
        size: glass ? grain * 0.45 : grain,
        grow: 0,
        life: 1,
        gravity: 9,
        opacity: 1,
      });
    if (!glass) this.scuff(at.clone().setY(min[1] + 0.1), 1.2);
    const p = new THREE.Vector3();
    const box = new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max)).expandByScalar(0.08);
    for (let i = 0; i < MARKS; i++)
      if (box.containsPoint(p.setFromMatrixPosition(this.#markBase[i]!)))
        this.#markAge[i] = MARK_SECONDS - 1e-6;
  }

  /** Dynamite. `floor` is the height of the ground under it. */
  blast(at: THREE.Vector3, floor: number): void {
    const p = at.clone().setY(at.y + 0.3);
    this.#blastAge = 0;
    this.#blaze.position.copy(p).setY(p.y + 0.8);
    this.#fireball.position.copy(p);
    const common = { spread: 1, gravity: 0, drag: 2.6 };
    // Smoke goes first, so that the fire is drawn over it.
    this.effects.burst(p, up, {
      ...common,
      count: 60,
      color: '#6a5d50',
      speed: 8,
      size: 1.5,
      grow: 2.6,
      life: 2.8,
      gravity: -0.5,
      opacity: 0.42,
    });
    this.effects.burst(p, up, {
      ...common,
      count: 46,
      color: '#ffb347',
      glow: true,
      speed: 15,
      size: 1.3,
      grow: 2.6,
      life: 0.42,
      opacity: 0.85,
      drag: 5,
    });
    this.effects.burst(p, up, {
      ...common,
      count: 30,
      color: '#ff6a24',
      glow: true,
      speed: 11,
      size: 1.5,
      grow: 3,
      life: 0.62,
      opacity: 0.6,
      drag: 5,
    });
    this.effects.burst(p, up, {
      ...common,
      count: 50,
      color: '#c99d6c',
      speed: 13,
      spread: 0.8,
      size: 0.26,
      grow: 0.5,
      life: 1.3,
      gravity: 9,
      opacity: 0.8,
      drag: 1,
    });
    this.effects.burst(p, up, {
      ...common,
      count: 26,
      color: '#ffd27a',
      glow: true,
      speed: 14,
      size: 0.05,
      grow: 0,
      life: 0.9,
      gravity: 9,
      opacity: 1,
      drag: 0.8,
    });
    if (at.y - floor > 0.8) return;
    const i = this.#scorched++ % SCORCHES;
    this.#scorches.count = Math.max(this.#scorches.count, i + 1);
    this.#scorches.setMatrixAt(
      i,
      new THREE.Matrix4().compose(
        new THREE.Vector3(at.x, floor + 0.03 + i * 0.0006, at.z),
        new THREE.Quaternion().setFromAxisAngle(up, i * 1.7),
        new THREE.Vector3(1, 1, 1).multiplyScalar(1.25 + (i % 4) * 0.12),
      ),
    );
    this.#scorches.instanceMatrix.needsUpdate = true;
  }

  /** Sparks of a fuse. */
  sparks(at: THREE.Vector3): void {
    this.effects.burst(at, up, {
      count: 2,
      color: '#ffd68a',
      glow: true,
      speed: 1.4,
      spread: 0.9,
      size: 0.045,
      grow: 0,
      life: 0.28,
      gravity: 3,
      opacity: 1,
    });
    this.effects.burst(at, up, {
      count: 1,
      color: '#b9b1a4',
      speed: 0.5,
      spread: 0.5,
      size: 0.09,
      grow: 0.5,
      life: 0.7,
      gravity: -0.6,
      opacity: 0.3,
    });
  }

  /** A new round starts in a clean town. */
  tidy(): void {
    this.effects.gore.wash();
    this.#scorches.count = this.#scorched = 0;
  }

  /** Dust under a roll or a hard landing. */
  /** Red smoke that marks a place for the whole town. */
  signal(at: THREE.Vector3): void {
    this.effects.burst(at, up, {
      count: 2,
      color: '#c2311f',
      speed: 2.6,
      spread: 0.2,
      size: 0.35,
      grow: 0.75,
      life: 2.6,
      gravity: -0.35,
      drag: 0.5,
      opacity: 0.5,
    });
  }

  scuff(at: THREE.Vector3, amount: number): void {
    this.effects.burst(at, up, {
      count: Math.round(16 * amount),
      color: '#d9b283',
      speed: 1.4,
      spread: 1,
      size: 0.2,
      grow: 0.7,
      life: 0.9,
      gravity: 0.2,
      opacity: 0.34,
    });
  }

  update(dt: number): void {
    this.effects.update(dt);
    this.#blastAge += dt;
    const heat = Math.max(0, 1 - this.#blastAge / 0.45);
    this.#blaze.intensity = 150 * heat ** 2;
    const ball = Math.max(0, 1 - this.#blastAge / 0.24);
    this.#fireball.visible = ball > 0;
    this.#fireball.scale.setScalar(5 + (1 - ball) * 9);
    this.#fireball.material.opacity = ball;
    for (const t of this.#tracers) {
      t.age += dt;
      const k = Math.max(0, 1 - t.age / 0.09);
      t.mesh.visible = k > 0;
      (t.mesh.material as THREE.MeshBasicMaterial).opacity = k * 0.6;
    }
    for (let i = 0; i < MARKS; i++) {
      if (this.#markAge[i]! >= MARK_SECONDS) continue;
      this.#markAge[i]! += dt;
      if (this.#markAge[i]! < MARK_SECONDS) continue;
      this.#marks.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
      this.#marks.instanceMatrix.needsUpdate = true;
    }
  }

  override dispose(): void {
    this.effects.dispose();
    this.#tracers[0]!.mesh.geometry.dispose();
    for (const { mesh } of this.#tracers) (mesh.material as THREE.Material).dispose();
    this.#marks.geometry.dispose();
    (this.#marks.material as THREE.Material).dispose();
    this.#marks.dispose();
    this.#fireball.material.map?.dispose();
    this.#fireball.material.dispose();
    this.#scorches.geometry.dispose();
    (this.#scorches.material as THREE.Material).dispose();
    this.#scorches.dispose();
    this.removeFromParent();
  }
}
