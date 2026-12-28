import { type Client, matchMaker, Room, ServerError } from '@colyseus/core';
import { MATCH_FOUND, ROOMS } from '@dead-noon/protocol';
import { type Entrant, readEntrant } from './accounts.ts';
import { DuelRoom } from './DuelRoom.ts';

const requireAccount = (options: unknown): Entrant & { account: object } => {
  const entrant = readEntrant(options);
  if (!entrant.account) throw new ServerError(4401, 'Entre na sua conta para jogar ranqueadas');
  return entrant as Entrant & { account: object };
};

const ALONE_MS = 12_000;

export class RankedRoom extends DuelRoom {
  protected override readonly mode = 'ranked';
  #aloneSince = performance.now();

  protected override enter(id: string, entrant: Entrant): void {
    super.enter(id, entrant);
    // Seats come only from the queue. Nobody can walk in with a code.
    void this.lock();
  }

  /** The opponent never arrived, or left before the duel. */
  protected override step(now: number): void {
    super.step(now);
    if (this.engine.phase !== 'WAITING_FOR_PLAYERS') this.#aloneSince = now;
    else if (now - this.#aloneSince > ALONE_MS) void this.disconnect();
  }

  override onJoin(client: Client, options: unknown): void {
    requireAccount(options);
    super.onJoin(client, options);
  }
}

export interface Waiting {
  id: string;
  userId: string;
  rating: number;
  since: number;
}

/** Closest ratings first. The accepted difference grows with the wait, so nobody waits forever. */
export function pairUp(waiting: readonly Waiting[], now: number): [Waiting, Waiting][] {
  const reach = (w: Waiting) => 100 + ((now - w.since) / 1000) * 25;
  const options: { a: Waiting; b: Waiting; gap: number }[] = [];
  waiting.forEach((a, i) => {
    for (const b of waiting.slice(i + 1)) {
      const gap = Math.abs(a.rating - b.rating);
      if (a.userId !== b.userId && gap <= Math.max(reach(a), reach(b))) options.push({ a, b, gap });
    }
  });
  const taken = new Set<string>();
  const pairs: [Waiting, Waiting][] = [];
  for (const { a, b } of options.sort((x, y) => x.gap - y.gap)) {
    if (taken.has(a.id) || taken.has(b.id)) continue;
    taken.add(a.id).add(b.id);
    pairs.push([a, b]);
  }
  return pairs;
}

export class QueueRoom extends Room {
  override maxClients = 200;
  override maxMessagesPerSecond = 10;
  #waiting = new Map<string, Waiting & { options: unknown }>();

  override onCreate(): void {
    this.clock.setInterval(() => void this.#match(), 1000);
  }

  override onJoin(client: Client, options: unknown): void {
    const { account } = requireAccount(options) as Entrant & { account: { userId: string; rating: number } };
    this.#waiting.set(client.sessionId, {
      id: client.sessionId,
      userId: account.userId,
      rating: account.rating,
      since: performance.now(),
      options,
    });
  }

  override onLeave(client: Client): void {
    this.#waiting.delete(client.sessionId);
  }

  async #match(): Promise<void> {
    for (const pair of pairUp([...this.#waiting.values()], performance.now())) {
      const entries = pair.map(({ id }) => this.#waiting.get(id)!);
      for (const { id } of entries) this.#waiting.delete(id);
      try {
        const room = await matchMaker.createRoom(ROOMS.ranked, {});
        for (const { id, options } of entries) {
          const seat = await matchMaker.reserveSeatFor(room, options as object);
          this.clients.getById(id)?.send(MATCH_FOUND, seat);
        }
      } catch (error) {
        console.error('Could not open a ranked room', error);
        for (const entry of entries) {
          if (this.clients.getById(entry.id)) this.#waiting.set(entry.id, entry);
        }
      }
    }
  }
}
