import { randomInt } from 'node:crypto';
import { type Client, CloseCode, Room, ServerError } from '@colyseus/core';
import { OUTLAW_TICK_RATE, OutlawEngine, type OutlawEngineOptions, packActor } from '@dead-noon/game-core';
import {
  CLOCK,
  clockRequestSchema,
  EVENT,
  KICKED,
  OUTLAW_BOT,
  OUTLAW_CHARACTER,
  OUTLAW_GUN,
  OUTLAW_INPUT,
  OUTLAW_KICK,
  OUTLAW_READY,
  OUTLAW_SELF,
  OUTLAW_SETTINGS,
  OUTLAW_TEAM,
  outlawBotSchema,
  outlawCharacterSchema,
  outlawGunSchema,
  outlawInputSchema,
  outlawKickSchema,
  outlawReadySchema,
  outlawSettingsSchema,
  outlawTeamSchema,
  PROBE,
  probeReplySchema,
  RECONNECT_WINDOW_S,
  roomOptionsSchema,
} from '@dead-noon/protocol';
import { OutlawState, syncOutlaw } from '@dead-noon/protocol/outlaw-state';
import type { OutlawEvent, OutlawPhase } from '@dead-noon/shared-types';
import type { z } from 'zod';
import { RoomLock, uniqueRoomCode } from './access.ts';
import { readEntrant } from './accounts.ts';
import { LatencyMeter } from './latency.ts';
import type { RoomMetadata } from './listing.ts';
import { RateLimiter } from './rateLimiter.ts';

const TICK_MS = 1000 / OUTLAW_TICK_RATE;
const MAX_INVALID_MESSAGES = 20;
const MAX_IDLE_MS = 30 * 60_000;
/** A stalled process catches up at most this much; the rest of the time is lost for everyone. */
const MAX_CATCH_UP_TICKS = 6;

interface Session {
  latency: LatencyMeter;
  input: RateLimiter;
  actions: RateLimiter;
  invalid: number;
  account: string | null;
  /** Gives up the seat that is kept for a lost connection. */
  release: (() => void) | null;
}

/** A town with as many outlaws as its host decides. It shares nothing with the duel rooms but the plumbing. */
export class OutlawRoom extends Room<{ state: OutlawState; metadata: RoomMetadata }> {
  override patchRate = 33;
  override maxMessagesPerSecond = 200;
  override state = new OutlawState();
  protected reconnectWindowS = RECONNECT_WINDOW_S;
  protected limits: NonNullable<OutlawEngineOptions['limits']> = {};

  protected engine!: OutlawEngine;
  #sessions = new Map<string, Session>();
  #lock = new RoomLock();
  /** Accounts that the host sent away. They do not come back to this room. */
  #banned = new Set<string>();
  #simulated = 0;
  #seenPhase: OutlawPhase = 'LOBBY';
  #lastPhaseChange = 0;

  override async onCreate(options: unknown): Promise<void> {
    this.roomId = await uniqueRoomCode();
    await this.setPrivate(true);
    const { title, password, outlaw } = roomOptionsSchema.catch({}).parse(options);
    this.#lock.set(password);
    this.engine = new OutlawEngine({
      seed: randomInt(2 ** 31),
      limits: this.limits,
      ...(outlaw && { settings: outlaw }),
    });
    const announce = () =>
      this.setMatchmaking({
        maxClients: this.engine.settings.players,
        metadata: {
          title: title || `Cidade de ${readEntrant(options).name}`,
          locked: this.#lock.locked,
          outlaw: this.engine.settings,
        },
      });
    await announce();

    this.#on(OUTLAW_INPUT, 'input', outlawInputSchema, (client, { t, c }) => {
      const commands = c.map(([seq, buttons, yaw, pitch]) => ({ seq, buttons, yaw, pitch }));
      this.engine.enqueue(client.sessionId, commands, t);
    });
    this.#on(OUTLAW_READY, 'actions', outlawReadySchema, (client, { ready }) =>
      this.engine.setReady(client.sessionId, ready),
    );
    this.#on(OUTLAW_CHARACTER, 'actions', outlawCharacterSchema, (client, { character }) =>
      this.engine.selectCharacter(client.sessionId, character),
    );
    this.#on(OUTLAW_SETTINGS, 'actions', outlawSettingsSchema, (client, settings) => {
      this.engine.changeSettings(client.sessionId, settings);
      void announce();
    });
    this.#on(OUTLAW_TEAM, 'actions', outlawTeamSchema, (client, { team }) =>
      this.engine.chooseTeam(client.sessionId, team),
    );
    this.#on(OUTLAW_GUN, 'actions', outlawGunSchema, (client, { gun }) =>
      this.engine.chooseGun(client.sessionId, gun),
    );
    this.#on(OUTLAW_BOT, 'actions', outlawBotSchema, (client, { level }) =>
      this.engine.addBot(client.sessionId, level, performance.now()),
    );
    this.#on(OUTLAW_KICK, 'actions', outlawKickSchema, (client, { id }) => {
      if (this.engine.kick(client.sessionId, id, performance.now())) this.#sendAway(id);
    });
    this.#on(CLOCK, 'actions', clockRequestSchema, (client, { c }) =>
      client.send(CLOCK, { c, s: performance.now() }),
    );
    this.#on(PROBE, 'actions', probeReplySchema, (client, { id }, session) => {
      session.latency.answer(id, performance.now());
      this.engine.setPing(client.sessionId, session.latency.rtt);
    });
    this.onMessage('*', (client: Client) => this.#invalid(client));

    this.#simulated = this.#lastPhaseChange = performance.now();
    this.setTimestep(() => this.#step(performance.now()), TICK_MS);
    this.clock.setInterval(() => {
      const now = performance.now();
      for (const client of this.clients) {
        const session = this.#sessions.get(client.sessionId);
        if (session) client.send(PROBE, { id: session.latency.probe(now) });
      }
    }, 500);
  }

  /** Registers a message with its limit of frequency and its validation. */
  #on<S extends z.ZodType>(
    type: string,
    limiter: 'input' | 'actions',
    schema: S,
    handle: (client: Client, message: z.infer<S>, session: Session) => void,
  ): void {
    this.onMessage(type, (client: Client, payload: unknown) => {
      const session = this.#sessions.get(client.sessionId);
      if (!session?.[limiter].take(performance.now())) return;
      const parsed = schema.safeParse(payload);
      if (parsed.success) handle(client, parsed.data, session);
      else this.#invalid(client);
    });
  }

  override onAuth(_client: Client, options: unknown): boolean {
    return this.#lock.open(options);
  }

  override onJoin(client: Client, options: unknown): void {
    const { name, character, account } = readEntrant(options);
    if (account && this.#banned.has(account.userId)) throw new ServerError(KICKED, 'Expulso desta sala');
    this.#sessions.set(client.sessionId, {
      latency: new LatencyMeter(),
      input: new RateLimiter(70, 30),
      actions: new RateLimiter(15, 25),
      invalid: 0,
      account: account?.userId ?? null,
      release: null,
    });
    this.engine.addPlayer(
      { id: client.sessionId, name, character, cosmetics: account?.cosmetics },
      performance.now(),
    );
    syncOutlaw(this.state, this.engine.snapshot());
  }

  override onDrop(client: Client): void {
    const session = this.#sessions.get(client.sessionId);
    // Whoever was sent away has no seat to come back to.
    if (!session) return;
    this.engine.setConnected(client.sessionId, false);
    session.latency.reset();
    // The body stays in the street meanwhile: pulling the plug saves nobody.
    const seat = this.allowReconnection(client, this.reconnectWindowS);
    session.release = () => seat.reject(new ServerError(KICKED, 'Expulso desta sala'));
    seat.catch(() => {});
  }

  override onReconnect(client: Client): void {
    this.engine.setConnected(client.sessionId, true);
    const session = this.#sessions.get(client.sessionId);
    if (session) session.release = null;
  }

  override onLeave(client: Client): void {
    this.engine.removePlayer(client.sessionId, performance.now());
    this.#sessions.delete(client.sessionId);
  }

  #sendAway(id: string): void {
    const session = this.#sessions.get(id);
    // Bots have no session.
    if (!session) return;
    this.#sessions.delete(id);
    if (session.account) this.#banned.add(session.account);
    session.release?.();
    this.clients.getById(id)?.leave(KICKED);
  }

  /** Fixed steps, however irregular the timer of the process is. */
  #step(now: number): void {
    this.#simulated = Math.max(this.#simulated, now - MAX_CATCH_UP_TICKS * TICK_MS);
    while (this.#simulated + TICK_MS <= now) {
      this.#simulated += TICK_MS;
      this.engine.tick(this.#simulated);
    }
    for (const event of this.engine.drainEvents()) this.#publish(event);
    syncOutlaw(this.state, this.engine.snapshot());
    if (this.engine.phase !== this.#seenPhase) {
      this.#seenPhase = this.engine.phase;
      this.#lastPhaseChange = now;
    }
    if (now - this.#lastPhaseChange > MAX_IDLE_MS) void this.disconnect();
  }

  /** Goes out together with each patch, and only to the player it is about. */
  override onBeforePatch(): void {
    for (const client of this.clients) {
      const self = this.engine.self(client.sessionId);
      if (self) client.send(OUTLAW_SELF, [self.lastSeq, self.respawnAt, ...packActor(self.actor)]);
    }
  }

  #publish(event: OutlawEvent): void {
    if ('to' in event) {
      this.clients.getById(event.to)?.send(EVENT, event);
    } else if (event.type === 'NOISE') {
      // Nobody is told about a sound they could not hear.
      for (const client of this.clients) {
        const a = this.engine.self(client.sessionId)?.actor;
        if (a && Math.hypot(a.x - event.at[0], a.z - event.at[2]) < event.radius) client.send(EVENT, event);
      }
    } else this.broadcast(EVENT, event);
  }

  #invalid(client: Client): void {
    const session = this.#sessions.get(client.sessionId);
    if (session && ++session.invalid > MAX_INVALID_MESSAGES) client.leave(CloseCode.WITH_ERROR);
  }
}
