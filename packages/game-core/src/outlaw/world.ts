import type { Point, Surface } from '@dead-noon/shared-types';

/** Solid volume, always square to the axes. The look of the town has far more detail than this. */
export interface Solid {
  min: Point;
  max: Point;
  surface: Surface;
  /** Bars and railings stop people but not bullets. */
  shots: boolean;
  /** Index of the door it belongs to: it is only there while the door is closed. */
  door?: number;
}

export interface Ladder {
  min: Point;
  max: Point;
  /** Horizontal direction that climbs. */
  toward: readonly [x: number, z: number];
}

export interface RayHit {
  distance: number;
  surface: Surface | 'none';
  normal: Point;
}

const CELL = 3;
const cellKey = (x: number, z: number) => (x + 512) * 1024 + z + 512;
const UP: Point = [0, 1, 0];

/** Collision of a map. The ground is the plane y = 0; everything else is a list of solids. */
export class World {
  /** One bit per door, set while it is open. */
  doors = 0;
  #cells = new Map<number, Solid[]>();

  constructor(
    readonly solids: readonly Solid[],
    readonly ladders: readonly Ladder[],
  ) {
    for (const s of solids) {
      for (let x = Math.floor((s.min[0] - 1) / CELL); x <= Math.floor((s.max[0] + 1) / CELL); x++) {
        for (let z = Math.floor((s.min[2] - 1) / CELL); z <= Math.floor((s.max[2] + 1) / CELL); z++) {
          const key = cellKey(x, z);
          const cell = this.#cells.get(key);
          if (cell) cell.push(s);
          else this.#cells.set(key, [s]);
        }
      }
    }
  }

  isOpen(door: number): boolean {
    return (this.doors & (1 << door)) !== 0;
  }

  #present(s: Solid): boolean {
    return s.door === undefined || !this.isOpen(s.door);
  }

  /** Solids that may touch a body standing there. Valid for a radius under one metre. */
  #near(x: number, z: number): readonly Solid[] {
    return this.#cells.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL))) ?? [];
  }

  /** Highest floor under a disc, not above `limit`. */
  floor(x: number, z: number, radius: number, limit: number): number {
    let top = 0;
    for (const s of this.#near(x, z)) {
      if (s.max[1] <= top || s.max[1] > limit || !this.#present(s)) continue;
      if (touches(s, x, z, radius)) top = s.max[1];
    }
    return top;
  }

  /** Lowest ceiling over a disc whose head is at `from` or higher. */
  ceiling(x: number, z: number, radius: number, from: number): number {
    let low = Infinity;
    for (const s of this.#near(x, z)) {
      if (s.min[1] >= low || s.min[1] < from || !this.#present(s)) continue;
      if (touches(s, x, z, radius)) low = s.min[1];
    }
    return low;
  }

  /** Whether an upright cylinder fits there without touching anything. */
  isFree(x: number, y: number, z: number, radius: number, height: number): boolean {
    for (const s of this.#near(x, z)) {
      if (s.max[1] <= y + 0.001 || s.min[1] >= y + height - 0.001 || !this.#present(s)) continue;
      if (touches(s, x, z, radius)) return false;
    }
    return true;
  }

  /**
   * Pushes an upright cylinder out of whatever it overlaps sideways, ignoring what is low enough
   * to step on. Velocity into the surfaces is removed, so bodies slide along walls.
   */
  pushOut(
    b: { x: number; y: number; z: number; vx: number; vz: number },
    radius: number,
    height: number,
    step: number,
  ): boolean {
    let touched = false;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const s of this.#near(b.x, b.z)) {
        if (s.max[1] <= b.y + step || s.min[1] >= b.y + height - 0.001 || !this.#present(s)) continue;
        const px = Math.min(s.max[0], Math.max(s.min[0], b.x));
        const pz = Math.min(s.max[2], Math.max(s.min[2], b.z));
        let nx = b.x - px;
        let nz = b.z - pz;
        const d2 = nx * nx + nz * nz;
        if (d2 >= radius * radius - 1e-9) continue;
        let depth: number;
        if (d2 > 1e-12) {
          const d = Math.sqrt(d2);
          nx /= d;
          nz /= d;
          depth = radius - d;
        } else {
          // The centre is inside: leave by the closest side.
          const sides = [b.x - s.min[0], s.max[0] - b.x, b.z - s.min[2], s.max[2] - b.z];
          const best = sides.indexOf(Math.min(...sides));
          nx = best === 0 ? -1 : best === 1 ? 1 : 0;
          nz = best === 2 ? -1 : best === 3 ? 1 : 0;
          depth = sides[best]! + radius;
        }
        b.x += nx * depth;
        b.z += nz * depth;
        const into = b.vx * nx + b.vz * nz;
        if (into < 0) {
          b.vx -= into * nx;
          b.vz -= into * nz;
        }
        moved = touched = true;
      }
      if (!moved) break;
    }
    return touched;
  }

  ladderAt(x: number, y: number, z: number, radius: number): Ladder | null {
    for (const l of this.ladders) {
      if (y < l.min[1] - 0.05 || y > l.max[1]) continue;
      if (x + radius < l.min[0] || x - radius > l.max[0]) continue;
      if (z + radius < l.min[2] || z - radius > l.max[2]) continue;
      return l;
    }
    return null;
  }

  /** First thing that a bullet meets. `d` must have length one. */
  raycast(o: Point, d: Point, limit: number): RayHit {
    let distance = limit;
    let surface: Surface | 'none' = 'none';
    let normal: Point = UP;
    if (d[1] < 0 && -o[1] / d[1] < distance) {
      distance = Math.max(0, -o[1] / d[1]);
      surface = 'dirt';
    }
    for (const s of this.solids) {
      if (!s.shots || !this.#present(s)) continue;
      let enter = 0;
      let leave = distance;
      let axis = -1;
      for (let k = 0; k < 3; k++) {
        const speed = d[k]!;
        if (Math.abs(speed) < 1e-9) {
          if (o[k]! < s.min[k]! || o[k]! > s.max[k]!) {
            leave = -1;
            break;
          }
          continue;
        }
        const a = (s.min[k]! - o[k]!) / speed;
        const b = (s.max[k]! - o[k]!) / speed;
        const first = Math.min(a, b);
        if (first > enter) {
          enter = first;
          axis = k;
        }
        leave = Math.min(leave, Math.max(a, b));
        if (enter > leave) break;
      }
      // Without an entry face the ray starts inside, which only happens to a clipped eye.
      if (enter > leave || leave < 0 || axis < 0) continue;
      distance = enter;
      surface = s.surface;
      const n: [number, number, number] = [0, 0, 0];
      n[axis] = -Math.sign(d[axis]!);
      normal = n;
    }
    return { distance, surface, normal };
  }

  /** Whether nothing solid stands between two points. */
  sees(a: Point, b: Point): boolean {
    const d: Point = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const length = Math.hypot(...d);
    if (length < 1e-6) return true;
    return this.raycast(a, [d[0] / length, d[1] / length, d[2] / length], length).distance >= length - 0.02;
  }

  /** Material under the feet, for the sound of steps. */
  surfaceUnder(x: number, y: number, z: number): Surface {
    let top = 0;
    let surface: Surface = 'dirt';
    for (const s of this.#near(x, z)) {
      if (s.max[1] > y + 0.12 || s.max[1] < top || !touches(s, x, z, 0.2)) continue;
      top = s.max[1];
      surface = s.surface;
    }
    return y - top > 0.3 ? 'dirt' : surface;
  }
}

function touches(s: Solid, x: number, z: number, radius: number): boolean {
  const dx = x - Math.min(s.max[0], Math.max(s.min[0], x));
  const dz = z - Math.min(s.max[2], Math.max(s.min[2], z));
  return dx * dx + dz * dz < radius * radius;
}
