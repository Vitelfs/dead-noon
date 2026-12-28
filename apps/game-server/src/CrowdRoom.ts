import type { Client } from '@colyseus/core';
import {
  createRng,
  Crowd,
  CROWD_LIMIT,
  type CrowdFormat,
  DEFAULT_RULES,
  type Rules,
} from '@dead-noon/game-core';
import { START_CROWD } from '@dead-noon/protocol';
import { syncCrowd } from '@dead-noon/protocol/state';
import { randomInt } from 'node:crypto';
import type { Entrant } from './accounts.ts';
import { DuelRoom, randomArena } from './DuelRoom.ts';

/** Up to eight people, two on the street at a time and the others watching. */
abstract class CrowdRoom extends DuelRoom {
  override maxClients = CROWD_LIMIT;
  // Shorter duels, because six people are waiting for their turn.
  protected override rules: Rules = { ...DEFAULT_RULES, roundsToWin: 2, selectionLimitMs: 20_000 };
  protected resultsMs = 7_000;
  protected abstract readonly format: CrowdFormat;
  #crowd!: Crowd;
  #nextAt = 0;

  override async onCreate(options: unknown): Promise<void> {
    this.#crowd = new Crowd(this.format, createRng(randomInt(2 ** 31)));
    await super.onCreate(options);
    this.onMessage(START_CROWD, (client: Client) => {
      // The first in the room is the host.
      if (this.#crowd.members[0]?.id !== client.sessionId || !this.#crowd.start()) return;
      void this.lock();
    });
  }

  protected override enter(id: string, entrant: Entrant): void {
    this.#crowd.join(id, entrant.name);
  }

  override onLeave(client: Client): void {
    super.onLeave(client);
    this.#crowd.leave(client.sessionId);
  }

  protected override onMatchEnd(winnerId: string): void {
    this.#crowd.report(winnerId);
    this.#nextAt = performance.now() + this.resultsMs;
  }

  protected override step(now: number): void {
    super.step(now);
    const { engine } = this;
    // Someone left before the duel began: the one who stayed is through.
    if (engine.phase === 'WAITING_FOR_PLAYERS' && engine.players.length === 1) {
      this.#crowd.report(engine.players[0]!.id);
      engine.clear(now);
    }
    if (now < this.#nextAt || !['WAITING_FOR_PLAYERS', 'MATCH_END'].includes(engine.phase)) return;
    if (engine.phase === 'MATCH_END') engine.clear(now);
    const wasStarted = this.#crowd.started;
    const pair = this.#crowd.next();
    if (wasStarted && !this.#crowd.started) void this.unlock();
    if (!pair) return;
    engine.arenaId = randomArena();
    for (const id of pair) this.addDuelist(id, this.sessions.get(id)!.entrant);
  }

  protected override sync(): void {
    super.sync();
    syncCrowd(this.state, this.#crowd.members, this.#crowd.started);
  }
}

export class WantedRoom extends CrowdRoom {
  protected override readonly mode = 'wanted';
  protected override readonly format = 'wanted';
}

export class TournamentRoom extends CrowdRoom {
  protected override readonly mode = 'tournament';
  protected override readonly format = 'tournament';
}
