import { type ArenaConfig, aimDirection, toWorld } from '@dead-noon/game-core';
import type { Slot } from '@dead-noon/shared-types';
import * as THREE from 'three';

export class CameraPose {
  position = new THREE.Vector3();
  target = new THREE.Vector3();
  fov = 40;
  copy(o: CameraPose): this {
    this.position.copy(o.position);
    this.target.copy(o.target);
    this.fov = o.fov;
    return this;
  }
}

/** Writes the camera for `t` seconds into the shot. */
export type Shot = (t: number, pose: CameraPose) => void;

const { lerp, clamp, smoothstep, degToRad, radToDeg } = THREE.MathUtils;

/** Decides where the camera is at every moment of a match, and blends or cuts between shots. */
export class CameraDirector {
  cinematicMotion = true;
  shakeEnabled = true;
  #shot: Shot = this.menu();
  #time = 0;
  #blend = 0;
  #blendTime = 0;
  #from = new CameraPose();
  #pose = new CameraPose();
  #shake = 0;
  #clock = 0;

  constructor(
    readonly camera: THREE.PerspectiveCamera,
    private readonly arena: ArenaConfig,
  ) {}

  /** Starts a shot. With `blend` seconds it glides from the current framing, otherwise it cuts. */
  play(shot: Shot, blend = 0): void {
    this.#from.copy(this.#pose);
    this.#shot = shot;
    this.#time = 0;
    this.#blend = blend;
    this.#blendTime = 0;
  }

  shake(amount: number): void {
    if (this.shakeEnabled) this.#shake = Math.min(1, this.#shake + amount);
  }

  update(dt: number): void {
    this.#clock += dt;
    this.#time += dt;
    this.#blendTime += dt;
    this.#shot(this.#time, this.#pose);
    if (this.#blendTime < this.#blend) {
      const k = smoothstep(this.#blendTime / this.#blend, 0, 1);
      this.#pose.position.lerpVectors(this.#from.position, this.#pose.position, k);
      this.#pose.target.lerpVectors(this.#from.target, this.#pose.target, k);
      this.#pose.fov = lerp(this.#from.fov, this.#pose.fov, k);
    }
    const { camera } = this;
    camera.position.copy(this.#pose.position);
    camera.lookAt(this.#pose.target);
    this.#shake *= Math.exp(-7 * dt);
    if (this.#shake > 0.002) {
      const s = this.#shake ** 1.5 * 0.022;
      camera.rotateX(Math.sin(this.#clock * 71) * s);
      camera.rotateY(Math.sin(this.#clock * 59 + 1) * s);
      camera.rotateZ(Math.sin(this.#clock * 47 + 2) * s);
    }
    if (Math.abs(camera.fov - this.#pose.fov) > 0.001) {
      camera.fov = this.#pose.fov;
      camera.updateProjectionMatrix();
    }
  }

  // ---------------------------------------------------------------- shots

  /** Slow movement, or a still frame when the player asked for less motion. */
  #move(t: number, duration: number): number {
    return this.cinematicMotion ? smoothstep(t / duration, 0, 1) : 0.5;
  }

  /** Point relative to a duelist: right, up, forward. */
  #at(out: THREE.Vector3, slot: Slot, right: number, up: number, forward: number): void {
    const p = toWorld(this.arena, slot, { x: right, y: up, z: forward });
    out.set(p.x, p.y, p.z);
  }

  /** Vertical field of view that keeps a horizontal angle visible on any aspect ratio. */
  #fit(horizontal: number, max: number): number {
    const v = radToDeg(2 * Math.atan(Math.tan(degToRad(horizontal / 2)) / this.camera.aspect));
    return clamp(v, 20, max);
  }

  menu(): Shot {
    return (t, p) => {
      const s = this.cinematicMotion ? 1 : 0;
      p.position.set(-0.35 + Math.sin(t * 0.13) * 0.28 * s, 1.42 + Math.sin(t * 0.21) * 0.05 * s, 5.7);
      p.target.set(-0.38, 1.27, 0);
      p.fov = 36;
      // Portrait screens put the hero behind the menu, so move back.
      if (this.camera.aspect < 1) p.position.z = 7;
    };
  }

  /** The hero stands right of the centre, clear of the panel with the options. */
  customize(focus: 'body' | 'head' | 'gun' = 'body'): Shot {
    const { from, to, fov } = {
      body: { from: [-0.1, 1.25, 5.3], to: [0.12, 0.98, 2], fov: 35 },
      head: { from: [0.3, 1.62, 4.3], to: [0.46, 1.62, 2], fov: 21 },
      gun: { from: [0.6, 1.42, 4.9], to: [0.72, 1.34, 2], fov: 27 },
    }[focus];
    // On upright screens the options take the lower part, so the hero is framed near the top.
    const upright = { body: [5.3, 0.95], head: [1.35, 1.68], gun: [3.9, 1.2] }[focus];
    return (t, p) => {
      const drift = this.cinematicMotion ? Math.sin(t * 0.4) * 0.05 : 0;
      if (this.camera.aspect < 1) {
        const [height, centre] = upright as [number, number];
        p.fov = 30;
        const x = focus === 'gun' ? 1.05 : 0.7;
        p.position.set(x + drift, centre + 0.1, 2 + height / 2 / Math.tan(Math.PI / 12));
        p.target.set(x, centre - height * 0.3, 2);
        return;
      }
      p.position.set(from[0]! + drift, from[1]!, from[2]!);
      p.target.set(to[0]!, to[1]!, to[2]!);
      p.fov = fov;
    };
  }

  lobby(): Shot {
    return (t, p) => {
      p.position.set(this.cinematicMotion ? Math.sin(t * 0.15) * 0.3 : 0, 1.3, 7.7);
      // Low enough to keep the boots above the choices.
      p.target.set(0, 0.6, 2);
      p.fov = this.#fit(52, 60);
    };
  }

  #faceClose(slot: Slot): Shot {
    return (t, p) => {
      const k = this.#move(t, 1.6);
      this.#at(p.position, slot, lerp(-0.62, -0.4, k), 1.6, lerp(1.5, 1.25, k));
      this.#at(p.target, slot, 0.02, 1.655, 0);
      p.fov = 21;
    };
  }

  #holster(slot: Slot, behind: boolean): Shot {
    return (t, p) => {
      const k = this.#move(t, 1.3);
      if (behind) {
        this.#at(p.position, slot, lerp(0.72, 0.62, k), 0.88, -0.95);
        this.#at(p.target, slot, 0.16, 0.94, 3);
        p.fov = 34;
      } else {
        this.#at(p.position, slot, 0.95, lerp(0.86, 0.96, k), 0.95);
        this.#at(p.target, slot, 0.2, 0.9, 0);
        p.fov = 30;
      }
    };
  }

  side(duration = 1.6): Shot {
    return (t, p) => {
      const k = this.#move(t, duration);
      p.position.set(lerp(9.6, 8.7, k), 1.25, lerp(-0.5, 0.3, k));
      p.target.set(0, 1.35, 0);
      p.fov = this.#fit(84, 72);
    };
  }

  intro(): Shot {
    const wide: Shot = (t, p) => {
      const k = this.#move(t, 2.8);
      p.position.set(lerp(3.6, 2.4, k), lerp(7.5, 3.1, k), lerp(23, 14.5, k));
      p.target.set(0, lerp(2.4, 1.6, k), -6);
      p.fov = 42;
    };
    const cuts: [number, Shot][] = [
      [0, wide],
      [2.7, this.#faceClose(0)],
      [4.2, this.#faceClose(1)],
      [5.7, this.#holster(0, false)],
      [6.8, this.#holster(1, true)],
      [7.9, this.side()],
    ];
    return (t, p) => {
      let i = cuts.length - 1;
      while (t < cuts[i]![0]) i--;
      cuts[i]![1](t - cuts[i]![0], p);
    };
  }

  /** Low, by the holster, creeping forward while the count goes down. */
  countdown(slot: Slot): Shot {
    return (t, p) => {
      const k = this.cinematicMotion ? clamp(t / 5, 0, 1) : 0.4;
      this.#at(p.position, slot, lerp(0.85, 0.66, k), lerp(1.2, 1.02, k), lerp(-1.9, -1.25, k));
      this.#at(p.target, slot, lerp(-0.1, -0.05, k), 1.12, 13);
      p.fov = lerp(42, 30, k);
    };
  }

  /** Placed exactly at the origin of the aiming ray, so the crosshair never lies. */
  combat(slot: Slot, aim: { yaw: number; pitch: number; fov: number }): Shot {
    const { right, up, back } = this.arena.aimOrigin;
    return (_, p) => {
      this.#at(p.position, slot, right, up, -back);
      const d = aimDirection(aim.yaw, aim.pitch);
      this.#at(p.target, slot, right + d.x * 10, up + d.y * 10, -back + d.z * 10);
      p.fov = aim.fov;
    };
  }

  /** Moves between two framings given in the space of a duelist: right, up, forward. */
  staged(
    slot: Slot,
    from: readonly [number, number, number],
    to: readonly [number, number, number],
    target: readonly [number, number, number],
    fov: number,
    seconds: number,
  ): Shot {
    return (t, p) => {
      const k = this.#move(t, seconds);
      this.#at(p.position, slot, lerp(from[0], to[0], k), lerp(from[1], to[1], k), lerp(from[2], to[2], k));
      this.#at(p.target, slot, ...target);
      p.fov = fov;
    };
  }

  /** Follows the fight from the stands. */
  spectate(): Shot {
    return (t, p) => {
      const drift = this.cinematicMotion ? Math.sin(t * 0.25) : 0;
      p.position.set(8.4, 1.9, drift * 1.4);
      p.target.set(0, 1.2, drift * 0.5);
      p.fov = this.#fit(82, 72);
    };
  }

  fall(slot: Slot): Shot {
    return (t, p) => {
      const k = this.#move(t, 2);
      this.#at(p.position, slot, lerp(2.5, 2.1, k), lerp(1.15, 0.8, k), lerp(2.6, 2.2, k));
      this.#at(p.target, slot, 0, lerp(1.05, 0.55, clamp(t / 0.9, 0, 1)), -0.25);
      p.fov = 40;
    };
  }

  hero(slot: Slot): Shot {
    return (t, p) => {
      const k = this.#move(t, 4);
      this.#at(p.position, slot, lerp(-1.25, -0.75, k), lerp(0.75, 0.95, k), lerp(2.7, 2.35, k));
      this.#at(p.target, slot, 0, 1.3, 0);
      p.fov = 36;
    };
  }

  /** Winner on one side of the frame, leaving room for the results. */
  results(slot: Slot): Shot {
    return (t, p) => {
      const a = this.cinematicMotion ? Math.sin(t * 0.12) * 0.25 : 0;
      this.#at(p.position, slot, -0.4 + a, 1.25, 4.1);
      this.#at(p.target, slot, this.camera.aspect > 1.1 ? 1.05 : 0, 1.05, 0);
      p.fov = 36;
    };
  }
}
