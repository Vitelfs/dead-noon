/** Round trip measured by the server for one connection. */
export class LatencyMeter {
  #sent = new Map<number, number>();
  #samples: number[] = [];
  #nextId = 1;

  probe(now: number): number {
    const id = this.#nextId++;
    this.#sent.set(id, now);
    // Unanswered probes must not accumulate on a stalled connection.
    if (this.#sent.size > 20) this.#sent.delete(this.#sent.keys().next().value!);
    return id;
  }

  answer(id: number, now: number): void {
    const at = this.#sent.get(id);
    if (at === undefined) return;
    this.#sent.delete(id);
    this.#samples.push(now - at);
    if (this.#samples.length > 9) this.#samples.shift();
  }

  reset(): void {
    this.#sent.clear();
    this.#samples = [];
  }

  /** Median, so that a client cannot inflate its credit by delaying the occasional answer. */
  get rtt(): number {
    if (!this.#samples.length) return 0;
    const sorted = this.#samples.toSorted((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)]!;
  }

  get jitter(): number {
    if (this.#samples.length < 2) return 0;
    const { rtt } = this;
    return this.#samples.reduce((sum, s) => sum + Math.abs(s - rtt), 0) / this.#samples.length;
  }
}
