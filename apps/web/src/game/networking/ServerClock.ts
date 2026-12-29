import type { ClockReply } from '@dead-noon/protocol';

/** Estimates the clock of the server from question-and-answer pairs. */
export class ServerClock {
  #samples: { rtt: number; offset: number }[] = [];
  #offset: number | null = null;
  #since = Infinity;

  constructor(private readonly ask: (now: number) => void) {}

  answer({ c, s }: ClockReply): void {
    const now = performance.now();
    const rtt = now - c;
    this.#samples.push({ rtt, offset: s + rtt / 2 - now });
    if (this.#samples.length > 12) this.#samples.shift();
    // The fastest exchange suffered the least queueing, so its midpoint is the most accurate.
    const best = this.#samples.reduce((a, b) => (b.rtt < a.rtt ? b : a));
    // Large corrections jump, small ones glide so that the countdown never stutters.
    this.#offset =
      this.#offset === null || Math.abs(best.offset - this.#offset) > 100
        ? best.offset
        : this.#offset + (best.offset - this.#offset) * 0.3;
  }

  /** Without an answer yet, nothing in the state can be placed in time. */
  get synced(): boolean {
    return this.#offset !== null;
  }

  now(): number {
    return performance.now() + (this.#offset ?? 0);
  }

  /** After a reconnection the route may be another one. */
  restart(): void {
    this.#samples = [];
    this.#since = Infinity;
  }

  update(dt: number): void {
    this.#since += dt;
    if (this.#since < (this.#samples.length < 6 ? 0.25 : 3)) return;
    this.#since = 0;
    this.ask(performance.now());
  }
}
