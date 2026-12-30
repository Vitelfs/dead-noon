import { Client, type Room } from '@colyseus/sdk';
import { type Actor, type Command, unpackActor } from '@dead-noon/game-core';
import {
  CLOCK,
  type ClockReply,
  EVENT,
  KICKED,
  type JoinOptions,
  OUTLAW_BOT,
  OUTLAW_CHARACTER,
  OUTLAW_GUN,
  OUTLAW_INPUT,
  OUTLAW_KICK,
  OUTLAW_READY,
  OUTLAW_SELF,
  OUTLAW_SETTINGS,
  OUTLAW_TEAM,
  type OutlawInput,
  PROBE,
  type RoomOptions,
  ROOMS,
} from '@dead-noon/protocol';
import type {
  BotLevel,
  CharacterId,
  HeldId,
  OutlawEvent,
  OutlawMatchSettings,
  OutlawSnapshot,
} from '@dead-noon/shared-types';
import type { ConnectionStatus } from '../../stores/match.ts';
import { refuseOther, serverUrl, TOKEN_KEY } from './OnlineSession.ts';
import { ServerClock } from './ServerClock.ts';

export interface SelfState {
  lastSeq: number;
  respawnAt: number;
  actor: Actor;
}

/** Connection to an Outlaw room. */
export class OutlawSession {
  readonly localId: string;
  readonly roomCode: string;
  readonly clock: ServerClock;
  onSnapshot: (snapshot: OutlawSnapshot) => void = () => {};
  onSelf: (self: SelfState) => void = () => {};
  onEvent: (event: OutlawEvent) => void = () => {};
  onStatus: (status: ConnectionStatus) => void = () => {};
  #room: Room;
  #connected = true;

  private constructor(room: Room) {
    this.#room = room;
    this.localId = room.sessionId;
    this.roomCode = room.roomId;
    this.clock = new ServerClock((c) => room.send(CLOCK, { c }));
    this.#remember();
    room.reconnection.maxDelay = 1500;
    room.reconnection.minUptime = 500;
    room.reconnection.maxEnqueuedMessages = 0;
    room.onStateChange((state: { toJSON(): unknown }) => this.onSnapshot(state.toJSON() as OutlawSnapshot));
    room.onMessage(OUTLAW_SELF, ([lastSeq, respawnAt, ...fields]: number[]) =>
      this.onSelf({ lastSeq: lastSeq!, respawnAt: respawnAt!, actor: unpackActor(fields) }),
    );
    room.onMessage(EVENT, (event: OutlawEvent) => this.onEvent(event));
    room.onMessage(PROBE, (probe: unknown) => room.send(PROBE, probe));
    room.onMessage(CLOCK, (reply: ClockReply) => this.clock.answer(reply));
    room.onDrop(() => {
      this.#connected = false;
      this.onStatus('reconnecting');
    });
    room.onReconnect(() => {
      this.#connected = true;
      this.clock.restart();
      this.#remember();
      this.onStatus('connected');
    });
    room.onLeave((code) => {
      this.#connected = false;
      if (code === KICKED) sessionStorage.removeItem(TOKEN_KEY);
      this.onStatus(code === KICKED ? 'kicked' : 'closed');
    });
  }

  static async create(options: JoinOptions & RoomOptions): Promise<OutlawSession> {
    return new OutlawSession(await new Client(serverUrl()).create(ROOMS.outlaw, options));
  }

  /** Joins by code; a page reloaded in the middle of a match recovers its own place first. */
  static async join(code: string, options: JoinOptions & RoomOptions): Promise<OutlawSession> {
    const client = new Client(serverUrl());
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (token?.startsWith(`${code}:`)) {
      try {
        return new OutlawSession(refuseOther(await client.reconnect(token), true));
      } catch {
        sessionStorage.removeItem(TOKEN_KEY);
      }
    }
    return new OutlawSession(refuseOther(await client.joinById(code, options), true));
  }

  #remember(): void {
    sessionStorage.setItem(TOKEN_KEY, this.#room.reconnectionToken);
  }

  get connected(): boolean {
    return this.#connected;
  }

  update(dt: number): void {
    if (this.#connected) this.clock.update(dt);
  }

  sendInput(commands: readonly Command[], viewTime: number): void {
    if (!this.#connected || !commands.length) return;
    const input: OutlawInput = {
      t: viewTime,
      c: commands.map(({ seq, buttons, yaw, pitch }) => [seq, buttons, yaw, pitch]),
    };
    this.#room.send(OUTLAW_INPUT, input);
  }

  ready(ready: boolean): void {
    if (this.#connected) this.#room.send(OUTLAW_READY, { ready });
  }

  character(character: CharacterId): void {
    if (this.#connected) this.#room.send(OUTLAW_CHARACTER, { character });
  }

  settings(settings: OutlawMatchSettings): void {
    if (this.#connected) this.#room.send(OUTLAW_SETTINGS, settings);
  }

  team(team: 1 | 2): void {
    if (this.#connected) this.#room.send(OUTLAW_TEAM, { team });
  }

  gun(gun: HeldId): void {
    if (this.#connected) this.#room.send(OUTLAW_GUN, { gun });
  }

  addBot(level: BotLevel): void {
    if (this.#connected) this.#room.send(OUTLAW_BOT, { level });
  }

  kick(id: string): void {
    if (this.#connected) this.#room.send(OUTLAW_KICK, { id });
  }

  leave(): void {
    sessionStorage.removeItem(TOKEN_KEY);
    this.onSnapshot = this.onSelf = this.onEvent = this.onStatus = () => {};
    void this.#room.leave();
  }
}
