import type { Point } from '@dead-noon/shared-types';
import { OUTLAW_RULES } from '../src/outlaw/rules.ts';
import type { World } from '../src/outlaw/world.ts';

const CELL = 0.4;
const { move } = OUTLAW_RULES;

export interface NavNode {
  at: Point;
  next: number[];
}

/**
 * Every place that can be walked to from a point, with doors open. Used to check the map and to
 * move the bots of the balance simulation; the game itself does not need it.
 */
export class Nav {
  readonly nodes: NavNode[] = [];
  #index = new Map<string, number>();

  constructor(
    private readonly world: World,
    from: Point,
  ) {
    const doors = world.doors;
    world.doors = 0x7fffffff;
    this.#visit(Math.round(from[0] / CELL), Math.round(from[2] / CELL), from[1]);
    for (let i = 0; i < this.nodes.length; i++) this.#expand(i);
    world.doors = doors;
  }

  #visit(ix: number, iz: number, y: number): number {
    const key = `${ix},${iz},${Math.round(y * 5)}`;
    let i = this.#index.get(key);
    if (i === undefined) {
      i = this.nodes.push({ at: [ix * CELL, y, iz * CELL], next: [] }) - 1;
      this.#index.set(key, i);
    }
    return i;
  }

  #expand(i: number): void {
    const { at, next } = this.nodes[i]!;
    const [ix, iz] = [Math.round(at[0] / CELL), Math.round(at[2] / CELL)];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dz) continue;
        // In short strides, like the feet, so that stairs count as a way up.
        let y = at[1];
        let clear = true;
        for (let k = 1; k <= 4 && clear; k++) {
          const [x, z] = [at[0] + (dx * CELL * k) / 4, at[2] + (dz * CELL * k) / 4];
          y = this.world.floor(x, z, move.radius * 0.9, y + move.step);
          clear = this.world.isFree(x, y + move.step, z, move.radius * 0.97, move.height - move.step);
        }
        if (!clear) continue;
        next.push(this.#visit(ix + dx, iz + dz, y));
      }
    }
    for (const l of this.world.ladders) {
      const [lx, lz] = [(l.min[0] + l.max[0]) / 2, (l.min[2] + l.max[2]) / 2];
      if (at[1] > 0.1 || Math.hypot(at[0] - lx, at[2] - lz) > 0.6) continue;
      const top: Point = [lx + l.toward[0] * 1.1, l.max[1] + 0.05, lz + l.toward[1] * 1.1];
      next.push(this.#visit(Math.round(top[0] / CELL), Math.round(top[2] / CELL), top[1]));
    }
  }

  /** Closest walkable place, or -1 when there is none within `reach`. */
  nearest(p: Point, reach = 1.2): number {
    let best = -1;
    let distance = reach;
    this.nodes.forEach(({ at }, i) => {
      const d = Math.hypot(at[0] - p[0], (at[1] - p[1]) * 1.5, at[2] - p[2]);
      if (d < distance) [best, distance] = [i, d];
    });
    return best;
  }

  /** Shortest way in steps, without the starting place. */
  path(from: number, to: number): Point[] {
    const before = new Int32Array(this.nodes.length).fill(-1);
    before[from] = from;
    const queue = [from];
    for (let q = 0; q < queue.length && before[to] === -1; q++) {
      for (const n of this.nodes[queue[q]!]!.next) {
        if (before[n] !== -1) continue;
        before[n] = queue[q]!;
        queue.push(n);
      }
    }
    if (before[to] === -1) return [];
    const way: Point[] = [];
    for (let i = to; i !== from; i = before[i]!) way.push(this.nodes[i]!.at);
    return way.reverse();
  }
}
