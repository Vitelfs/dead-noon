import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { type Client, CloseCode, matchMaker, Room, ServerError } from '@colyseus/core';
import { DEFAULT_RULES, MatchEngine, type Rules } from '@dead-noon/game-core';
import {
  CLOCK,
  clockRequestSchema,
  EVENT,
  INTENT_TYPES,
  type MatchReport,
  type MatchRewards,
  parseIntent,
  PROBE,
  probeReplySchema,
  RECONNECT_WINDOW_S,
  REWARD,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  roomOptionsSchema,
  WRONG_PASSWORD,
} from '@dead-noon/protocol';
import { DuelState, syncState } from '@dead-noon/protocol/state';
import {
  ARENA_IDS,
  type ArenaId,
  type GameMode,
  type MatchPhase,
  type MatchSnapshot,
  type RoundReason,
} from '@dead-noon/shared-types';
import { type Entrant, readEntrant, reportMatch } from './accounts.ts';
import type { RoomMetadata } from './listing.ts';
import { LatencyMeter } from './latency.ts';
import { RateLimiter } from './rateLimiter.ts';

const TICK_MS = 1000 / 60;
const MAX_INVALID_MESSAGES = 20;
/** Rooms are disposed when empty; this bounds the ones where players just sit idle. */
const MAX_IDLE_MS = 30 * 60_000;

interface Session {
  entrant: Entrant;
  dropped: boolean;
  latency: LatencyMeter;
  aim: RateLimiter;
  actions: RateLimiter;
  clock: RateLimiter;
  invalid: number;
}

const digest = (text: string) => createHash('sha256').update(text).digest();

export class DuelRoom extends Room<{ state: DuelState; metadata: RoomMetadata }> {
  override maxClients = 2;
  override patchRate = 33;
  // Hard limit that disconnects; the per-type limiters below drop messages well before it.
  override maxMessagesPerSecond = 200;
  override state = new DuelState();

  protected readonly mode: Exclude<GameMode, 'training'> = 'private';
  protected rules: Rules = DEFAULT_RULES;
  protected reconnectWindowS = RECONNECT_WINDOW_S;

  protected engine!: MatchEngine;
  protected sessions = new Map<string, Session>();
  /** Last state with both duelists, still available when one of them leaves. */
  #lastDuel: MatchSnapshot | null = null;
  #duelStartedAt = 0;
  #lastPhaseChange = 0;
  #seenPhase: MatchPhase = 'WAITING_FOR_PLAYERS';
  #password: Buffer | null = null;
  /** Shared by everyone who tries, so that a password cannot be guessed by insisting. */
  #guesses = new RateLimiter(0.5, 10);

  override async onCreate(options: unknown): Promise<void> {
    this.roomId = await uniqueRoomCode();
    // Entered only by code. The list of rooms is made apart.
    await this.setPrivate(true);
    if (this.mode !== 'ranked') {
      const { title, password } = roomOptionsSchema.catch({}).parse(options);
      if (password) this.#password = digest(password);
      await this.setMetadata({
        title: title || `Sala de ${readEntrant(options).name}`,
        locked: this.#password !== null,
      });
    }
    this.engine = new MatchEngine({
      seed: randomInt(2 ** 31),
      rules: this.rules,
      mode: this.mode,
      arena: this.mode === 'private' ? 'dustfall' : randomArena(),
    });

    for (const type of INTENT_TYPES) {
      this.onMessage(type, (client: Client, payload: unknown) => {
        const session = this.sessions.get(client.sessionId);
        if (!session) return;
        const now = performance.now();
        const limiter = type === 'AIM_UPDATE' ? session.aim : session.actions;
        if (!limiter.take(now)) return;
        const intent = parseIntent(type, payload);
        if (!intent) return this.#invalid(client, session);
        this.engine.handle(client.sessionId, intent, {
          now,
          oneWayMs: session.latency.rtt / 2,
          jitterMs: session.latency.jitter,
        });
        this.#publishEvents();
      });
    }

    this.onMessage(CLOCK, (client: Client, payload: unknown) => {
      const s = performance.now();
      const session = this.sessions.get(client.sessionId);
      const parsed = clockRequestSchema.safeParse(payload);
      if (!session?.clock.take(s)) return;
      if (!parsed.success) return this.#invalid(client, session);
      client.send(CLOCK, { c: parsed.data.c, s });
    });

    this.onMessage(PROBE, (client: Client, payload: unknown) => {
      const now = performance.now();
      const session = this.sessions.get(client.sessionId);
      if (!session) return;
      const parsed = probeReplySchema.safeParse(payload);
      if (!parsed.success) return this.#invalid(client, session);
      session.latency.answer(parsed.data.id, now);
      this.engine.setPing(client.sessionId, session.latency.rtt);
    });

    // Unknown message names are ignored but count as invalid.
    this.onMessage('*', (client: Client) => {
      const session = this.sessions.get(client.sessionId);
      if (session) this.#invalid(client, session);
    });

    this.setTimestep(() => this.step(performance.now()), TICK_MS);
    this.clock.setInterval(() => this.#probeClients(), 500);
    this.#lastPhaseChange = performance.now();
  }

  /** A lost connection comes back with its own token and does not go through here. */
  override onAuth(_client: Client, options: unknown): boolean {
    if (!this.#password) return true;
    const { password = '' } = roomOptionsSchema.catch({}).parse(options);
    if (this.#guesses.take(performance.now()) && timingSafeEqual(digest(password), this.#password))
      return true;
    throw new ServerError(WRONG_PASSWORD, 'Senha incorreta');
  }

  override onJoin(client: Client, options: unknown): void {
    const entrant = readEntrant(options);
    this.sessions.set(client.sessionId, {
      entrant,
      dropped: false,
      latency: new LatencyMeter(),
      aim: new RateLimiter(45, 20),
      actions: new RateLimiter(15, 20),
      clock: new RateLimiter(5, 15),
      invalid: 0,
    });
    this.enter(client.sessionId, entrant);
    this.sync();
  }

  /** Called when someone takes a seat. A duel room sends them straight to the street. */
  protected enter(id: string, entrant: Entrant): void {
    this.addDuelist(id, entrant);
  }

  protected addDuelist(id: string, { account, ...entrant }: Entrant): void {
    this.engine.addPlayer({ id, ...entrant, cosmetics: account?.cosmetics }, performance.now());
    // In a crowd room, a duelist's turn may come while their connection is down.
    if (this.sessions.get(id)?.dropped) this.engine.setConnected(id, false, performance.now());
  }

  override onDrop(client: Client): void {
    this.engine.setConnected(client.sessionId, false, performance.now());
    const session = this.sessions.get(client.sessionId);
    if (session) session.dropped = true;
    session?.latency.reset();
    this.allowReconnection(client, this.reconnectWindowS).catch(() => {
      // The seat expired: Colyseus calls onLeave next, which forfeits the match.
    });
  }

  override onReconnect(client: Client): void {
    this.engine.setConnected(client.sessionId, true, performance.now());
    const session = this.sessions.get(client.sessionId);
    if (session) session.dropped = false;
  }

  override onLeave(client: Client): void {
    this.engine.removePlayer(client.sessionId, performance.now());
    this.#publishEvents();
    this.sessions.delete(client.sessionId);
  }

  protected step(now: number): void {
    this.engine.tick(now);
    const { phase } = this.engine;
    // Compared with the previous step because messages also change the phase between steps.
    if (phase !== this.#seenPhase) {
      this.#lastPhaseChange = now;
      if (phase === 'INTRO') this.#duelStartedAt = now;
      this.#seenPhase = phase;
    }
    this.#publishEvents();
    this.sync();
    if (now - this.#lastPhaseChange > MAX_IDLE_MS) void this.disconnect();
  }

  protected sync(): void {
    const snapshot = this.engine.snapshot();
    if (snapshot.players.length === 2) this.#lastDuel = snapshot;
    syncState(this.state, snapshot);
  }

  /** Overridden by rooms where a result decides who fights next. */
  protected onMatchEnd?(winnerId: string): void;

  #publishEvents(): void {
    for (const event of this.engine.drainEvents()) {
      if (event.type === 'ACTION_REJECTED') {
        this.clients.getById(event.playerId)?.send(EVENT, event);
      } else {
        this.broadcast(EVENT, event);
      }
      if (event.type === 'MATCH_RESULT') {
        void this.#record(event.winnerId, event.reason);
        this.onMatchEnd?.(event.winnerId);
      }
    }
  }

  async #record(winnerId: string, reason: RoundReason): Promise<void> {
    const now = this.engine.snapshot();
    const final = now.players.length === 2 ? now : this.#lastDuel;
    // Nothing to record when nobody fought, e.g. a page that never finished loading.
    if (!final || !this.#duelStartedAt) return;
    const accounts = final.players.map((p) => this.sessions.get(p.id)?.entrant.account ?? null);
    const durationMs = Math.round(performance.now() - this.#duelStartedAt);
    this.#duelStartedAt = 0;
    if (!accounts.some(Boolean)) return;
    const report: MatchReport = {
      id: randomUUID(),
      mode: this.mode,
      arena: final.arena,
      reason,
      durationMs,
      players: final.players.map((p, i) => ({
        userId: accounts[i]?.userId ?? null,
        name: p.name,
        character: p.character,
        weapon: p.weapon,
        won: p.id === winnerId,
        roundsWon: p.roundsWon,
        shots: p.stats.shots,
        hits: p.stats.hits,
        headshots: p.stats.headshots,
        finishers: p.stats.finishers,
        bestReactionMs: p.stats.reactions ? p.stats.bestReaction : null,
      })),
    };
    const rewards: MatchRewards | null = await this.report(report);
    final.players.forEach((p, i) => {
      const reward = rewards?.[accounts[i]?.userId ?? ''];
      if (reward) this.clients.getById(p.id)?.send(REWARD, reward);
    });
  }

  protected report(report: MatchReport): Promise<MatchRewards | null> {
    return reportMatch(report);
  }

  #probeClients(): void {
    const now = performance.now();
    for (const client of this.clients) {
      const session = this.sessions.get(client.sessionId);
      if (session) client.send(PROBE, { id: session.latency.probe(now) });
    }
  }

  #invalid(client: Client, session: Session): void {
    session.invalid += 1;
    if (session.invalid > MAX_INVALID_MESSAGES) client.leave(CloseCode.WITH_ERROR);
  }
}

export const randomArena = (): ArenaId => ARENA_IDS[randomInt(ARENA_IDS.length)]!;

async function uniqueRoomCode(): Promise<string> {
  for (;;) {
    const code = Array.from(
      { length: ROOM_CODE_LENGTH },
      () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)],
    ).join('');
    if ((await matchMaker.query({ roomId: code })).length === 0) return code;
  }
}
