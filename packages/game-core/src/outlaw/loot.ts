import {
  AMMO_TYPES,
  type AmmoType,
  GUN_IDS,
  type GunId,
  type LootKind,
  type LootItem,
  type Point,
} from '@dead-noon/shared-types';
import { range, type Rng } from '../rng.ts';
import { GUNS } from './guns.ts';
import type { LootPoint } from './plan.ts';
import type { OutlawRules } from './rules.ts';

const KINDS = ['weapon', 'ammo', 'bandage', 'dynamite'] as const satisfies readonly LootKind[];

interface Item extends LootItem {
  /** Point where it was generated, or -1 when a player dropped it. */
  point: number;
  expiresAt: number;
}

export interface LootDemand {
  players: number;
  /** Where the living are, so that nothing appears beside them. */
  positions: readonly Point[];
  /** Guns in the hands of players. */
  held: readonly GunId[];
}

/**
 * Decides what lies in the town. Each kind of item has a budget; a collected item frees one place
 * in it, and that place is refilled only after its interval. Nothing else ever creates items.
 */
export class LootSystem {
  readonly items: Item[] = [];
  #pending: { kind: LootKind; at: number }[] = [];
  #lastPoint: Record<LootKind, number> = { weapon: -1, ammo: -1, bandage: -1, dynamite: -1 };
  #nextId = 1;

  constructor(
    private readonly points: readonly LootPoint[],
    private readonly rules: OutlawRules,
    private readonly rng: Rng,
  ) {}

  /** How many items of a kind may lie on the ground with that many players. */
  limit(kind: LootKind, players: number): number {
    const { [kind]: budget, reference, most } = this.rules.loot;
    if (isSteady(this.rules, kind)) return budget.max;
    return Math.max(budget.min, Math.round((budget.max * Math.min(players, most)) / reference));
  }

  count(kind: LootKind): number {
    // What players leave behind is on top of it.
    return this.items.filter((i) => i.kind === kind && !i.dropped).length;
  }

  /** Empties the town and fills it for a new match. */
  reset(demand: LootDemand): void {
    this.items.length = 0;
    this.#pending = [];
    for (const kind of KINDS) {
      if (isSteady(this.rules, kind)) continue;
      for (let n = this.limit(kind, demand.players); n > 0; n--) this.#generate(kind, demand);
    }
  }

  clear(): void {
    this.items.length = 0;
    this.#pending = [];
  }

  update(now: number, demand: LootDemand): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      if (this.items[i]!.expiresAt <= now) this.items.splice(i, 1);
    }
    for (const kind of KINDS) {
      const limit = this.limit(kind, demand.players);
      const waiting = this.#pending.filter((p) => p.kind === kind);
      let missing = limit - this.count(kind) - waiting.length;
      if (isSteady(this.rules, kind)) missing = Math.min(missing, 1 - waiting.length);
      for (; missing > 0; missing--) this.#schedule(kind, now);
      // Dropped guns and players who left also count, so the queue may have to shrink.
      for (; missing < 0 && waiting.length; missing++) {
        this.#pending.splice(this.#pending.indexOf(waiting.pop()!), 1);
      }
    }
    for (const p of [...this.#pending]) {
      if (p.at > now) continue;
      if (this.#generate(p.kind, demand)) this.#pending.splice(this.#pending.indexOf(p), 1);
      else p.at = now + this.rules.loot.retryMs;
    }
  }

  #schedule(kind: LootKind, now: number): void {
    const [min, max] = this.rules.loot[kind].everyMs as [number, number];
    this.#pending.push({ kind, at: now + range(this.rng, min, max) });
  }

  #generate(kind: LootKind, demand: LootDemand): boolean {
    if (this.count(kind) >= this.limit(kind, demand.players)) return false;
    const type = this.#pickType(kind, demand);
    if (type === null) return false;
    const point = this.#pickPoint(kind, demand);
    if (point < 0) return false;
    this.#lastPoint[kind] = point;
    const [x, y, z] = this.points[point]!.at;
    const amount =
      kind === 'weapon'
        ? GUNS[type as GunId].capacity
        : kind === 'ammo'
          ? this.rules.boxes[type as AmmoType]
          : 1;
    this.#add({ kind, type, x, y, z, amount, dropped: false, point, expiresAt: Infinity });
    return true;
  }

  #add(item: Omit<Item, 'id'>): void {
    this.items.push({ ...item, id: this.#nextId++ });
  }

  #pickType(kind: LootKind, { held, players }: LootDemand): string | null {
    if (kind === 'bandage' || kind === 'dynamite') return '';
    if (kind === 'ammo') {
      // Boxes follow the guns in play: nobody needs shells when there is no shotgun around.
      return this.#weighted(AMMO_TYPES, (type) =>
        type === 'revolver'
          ? 2 + players * 0.4
          : 0.6 + held.filter((g) => GUNS[g].ammo === type).length * 2.2,
      );
    }
    // What is missing comes first, so every gun can be found somewhere.
    return this.#weighted(GUN_IDS, (id) => {
      const there = this.items.filter((i) => i.kind === 'weapon' && i.type === id).length;
      return there < GUNS[id].limit ? GUNS[id].rarity / (1 + there * 4) : 0;
    });
  }

  #weighted<T>(options: readonly T[], weight: (option: T) => number): T | null {
    const weights = options.map(weight);
    let k = this.rng() * weights.reduce((a, b) => a + b, 0);
    for (const [i, w] of weights.entries()) if (w > 0 && (k -= w) <= 0) return options[i]!;
    return null;
  }

  #pickPoint(kind: LootKind, { positions }: LootDemand): number {
    const { playerDistance, itemDistance, perRegion } = this.rules.loot;
    const near = (p: Point, q: Point, d: number) =>
      Math.hypot(p[0] - q[0], (p[1] - q[1]) * 2, p[2] - q[2]) < d;
    const free = this.points.flatMap(({ at, region, kinds }, i) => {
      // Dynamite turns up wherever there may be ammunition.
      if (!kinds.includes(kind === 'dynamite' ? 'ammo' : kind) || i === this.#lastPoint[kind]) return [];
      if (this.items.some((x) => x.point === i || near([x.x, x.y, x.z], at, itemDistance))) return [];
      const inRegion = this.items.filter((x) => x.point >= 0 && this.points[x.point]!.region === region);
      if (inRegion.length >= perRegion || inRegion.some((x) => x.kind === kind)) return [];
      return positions.some((p) => near(p, at, playerDistance)) ? [] : [i];
    });
    return free.length ? free[Math.floor(this.rng() * free.length)]! : -1;
  }

  /** A gun changes from a player to the ground. The oldest abandoned one goes when there are too many. */
  drop(gun: GunId, rounds: number, at: Point, now: number): void {
    const dropped = this.items.filter((i) => i.dropped && i.kind === 'weapon');
    if (dropped.length >= this.rules.loot.maxDropped) {
      this.items.splice(this.items.indexOf(dropped[0]!), 1);
    }
    this.#add({
      kind: 'weapon',
      type: gun,
      x: at[0],
      y: at[1],
      z: at[2],
      amount: rounds,
      dropped: true,
      point: -1,
      expiresAt: now + this.rules.loot.droppedMs,
    });
  }

  /** What comes out of a supply crate. It stays for as long as an abandoned gun. */
  leave(kind: LootKind, type: string, amount: number, at: Point, now: number): void {
    const [x, y, z] = at;
    const expiresAt = now + this.rules.loot.droppedMs;
    this.#add({ kind, type, x, y, z, amount, dropped: true, point: -1, expiresAt });
  }

  /** What lay on something that is gone falls to the floor. Items never move, so it becomes a new one. */
  fall(resting: (i: LootItem) => boolean, floor: (i: LootItem) => number): void {
    for (const item of this.items.filter(resting)) {
      this.remove(item.id);
      this.#add({ ...item, y: floor(item) });
    }
  }

  remove(id: number): void {
    const i = this.items.findIndex((x) => x.id === id);
    if (i >= 0) this.items.splice(i, 1);
  }
}

/** Comes one at a time instead of filling the town. */
const isSteady = (rules: OutlawRules, kind: LootKind) => 'steady' in rules.loot[kind];
