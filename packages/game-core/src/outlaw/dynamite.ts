import type { Dynamite, Point } from '@dead-noon/shared-types';
import { type Actor, eyePoint, lookDirection } from './actor.ts';
import { OUTLAW_DT, type OutlawRules } from './rules.ts';
import type { World } from './world.ts';

interface Stick extends Dynamite {
  owner: string;
  vx: number;
  vy: number;
  vz: number;
  fuse: number;
}

const SIZE = 0.06;

/** Lit sticks in the air and on the ground. They bounce off whatever stops a bullet. */
export class DynamiteSystem {
  readonly sticks: Stick[] = [];
  #nextId = 1;

  constructor(
    private readonly world: World,
    private readonly rules: OutlawRules,
  ) {}

  toss(owner: string, a: Actor): void {
    const { speed, lift, fuse } = this.rules.dynamite;
    const d = lookDirection(a.yaw, Math.min(1.5, a.pitch + lift));
    const eye = eyePoint(a);
    // From the hand, unless there is a wall between it and the eyes.
    const room = Math.min(0.45, this.world.raycast(eye, d, 0.6).distance - 0.15);
    const k = Math.max(0, room);
    this.sticks.push({
      id: this.#nextId++,
      owner,
      x: eye[0] + d[0] * k,
      y: eye[1] + d[1] * k,
      z: eye[2] + d[2] * k,
      // Thrown on the run it goes further.
      vx: d[0] * speed + a.vx * 0.6,
      vy: d[1] * speed,
      vz: d[2] * speed + a.vz * 0.6,
      fuse,
    });
  }

  clear(): void {
    this.sticks.length = 0;
  }

  /** Moves everything by one tick and returns what has just gone off. */
  tick(): { at: Point; owner: string }[] {
    const blasts: { at: Point; owner: string }[] = [];
    for (const s of [...this.sticks]) {
      s.fuse -= OUTLAW_DT;
      this.#move(s);
      if (s.fuse > 0) continue;
      this.sticks.splice(this.sticks.indexOf(s), 1);
      blasts.push({ at: [s.x, s.y, s.z], owner: s.owner });
    }
    return blasts;
  }

  #move(s: Stick): void {
    const { gravity, bounce } = this.rules.dynamite;
    s.vy -= gravity * OUTLAW_DT;
    let left = OUTLAW_DT;
    for (let i = 0; i < 3 && left > 1e-5; i++) {
      const speed = Math.hypot(s.vx, s.vy, s.vz);
      if (speed < 1e-4) return;
      const d: Point = [s.vx / speed, s.vy / speed, s.vz / speed];
      const hit = this.world.raycast([s.x, s.y, s.z], d, speed * left + SIZE);
      const free = Math.max(0, Math.min(speed * left, hit.distance - SIZE));
      s.x += d[0] * free;
      s.y += d[1] * free;
      s.z += d[2] * free;
      if (hit.surface === 'none') return;
      left -= Math.max(free / speed, 1e-3);
      const [nx, ny, nz] = hit.normal;
      const into = s.vx * nx + s.vy * ny + s.vz * nz;
      if (into >= 0) return;
      // What goes into the surface comes back weaker, and the rest rubs against it.
      const back = -into * bounce < 0.7 ? 0 : -into * bounce;
      const rub = ny > 0.5 && back === 0 ? 0.93 : 0.8;
      s.vx = (s.vx - into * nx) * rub + back * nx;
      s.vy = (s.vy - into * ny) * rub + back * ny;
      s.vz = (s.vz - into * nz) * rub + back * nz;
    }
  }
}
