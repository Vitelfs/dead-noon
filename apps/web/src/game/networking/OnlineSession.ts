import { Client, type Room } from '@colyseus/sdk';
import {
  CLOCK,
  type ClockReply,
  EVENT,
  type JoinOptions,
  MATCH_FOUND,
  type MatchReward,
  type RoomKind,
  type RoomListing,
  type RoomOptions,
  PROBE,
  REWARD,
  ROOMS,
  ROOMS_PATH,
  START_CROWD,
} from '@dead-noon/protocol';
import type { GameEvent, RoomSnapshot } from '@dead-noon/shared-types';
import type { ConnectionStatus } from '../../stores/match.ts';
import { type Action, type DuelSession, isSequenced } from './DuelSession.ts';

const TOKEN_KEY = 'dead-noon:reconnect';

function serverUrl(): string {
  const configured = import.meta.env.VITE_GAME_SERVER_URL as string | undefined;
  if (configured) return configured;
  const { protocol, hostname, host } = location;
  // In production the game server also serves this page.
  return `${protocol}//${import.meta.env.DEV ? `${hostname}:2567` : host}`;
}

export async function listRooms(signal?: AbortSignal): Promise<RoomListing[]> {
  const res = await fetch(serverUrl() + ROOMS_PATH, { signal: signal ?? null });
  if (!res.ok) throw new Error(`Room list: ${res.status}`);
  return (await res.json()) as RoomListing[];
}

/** Match hosted by the authoritative server. */
export class OnlineSession implements DuelSession {
  readonly kind = 'online';
  readonly localId: string;
  readonly roomCode: string;
  paused = false;
  onEvent: (event: GameEvent) => void = () => {};
  onStatus: (status: ConnectionStatus) => void = () => {};
  onReward: (reward: MatchReward) => void = () => {};
  #room: Room;
  #snapshot: RoomSnapshot | null = null;
  #seq = 0;
  #clock: { rtt: number; offset: number }[] = [];
  #offset: number | null = null;
  #sinceClock = Infinity;
  #connected = true;

  private constructor(room: Room) {
    this.#room = room;
    this.localId = room.sessionId;
    this.roomCode = room.roomId;
    this.#remember();
    room.reconnection.maxDelay = 1500;
    room.reconnection.minUptime = 500;
    // Actions queued while offline would arrive late and mean something else.
    room.reconnection.maxEnqueuedMessages = 0;

    room.onStateChange((state: { toJSON(): unknown }) => {
      this.#snapshot = state.toJSON() as RoomSnapshot;
      this.#snapshot.players.sort((a, b) => a.slot - b.slot);
    });
    room.onMessage(EVENT, (event: GameEvent) => this.onEvent(event));
    room.onMessage(REWARD, (reward: MatchReward) => this.onReward(reward));
    room.onMessage(PROBE, (probe: unknown) => room.send(PROBE, probe));
    room.onMessage(CLOCK, ({ c, s }: ClockReply) => {
      const now = performance.now();
      const rtt = now - c;
      this.#clock.push({ rtt, offset: s + rtt / 2 - now });
      if (this.#clock.length > 12) this.#clock.shift();
      // The fastest exchange suffered the least queueing, so its midpoint is the most accurate.
      const best = this.#clock.reduce((a, b) => (b.rtt < a.rtt ? b : a));
      // Large corrections jump, small ones glide so that the countdown never stutters.
      this.#offset =
        this.#offset === null || Math.abs(best.offset - this.#offset) > 100
          ? best.offset
          : this.#offset + (best.offset - this.#offset) * 0.3;
    });
    room.onDrop(() => {
      this.#connected = false;
      this.onStatus('reconnecting');
    });
    room.onReconnect(() => {
      this.#connected = true;
      this.#clock = [];
      this.#sinceClock = Infinity;
      this.#remember();
      this.onStatus('connected');
    });
    room.onLeave(() => {
      this.#connected = false;
      this.onStatus('closed');
    });
  }

  static async create(kind: RoomKind, options: JoinOptions & RoomOptions): Promise<OnlineSession> {
    return new OnlineSession(await new Client(serverUrl()).create(ROOMS[kind], options));
  }

  /** Waits in line for an opponent. Resolves to null when the player gives up. */
  static async ranked(options: JoinOptions, signal: AbortSignal): Promise<OnlineSession | null> {
    const client = new Client(serverUrl());
    const line = await client.joinOrCreate(ROOMS.queue, options);
    type Seat = Parameters<Client['consumeSeatReservation']>[0];
    const seat = await new Promise<Seat | null>((resolve, reject) => {
      line.onMessage(MATCH_FOUND, resolve);
      line.onLeave(() => reject(new Error('The ranked queue was closed')));
      signal.addEventListener('abort', () => resolve(null));
      if (signal.aborted) resolve(null);
    });
    void line.leave();
    return seat && new OnlineSession(await client.consumeSeatReservation(seat));
  }

  /** Joins by code; a page reloaded in the middle of a match recovers its own seat first. */
  static async join(code: string, options: JoinOptions & RoomOptions): Promise<OnlineSession> {
    const client = new Client(serverUrl());
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (token?.startsWith(`${code}:`)) {
      try {
        return new OnlineSession(await client.reconnect(token));
      } catch {
        sessionStorage.removeItem(TOKEN_KEY);
      }
    }
    return new OnlineSession(await client.joinById(code, options));
  }

  #remember(): void {
    sessionStorage.setItem(TOKEN_KEY, this.#room.reconnectionToken);
  }

  startCrowd(): void {
    this.#room.send(START_CROWD);
  }

  now(): number {
    return performance.now() + (this.#offset ?? 0);
  }

  snapshot(): RoomSnapshot | null {
    // Without a synchronized clock nothing in the state can be placed in time.
    return this.#offset === null ? null : this.#snapshot;
  }

  send(action: Action): number {
    if (!this.#connected) return 0;
    const { type, ...payload } = action;
    if (!isSequenced(action)) {
      this.#room.send(type, payload);
      return 0;
    }
    const known = this.#snapshot?.players.find((p) => p.id === this.localId)?.lastSeq ?? 0;
    this.#seq = Math.max(this.#seq, known) + 1;
    this.#room.send(type, { ...payload, seq: this.#seq });
    return this.#seq;
  }

  update(dt: number): void {
    this.#sinceClock += dt;
    const interval = this.#clock.length < 6 ? 0.25 : 3;
    if (this.#connected && this.#sinceClock >= interval) {
      this.#sinceClock = 0;
      this.#room.send(CLOCK, { c: performance.now() });
    }
  }

  leave(): void {
    sessionStorage.removeItem(TOKEN_KEY);
    this.onStatus = () => {};
    this.onEvent = () => {};
    this.onReward = () => {};
    void this.#room.leave();
  }
}
