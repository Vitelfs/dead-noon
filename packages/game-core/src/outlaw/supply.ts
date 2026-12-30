import type { Point, Supply } from '@dead-noon/shared-types';
import { range, type Rng } from '../rng.ts';
import type { LootPoint } from './plan.ts';
import { OUTLAW_DT, type OutlawRules } from './rules.ts';
import type { Solid } from './world.ts';

/** What people run into where a crate stands. The page needs it too, to predict the same. */
export function supplySolid({ x, y, z }: Pick<Supply, 'x' | 'y' | 'z'>): Solid {
  return { min: [x - 0.48, y, z - 0.33], max: [x + 0.48, y + 0.62, z + 0.33], surface: 'wood', shots: false };
}

/**
 * One crate at a time that everybody knows about. It is announced before it can be opened, in a place
 * that is about as far from everyone, and opening it takes long enough to be interrupted.
 */
export class SupplySystem {
  current: Supply | null = null;
  #nextAt = Infinity;
  #touched = false;
  #nextId = 1;

  constructor(
    private readonly points: readonly LootPoint[],
    private readonly rules: OutlawRules,
    private readonly rng: Rng,
  ) {}

  clear(): void {
    this.current = null;
    this.#nextAt = Infinity;
  }

  /** From the start of a round. */
  start(now: number): void {
    this.current = null;
    this.#nextAt = now + this.rules.supply.firstMs;
  }

  /** Whether it can be opened by now. */
  open(now: number): Supply | null {
    return this.current && now >= this.current.landsAt ? this.current : null;
  }

  /** Tells whether a new one has just been announced. */
  update(now: number, positions: readonly Point[], items: readonly Point[] = []): boolean {
    const { staysMs, warnMs, openSeconds } = this.rules.supply;
    const s = this.current;
    if (s) {
      // Left alone, the lid slowly goes back to where it was.
      if (!this.#touched) {
        s.by = '';
        s.progress = Math.max(0, s.progress - (OUTLAW_DT / openSeconds) * 0.5);
      }
      this.#touched = false;
      if (now > s.landsAt + staysMs && !s.by) this.#wait(now);
      return false;
    }
    if (now < this.#nextAt) return false;
    const [x, y, z] = this.#place(positions, items);
    this.current = { id: this.#nextId++, x, y, z, landsAt: now + warnMs, progress: 0, by: '' };
    return true;
  }

  /** One tick of somebody's hands on it. Only the first of them counts. Tells whether it opened. */
  work(id: string, now: number): boolean {
    const s = this.open(now);
    if (!s || (this.#touched && s.by !== id)) return false;
    // Somebody else's work is not inherited.
    if (s.by && s.by !== id) s.progress = 0;
    s.by = id;
    this.#touched = true;
    s.progress += OUTLAW_DT / this.rules.supply.openSeconds;
    if (s.progress < 1) return false;
    this.#wait(now);
    return true;
  }

  #wait(now: number): void {
    this.current = null;
    const [min, max] = this.rules.supply.everyMs as [number, number];
    this.#nextAt = now + range(this.rng, min, max);
  }

  #place(positions: readonly Point[], items: readonly Point[]): Point {
    const scored = this.points
      .filter(({ at }) => at[1] < 0.3)
      .map(({ at }) => {
        const all = positions.map((p) => Math.hypot(p[0] - at[0], p[2] - at[2]));
        const unfair = all.length ? Math.max(...all) - Math.min(...all) : 0;
        const taken = items.some((i) => Math.hypot(i[0] - at[0], i[2] - at[2]) < 1.2);
        const near = all.filter((d) => d < 10).length * 25 + (taken ? 60 : 0);
        return { at, score: unfair + near + this.rng() * 14 };
      });
    return scored.reduce((a, b) => (b.score < a.score ? b : a)).at;
  }
}
