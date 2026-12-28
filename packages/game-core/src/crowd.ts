import type { CrowdMember } from '@dead-noon/shared-types';
import type { Rng } from './rng.ts';

export type CrowdFormat = 'wanted' | 'tournament';
export const CROWD_LIMIT = 8;

/**
 * Decides who fights next in rooms with more than two people.
 * Wanted: the winner stays and faces the first in line. Tournament: single elimination.
 */
export class Crowd {
  readonly members: CrowdMember[] = [];
  started: boolean;
  #line: string[] = [];
  #nextRound: string[] = [];
  #fighting: string[] = [];

  constructor(
    readonly format: CrowdFormat,
    private readonly rng: Rng,
  ) {
    this.started = format === 'wanted';
  }

  get canJoin(): boolean {
    return this.members.length < CROWD_LIMIT && (this.format === 'wanted' || !this.started);
  }

  join(id: string, name: string): void {
    this.members.push({ id, name, wins: 0, streak: 0, status: 'waiting' });
    this.#line.push(id);
  }

  leave(id: string): void {
    const index = this.members.findIndex((m) => m.id === id);
    if (index >= 0) this.members.splice(index, 1);
    for (const list of [this.#line, this.#nextRound, this.#fighting]) {
      const i = list.indexOf(id);
      if (i >= 0) list.splice(i, 1);
    }
  }

  /** Locks a tournament and draws the bracket. */
  start(): boolean {
    if (this.started || this.members.length < 2) return false;
    this.started = true;
    for (const m of this.members) Object.assign(m, { status: 'waiting', wins: 0, streak: 0 });
    this.#line = this.members.map((m) => m.id);
    for (let i = this.#line.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [this.#line[i], this.#line[j]] = [this.#line[j]!, this.#line[i]!];
    }
    this.#nextRound = [];
    return true;
  }

  /** Takes the next pair, or null while there is nobody to fight. */
  next(): [string, string] | null {
    if (!this.started || this.#fighting.length) return null;
    if (this.format === 'tournament' && this.#line.length < 2) {
      // An odd player out goes straight to the next round.
      this.#line = [...this.#line, ...this.#nextRound];
      this.#nextRound = [];
      if (this.#line.length === 1) this.#crown(this.#line[0]!);
    }
    if (!this.started || this.#line.length < 2) return null;
    const pair = this.#line.splice(0, 2) as [string, string];
    this.#fighting = [...pair];
    for (const id of pair) this.#member(id)!.status = 'fighting';
    return pair;
  }

  report(winnerId: string): void {
    const pair = this.#fighting;
    this.#fighting = [];
    // Without a winner, chance decides, so a passive pair cannot hold the line.
    const winner = pair.includes(winnerId) ? winnerId : pair[Math.floor(this.rng() * pair.length)];
    for (const id of pair) {
      const m = this.#member(id);
      if (!m) continue;
      m.status = 'waiting';
      if (id === winner) {
        m.wins += 1;
        m.streak += 1;
        if (this.format === 'wanted') this.#line.unshift(id);
        else this.#nextRound.push(id);
      } else {
        m.streak = 0;
        if (this.format === 'wanted') this.#line.push(id);
        else m.status = 'eliminated';
      }
    }
  }

  /** Ends the tournament. The room can start another with everyone still in it. */
  #crown(id: string): void {
    this.#member(id)!.status = 'champion';
    this.started = false;
    this.#line = [];
  }

  #member(id: string) {
    return this.members.find((m) => m.id === id);
  }
}
