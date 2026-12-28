import { matchMaker, Server } from '@colyseus/core';
import { Client, type Room } from '@colyseus/sdk';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { randomUUID } from 'node:crypto';
import { anglesTo, DEFAULT_COSMETICS, DEFAULT_RULES, DUSTFALL, type Rules } from '@dead-noon/game-core';
import {
  CLOCK,
  type ClockReply,
  EVENT,
  MATCH_FOUND,
  type MatchReport,
  PROBE,
  REWARD,
  START_CROWD,
  WRONG_PASSWORD,
} from '@dead-noon/protocol';
import { createTicket, sharedSecret } from '@dead-noon/protocol/ticket';
import type { CrowdMember, GameEvent, MatchSnapshot } from '@dead-noon/shared-types';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { TournamentRoom, WantedRoom } from '../src/CrowdRoom.ts';
import { DuelRoom } from '../src/DuelRoom.ts';
import { listRooms } from '../src/listing.ts';
import { pairUp, QueueRoom, RankedRoom } from '../src/ranked.ts';

const RULES: Rules = {
  ...DEFAULT_RULES,
  introMs: 150,
  countdownMs: 250,
  suspenseMinMs: 300,
  suspenseMaxMs: 400,
  roundEndMs: 200,
  aim: { ...DEFAULT_RULES.aim, baseSway: 0, instabilitySway: 0, instabilitySpread: 0 },
};
class FastRoom extends DuelRoom {
  protected override rules = RULES;
  protected override reconnectWindowS = 2;
}

const QUICK = { ...RULES, roundsToWin: 1, selectionLimitMs: 100 };
class FastWanted extends WantedRoom {
  protected override rules = QUICK;
  protected override resultsMs = 100;
}
class FastTournament extends TournamentRoom {
  protected override rules = QUICK;
  protected override resultsMs = 100;
}
const reports: MatchReport[] = [];
class FastRanked extends RankedRoom {
  protected override rules = QUICK;
  protected override report(report: MatchReport) {
    reports.push(report);
    const reward = { reputation: 20, ratingBefore: 1000, ratingAfter: 1024 };
    return Promise.resolve(Object.fromEntries(report.players.map((p) => [p.userId, reward])));
  }
}

const HEAD = anglesTo(DUSTFALL, 0, 1.67);
const PORT = 25_671;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let server: Server;
const open: Player[] = [];

class Player {
  events: GameEvent[] = [];
  seq = 0;
  constructor(readonly room: Room) {
    room.reconnection.minUptime = 0;
    room.onMessage(EVENT, (e: GameEvent) => this.events.push(e));
    room.onMessage(PROBE, (p: unknown) => room.send(PROBE, p));
    room.onStateChange(() => {});
    open.push(this);
  }
  static options = { name: 'Tester', character: 'cowboy', weapon: 'classic' };
  static async create() {
    return new Player(await new Client(`ws://localhost:${PORT}`).create('duel', Player.options));
  }
  static async inRoom(kind: string, name: string) {
    return new Player(await new Client(`ws://localhost:${PORT}`).create(kind, { ...Player.options, name }));
  }
  get crowd() {
    return [...(this.room.state as unknown as { crowd: CrowdMember[] }).crowd];
  }
  static async join(code: string) {
    return new Player(await new Client(`ws://localhost:${PORT}`).joinById(code, Player.options));
  }
  get state() {
    return this.room.state as unknown as MatchSnapshot;
  }
  get id() {
    return this.room.sessionId;
  }
  act(type: string, payload: object = {}) {
    this.room.send(type, { seq: ++this.seq, ...payload });
  }
  async phase(...phases: string[]) {
    await expect.poll(() => this.state.phase, { timeout: 8000, interval: 5 }).toBeOneOf(phases);
  }
  async event<T extends GameEvent['type']>(type: T, count = 1) {
    const all = () => this.events.filter((e) => e.type === type);
    await expect.poll(() => all().length, { timeout: 8000, interval: 5 }).toBeGreaterThanOrEqual(count);
    return all()[count - 1] as Extract<GameEvent, { type: T }>;
  }
}

async function pair() {
  const a = await Player.create();
  const b = await Player.join(a.room.roomId);
  await a.phase('CHARACTER_SELECTION');
  return [a, b] as const;
}
async function begin(a: Player, b: Player) {
  for (const p of [a, b]) p.room.send('PLAYER_READY', { ready: true });
  await Promise.all([a.phase('LOADING'), b.phase('LOADING')]);
  for (const p of [a, b]) p.room.send('LOADED');
  await Promise.all([a.phase('COUNTDOWN'), b.phase('COUNTDOWN')]);
}
async function shootHead(p: Player) {
  await p.phase('DRAW', 'COMBAT');
  p.act('DRAW_REQUEST');
  await sleep(200);
  p.act('AIM_UPDATE', HEAD);
  await sleep(330);
  p.act('FIRE_REQUEST', HEAD);
}

beforeAll(async () => {
  server = new Server({ greet: false, gracefullyShutdown: false, transport: new WebSocketTransport() });
  server.define('duel', FastRoom);
  server.define('wanted', FastWanted);
  server.define('tournament', FastTournament);
  server.define('ranked', FastRanked);
  server.define('ranked-queue', QueueRoom);
  await server.listen(PORT);
});
afterEach(async () => {
  server.simulateLatency(0);
  await Promise.all(open.splice(0).map((p) => p.room.leave().catch(() => 0)));
});
afterAll(() => server.gracefullyShutdown(false));

describe('duel room with two independent clients', () => {
  it('joins by code and refuses a third player', async () => {
    const [a, b] = await pair();
    expect(a.room.roomId).toMatch(/^[B-Z]{5}$/);
    expect(b.state.players.map((p) => p.id)).toEqual([a.id, b.id]);
    await expect(Player.join(a.room.roomId)).rejects.toThrow();
    await expect(Player.join('ZZZZZ')).rejects.toThrow();
  });

  it('reveals the same signal instant to both before it happens', async () => {
    const [a, b] = await pair();
    await begin(a, b);
    expect(a.state.drawAt).toBe(0);
    await Promise.all(
      [a, b].map((p) => expect.poll(() => p.state.drawAt, { timeout: 3000, interval: 2 }).toBeGreaterThan(0)),
    );
    expect(a.state.drawAt).toBe(b.state.drawAt);
    expect(a.state.phase).toBe('COUNTDOWN');
  });

  it('plays a full match decided by the server, then a rematch', async () => {
    const [a, b] = await pair();
    await begin(a, b);
    for (let round = 1; round <= 3; round++) {
      await a.phase('COUNTDOWN');
      await shootHead(a);
      expect(await b.event('ROUND_RESULT', round)).toMatchObject({ winnerId: a.id, reason: 'KILL' });
    }
    expect(await b.event('MATCH_RESULT')).toMatchObject({ winnerId: a.id });
    await a.phase('MATCH_END');
    expect(a.state.players[0]!.stats).toMatchObject({ shots: 3, hits: 3, headshots: 3 });
    a.room.send('REMATCH_REQUEST');
    b.room.send('REMATCH_REQUEST');
    await a.phase('LOADING');
    expect(a.state.players[0]!.roundsWon).toBe(0);
  }, 20_000);

  it('ignores claimed results, malformed payloads and replayed actions', async () => {
    const [a, b] = await pair();
    await begin(a, b);
    a.room.send('ROUND_RESULT', { winnerId: a.id });
    a.room.send('FIRE_REQUEST', { seq: 1, ...HEAD, damage: 100 });
    a.room.send('FIRE_REQUEST', { seq: 'x' });
    a.room.send('AIM_UPDATE', { seq: 2, yaw: Number.NaN, pitch: 0 });
    a.room.send('DRAW_REQUEST');
    await sleep(100);
    expect(b.events).toHaveLength(0);
    await shootHead(a);
    await b.event('SHOT');
    a.room.send('FIRE_REQUEST', { seq: a.seq, ...HEAD });
    await b.event('ROUND_RESULT');
    expect(b.events.filter((e) => e.type === 'SHOT')).toHaveLength(1);
  });

  it('disconnects a client that floods the server', async () => {
    const [a, b] = await pair();
    a.room.reconnection.enabled = false;
    for (let i = 0; i < 400; i++) a.room.send('TAUNT_REQUEST');
    await expect.poll(() => b.state.players.find((p) => p.id === a.id)?.connected ?? false).toBe(false);
  });

  it('restores a dropped player and keeps the match', async () => {
    const [a, b] = await pair();
    await begin(a, b);
    void b.room.leave(false);
    await expect.poll(() => a.state.players[1]!.connected).toBe(false);
    await expect.poll(() => a.state.players[1]!.connected, { timeout: 4000 }).toBe(true);
    await shootHead(b);
    expect(await a.event('ROUND_RESULT')).toMatchObject({ winnerId: b.id, reason: 'KILL' });
  });

  it('gives the match to the remaining player when the other never returns', async () => {
    const [a, b] = await pair();
    await begin(a, b);
    b.room.reconnection.enabled = false;
    void b.room.leave(false);
    expect(await a.event('MATCH_RESULT')).toMatchObject({ winnerId: a.id, reason: 'FORFEIT' });
  });

  it('disposes rooms after everyone leaves', async () => {
    const [a, b] = await pair();
    const code = a.room.roomId;
    await a.room.leave();
    await b.room.leave();
    await expect.poll(async () => (await matchMaker.query({ roomId: code })).length).toBe(0);
  });

  it.each([40, 90])(
    'compensates reactions with %i ms of simulated latency',
    async (delay) => {
      server.simulateLatency(delay);
      const [a, b] = await pair();
      // Same clock synchronization as the browser client.
      const offset = new Promise<number>((resolve) => {
        a.room.onMessage(CLOCK, ({ c, s }: ClockReply) => {
          const now = performance.now();
          resolve(s + (now - c) / 2 - now);
        });
      });
      await sleep(2500);
      a.room.send(CLOCK, { c: performance.now() });
      const serverOffset = await offset;
      await begin(a, b);
      await expect.poll(() => a.state.drawAt, { timeout: 3000, interval: 2 }).toBeGreaterThan(0);
      // A person who reacts 150 ms after seeing the signal is credited with about 150 ms.
      await sleep(a.state.drawAt + 150 - (performance.now() + serverOffset));
      a.act('DRAW_REQUEST');
      const { reactionMs } = await b.event('DRAW');
      expect(a.state.players[0]!.pingMs).toBeGreaterThan(delay * 0.8);
      expect(Math.abs(reactionMs - 150)).toBeLessThan(40);
    },
    15_000,
  );
});

/** Plays the current duel of a crowd room: the duelist in the given slot shoots first. */
async function settle(everyone: Player[], slot: number) {
  const [first] = everyone as [Player];
  await first.phase('LOADING');
  const ids = first.state.players.map((p) => p.id);
  const duelists = ids.map((id) => everyone.find((p) => p.id === id)!);
  for (const p of duelists) p.room.send('LOADED');
  const winner = duelists[slot]!;
  await winner.phase('COUNTDOWN');
  await shootHead(winner);
  await first.phase('MATCH_END');
  return winner;
}

describe('crowd rooms', () => {
  it('wanted: the winner stays and the next in line steps in', async () => {
    const host = await Player.inRoom('wanted', 'Host');
    const all = [host, await Player.join(host.room.roomId)];
    await host.phase('LOADING');
    all.push(await Player.join(host.room.roomId));
    const winner = await settle(all, 1);
    await expect
      .poll(() => host.state.players.map((p) => p.id), { timeout: 3000 })
      .toEqual([winner.id, all[2]!.id]);
    expect(host.crowd.find((m) => m.id === winner.id)).toMatchObject({ streak: 1, status: 'fighting' });
    // Spectators cannot act.
    const watcher = all.find((p) => p !== winner && p !== all[2])!;
    watcher.act('DRAW_REQUEST');
    await host.phase('LOADING');
    // Leaving in the middle hands the street to the other one.
    await winner.room.leave();
    expect((await host.event('MATCH_RESULT', 2)).winnerId).toBe(all[2]!.id);
  }, 30_000);

  it('tournament: closes the entries and ends with one champion', async () => {
    const host = await Player.inRoom('tournament', 'Host');
    const all = [host];
    for (let i = 0; i < 2; i++) all.push(await Player.join(host.room.roomId));
    all[1]!.room.send(START_CROWD, {});
    await sleep(150);
    expect(host.state.phase).toBe('WAITING_FOR_PLAYERS');
    host.room.send(START_CROWD, {});
    await host.phase('CHARACTER_SELECTION', 'LOADING');
    await expect(Player.join(host.room.roomId)).rejects.toThrow();
    await settle(all, 0);
    await host.phase('CHARACTER_SELECTION', 'LOADING');
    const champion = await settle(all, 0);
    await expect
      .poll(() => host.crowd.find((m) => m.status === 'champion')?.id, { timeout: 3000 })
      .toBe(champion.id);
    // The room opens again for another one.
    await expect
      .poll(() =>
        Player.join(host.room.roomId).then(
          () => true,
          () => false,
        ),
      )
      .toBe(true);
  }, 30_000);
});

describe('ranked', () => {
  const ticketFor = (username: string, secret = sharedSecret(process.env), expiresAt = Date.now() + 60_000) =>
    createTicket(
      {
        userId: randomUUID(),
        username,
        rating: 1000,
        cosmetics: { ...DEFAULT_COSMETICS, title: 'legend' },
        expiresAt,
      },
      secret,
    );
  const queue = (ticket?: string) =>
    new Client(`ws://localhost:${PORT}`).joinOrCreate('ranked-queue', { ...Player.options, ticket });

  it('requires a valid ticket', async () => {
    await expect(queue()).rejects.toThrow(/Entre na sua conta/);
    await expect(queue(ticketFor('Ringo', 'a forged secret'))).rejects.toThrow(/expirou/);
    await expect(queue(ticketFor('Ringo', undefined, Date.now() - 1))).rejects.toThrow(/expirou/);
  });

  it('pairs two accounts and records the result reported by the server', async () => {
    const [a, b] = await Promise.all(
      ['Ringo', 'Doc'].map(async (name) => {
        const line = await queue(ticketFor(name));
        const seat = await new Promise((resolve) => line.onMessage(MATCH_FOUND, resolve));
        await line.leave();
        return new Player(await new Client(`ws://localhost:${PORT}`).consumeSeatReservation(seat as never));
      }),
    );
    const reward = new Promise((resolve) => a!.room.onMessage(REWARD, resolve));
    await a!.phase('CHARACTER_SELECTION', 'LOADING');
    // The account's name and cosmetics win over what the client says.
    expect(a!.state.players.map((p) => p.name).sort()).toEqual(['Doc', 'Ringo']);
    expect(a!.state.players[0]!.cosmetics.title).toBe('legend');
    const winner = await settle([a!, b!], 0);
    expect(await reward).toMatchObject({ ratingAfter: 1024 });
    expect(reports).toHaveLength(1);
    const name = winner.state.players.find((p) => p.id === winner.id)!.name;
    expect(reports[0]!.players.find((p) => p.won)).toMatchObject({ name, headshots: 1, shots: 1 });
  }, 30_000);

  it('widens the accepted rating difference with the wait', () => {
    const w = (id: string, rating: number, since = 0, userId = id) => ({ id, rating, since, userId });
    const ids = (pairs: { id: string }[][]) => pairs.map((p) => p.map((x) => x.id).join(''));
    expect(ids(pairUp([w('a', 1000), w('b', 1500), w('c', 1040)], 0))).toEqual(['ac']);
    expect(ids(pairUp([w('a', 1000), w('b', 1500)], 5_000))).toEqual([]);
    expect(ids(pairUp([w('a', 1000), w('b', 1500)], 17_000))).toEqual(['ab']);
    expect(ids(pairUp([w('a', 1000, 0, 'me'), w('b', 1000, 0, 'me')], 0))).toEqual([]);
  });
});

describe('open rooms', () => {
  const client = () => new Client(`ws://localhost:${PORT}`);
  const locked = async () =>
    new Player(
      await client().create('duel', { ...Player.options, title: '  Só   amigos ', password: 'abre-te' }),
    );
  const listed = async (code: string) => (await listRooms()).find((r) => r.code === code);

  it('lists public and private rooms without revealing the password', async () => {
    const a = await Player.create();
    const b = await locked();
    expect(await listed(a.room.roomId)).toMatchObject({
      kind: 'private',
      locked: false,
      players: 1,
      open: true,
    });
    const room = await listed(b.room.roomId);
    expect(room).toMatchObject({ title: 'Só amigos', locked: true, capacity: 2 });
    expect(JSON.stringify(room)).not.toContain('abre-te');
    await Player.join(a.room.roomId);
    expect(await listed(a.room.roomId)).toMatchObject({ players: 2, open: false });
  });

  it('only lets in who knows the password', async () => {
    const code = (await locked()).room.roomId;
    await expect(Player.join(code)).rejects.toMatchObject({ code: WRONG_PASSWORD });
    const enter = (password: string) => client().joinById(code, { ...Player.options, password });
    await expect(enter('errada')).rejects.toMatchObject({ code: WRONG_PASSWORD });
    const guest = new Player(await enter('abre-te'));
    await guest.phase('CHARACTER_SELECTION');
  });
});
