import { Server } from '@colyseus/core';
import { Client, type Room } from '@colyseus/sdk';
import { WebSocketTransport } from '@colyseus/ws-transport';
import {
  BUTTON,
  defaultSettings,
  GUNS,
  heldGun,
  OUTLAW_RULES,
  type Actor,
  unpackActor,
} from '@dead-noon/game-core';
import {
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
  PROBE,
  WRONG_PASSWORD,
} from '@dead-noon/protocol';
import type { OutlawEvent, OutlawSnapshot } from '@dead-noon/shared-types';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { DuelRoom } from '../src/DuelRoom.ts';
import { listRooms } from '../src/listing.ts';
import { OutlawRoom } from '../src/OutlawRoom.ts';

const PORT = 25_672;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let current: TestRoom;
class TestRoom extends OutlawRoom {
  protected override reconnectWindowS = 2;
  override async onCreate(options: unknown) {
    await super.onCreate(options);
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    current = this;
  }
  get rules() {
    return this.engine;
  }
}

let server: Server;
const open: Outlaw[] = [];
const client = () => new Client(`ws://localhost:${PORT}`);

class Outlaw {
  events: OutlawEvent[] = [];
  self: Actor | null = null;
  lastSeq = 0;
  seq = 0;
  constructor(readonly room: Room) {
    room.reconnection.minUptime = 0;
    room.onMessage(EVENT, (e: OutlawEvent) => this.events.push(e));
    room.onMessage(PROBE, (p: unknown) => room.send(PROBE, p));
    room.onMessage(OUTLAW_SELF, ([seq, , ...fields]: number[]) => {
      this.lastSeq = seq!;
      this.self = unpackActor(fields);
    });
    room.onStateChange(() => {});
    open.push(this);
  }
  static options = (name: string) => ({ name, character: 'cowboy', weapon: 'classic' });
  static async create(extra = {}) {
    return new Outlaw(await client().create('outlaw', { ...Outlaw.options('Ana'), ...extra }));
  }
  static async join(code: string, name = 'Bento', extra = {}) {
    return new Outlaw(await client().joinById(code, { ...Outlaw.options(name), ...extra }));
  }
  get state() {
    return this.room.state as unknown as OutlawSnapshot;
  }
  get id() {
    return this.room.sessionId;
  }
  get public() {
    return [...this.state.players].find((p) => p.id === this.id)!;
  }
  phase(phase: string) {
    return expect.poll(() => this.state.phase, { timeout: 9000, interval: 10 }).toBe(phase);
  }
  /** Holds buttons in real time, as a page would. */
  async hold(buttons: number, ms: number, look: { yaw?: number; pitch?: number } = {}) {
    const start = performance.now();
    let sent = 0;
    while (performance.now() - start < ms) {
      const due = Math.min(8, Math.floor(((performance.now() - start) * 60) / 1000) - sent);
      if (due > 0) {
        const c = Array.from({ length: due }, () => [++this.seq, buttons, look.yaw ?? 0, look.pitch ?? 0]);
        this.room.send(OUTLAW_INPUT, { t: performance.now() - 60, c });
        sent += due;
      }
      await sleep(15);
    }
  }
}

async function match(count = 2) {
  const players = [await Outlaw.create()];
  while (players.length < count)
    players.push(await Outlaw.join(players[0]!.room.roomId, `P${players.length}`));
  for (const p of players) p.room.send(OUTLAW_READY, { ready: true });
  await players[0]!.phase('PLAYING');
  return players;
}
/** The rules are tested apart; here players are placed by hand to test what crosses the network. */
const place = (p: Outlaw, at: Partial<Actor>) => Object.assign(current.rules.self(p.id)!.actor, at);

beforeAll(async () => {
  server = new Server({ greet: false, gracefullyShutdown: false, transport: new WebSocketTransport() });
  server.define('outlaw', TestRoom);
  server.define('duel', DuelRoom);
  await server.listen(PORT);
});
afterEach(async () => {
  await Promise.all(open.splice(0).map((p) => p.room.leave().catch(() => {})));
});
afterAll(() => server.gracefullyShutdown(false));

describe('outlaw room', () => {
  it('moves players from their input, and shows them to each other', async () => {
    const [a, b] = (await match()) as [Outlaw, Outlaw];
    place(a, { x: 0, y: 0, z: -5 });
    await a.hold(BUTTON.forward, 1000);
    await sleep(100);
    const seen = [...b.state.players].find((p) => p.id === a.id)!;
    expect(seen.z).toBeLessThan(-8);
    expect(seen.z).toBeGreaterThan(-5 - OUTLAW_RULES.move.walk * 1.1);
    expect(a.lastSeq).toBe(a.seq);
    expect(a.self!.z).toBeCloseTo(seen.z, 3);
  }, 15_000);

  it('keeps health and ammunition private', async () => {
    const [a] = (await match()) as [Outlaw];
    const json = JSON.stringify((a.room.state as unknown as { toJSON(): object }).toJSON());
    expect(json).not.toMatch(/health|rounds\d|dynamite|reserve|stamina|bandages/);
    expect(a.self).toMatchObject({ health: 100, rounds1: GUNS.revolver.capacity });
  }, 15_000);

  it('decides an elimination and respawns the victim', async () => {
    const [a, b] = (await match()) as [Outlaw, Outlaw];
    await sleep(OUTLAW_RULES.shieldMs);
    place(a, { x: -1, y: 0, z: 2 });
    place(b, { x: -1, y: 0, z: -3, health: 10 });
    await a.hold(0, 200, { pitch: -0.08 });
    await a.hold(BUTTON.fire, 60, { pitch: -0.08 });
    await expect.poll(() => b.events.some((e) => e.type === 'KILL'), { timeout: 2000 }).toBe(true);
    expect(b.events.filter((e) => e.type === 'HURT')).toHaveLength(1);
    expect(a.events.filter((e) => e.type === 'HURT')).toHaveLength(0);
    await expect.poll(() => a.public.kills).toBe(1);
    expect(b.public.alive).toBe(false);
    await expect.poll(() => b.public.alive, { timeout: 6000 }).toBe(true);
    expect(b.self!.health).toBe(100);
  }, 20_000);

  it('ignores claims about position, damage and speed', async () => {
    const [a] = (await match()) as [Outlaw];
    place(a, { x: 0, y: 0, z: -5 });
    a.room.send(OUTLAW_INPUT, { t: 0, c: [[1, 0, 0, 0]], x: 20, health: 999 });
    a.room.send('TELEPORT', { x: 20 });
    a.room.send(OUTLAW_INPUT, { t: 0, c: [[2, 1e9, 0, 0]] });
    // Eight times more commands than time.
    const start = performance.now();
    for (let i = 0; i < 60; i++) {
      const c = Array.from({ length: 8 }, () => [++a.seq, BUTTON.forward, 0, 0]);
      a.room.send(OUTLAW_INPUT, { t: 0, c });
      await sleep(16);
    }
    await sleep(200);
    expect(a.public.x).toBeCloseTo(0, 1);
    const seconds = (performance.now() - start) / 1000;
    // What the clock allows, plus the small reserve for hiccups.
    expect(a.public.z).toBeGreaterThan(-5 - OUTLAW_RULES.move.walk * (seconds + 0.35));
    expect(a.public.z).toBeLessThan(-6);
  }, 15_000);

  it('gives the seat back after a lost connection, with the same state', async () => {
    const [a, b] = (await match()) as [Outlaw, Outlaw];
    place(b, { x: 0, y: 0, z: 12, rounds1: 3 });
    (b.room.connection as unknown as { transport: { ws: { close(code: number): void } } }).transport.ws.close(
      4010,
    );
    await expect.poll(() => [...a.state.players].map((p) => p.connected)).toContain(false);
    await expect.poll(() => [...a.state.players].every((p) => p.connected), { timeout: 5000 }).toBe(true);
    await b.hold(0, 200);
    expect(b.self).toMatchObject({ rounds1: 3 });
    expect(b.public.z).toBeCloseTo(12, 1);
  }, 15_000);

  it('accepts eight players and lets them choose a character before the start', async () => {
    const a = await Outlaw.create({ title: 'Cheia' });
    for (let i = 0; i < 7; i++) await Outlaw.join(a.room.roomId, `P${i}`);
    a.room.send(OUTLAW_CHARACTER, { character: 'widow' });
    await expect.poll(() => a.public.character).toBe('widow');
    expect(a.state.players.length).toBe(8);
    await expect(Outlaw.join(a.room.roomId, 'Tarde')).rejects.toThrow();
    expect(await listRooms()).toMatchObject([{ kind: 'outlaw', title: 'Cheia', players: 8, open: false }]);
  }, 15_000);

  it('has the places that the host decides, and never fewer than the people in it', async () => {
    const settings = { ...defaultSettings(), players: 2, size: 'small' };
    const a = await Outlaw.create({ title: 'Dupla', outlaw: settings });
    await Outlaw.join(a.room.roomId);
    await expect(Outlaw.join(a.room.roomId, 'Tarde')).rejects.toThrow();
    expect(await listRooms()).toMatchObject([{ players: 2, capacity: 2, open: false }]);
    a.room.send(OUTLAW_SETTINGS, { ...settings, players: 16, size: 'large' });
    await expect.poll(async () => (await listRooms())[0]).toMatchObject({ capacity: 16, open: true });
    await Outlaw.join(a.room.roomId, 'Agora');
    a.room.send(OUTLAW_SETTINGS, settings);
    a.room.send(OUTLAW_SETTINGS, { ...settings, players: 5 });
    a.room.send(OUTLAW_SETTINGS, { ...settings, players: 4 });
    await expect.poll(async () => (await listRooms())[0]).toMatchObject({ players: 3, capacity: 4 });
  }, 15_000);

  it('plays what the host chose, and nobody else can change it', async () => {
    const settings = {
      mode: 'tdm',
      map: 'boothill',
      size: 'large',
      players: 12,
      rounds: 3,
      pointLimit: 10,
      minutes: 4,
    };
    const a = await Outlaw.create({ title: 'Gangues', outlaw: settings });
    const b = await Outlaw.join(a.room.roomId);
    await expect.poll(() => a.state.players?.length).toBe(2);
    const seen = () => (a.room.state as unknown as { toJSON(): OutlawSnapshot }).toJSON();
    expect(seen().settings).toEqual(settings);
    expect(await listRooms()).toMatchObject([{ title: 'Gangues', outlaw: settings }]);
    b.room.send(OUTLAW_TEAM, { team: 1 });
    await expect.poll(() => seen().players.map((p) => p.team)).toEqual([1, 1]);
    b.room.send(OUTLAW_SETTINGS, { ...settings, map: 'redmesa' });
    a.room.send(OUTLAW_SETTINGS, { ...settings, rounds: 2 });
    a.room.send(OUTLAW_SETTINGS, { ...settings, pointLimit: 25 });
    await expect.poll(() => seen().settings.pointLimit).toBe(25);
    expect(seen().settings).toEqual({ ...settings, pointLimit: 25 });
    expect((await listRooms())[0]!.outlaw!.pointLimit).toBe(25);
  }, 15_000);

  it('fills the town with bots that only the host can call', async () => {
    const a = await Outlaw.create();
    const b = await Outlaw.join(a.room.roomId);
    b.room.send(OUTLAW_BOT, { level: 'hard' });
    a.room.send(OUTLAW_BOT, { level: 'impossible' });
    a.room.send(OUTLAW_BOT, { level: 'easy' });
    a.room.send(OUTLAW_BOT, { level: 'hard' });
    const bots = () => [...a.state.players].filter((p) => p.bot);
    await expect.poll(() => bots().map((p) => p.bot)).toEqual(['easy', 'hard']);
    b.room.send(OUTLAW_KICK, { id: bots()[0]!.id });
    a.room.send(OUTLAW_KICK, { id: bots()[0]!.id });
    await expect.poll(() => bots().map((p) => p.bot)).toEqual(['hard']);
    expect([...a.state.players]).toHaveLength(3);
    // Bots do not keep people waiting.
    for (const p of [a, b]) p.room.send(OUTLAW_READY, { ready: true });
    await a.phase('COUNTDOWN');
    a.room.send(OUTLAW_GUN, { gun: 'cannon' });
    a.room.send(OUTLAW_GUN, { gun: 'shotgun' });
    await expect.poll(() => a.self && heldGun(a.self).id).toBe('shotgun');
    // The public state travels apart from the private one.
    await expect.poll(() => a.public.loadout).toBe('shotgun');
  });

  it('lets the host, and nobody else, send a player away', async () => {
    const a = await Outlaw.create();
    const b = await Outlaw.join(a.room.roomId);
    const c = await Outlaw.join(a.room.roomId);
    const closed = new Promise<number>((resolve) => b.room.onLeave((code) => resolve(code)));
    c.room.send(OUTLAW_KICK, { id: b.id });
    a.room.send(OUTLAW_KICK, { id: a.id });
    await sleep(150);
    expect([...a.state.players]).toHaveLength(3);
    const token = b.room.reconnectionToken;
    a.room.send(OUTLAW_KICK, { id: b.id });
    expect(await closed).toBe(KICKED);
    await expect.poll(() => [...a.state.players].map((p) => p.id)).toEqual([a.id, c.id]);
    await expect(client().reconnect(token)).rejects.toBeDefined();
  });

  it('takes the seat of who had lost the connection when the host sends them away', async () => {
    const a = await Outlaw.create();
    const b = await Outlaw.join(a.room.roomId);
    b.room.reconnection.enabled = false;
    b.room.connection.close();
    await expect.poll(() => [...a.state.players].some((p) => !p.connected)).toBe(true);
    a.room.send(OUTLAW_KICK, { id: b.id });
    await expect.poll(() => [...a.state.players].map((p) => p.id)).toEqual([a.id]);
  });

  it('shows a thrown stick of dynamite to everyone until it blows', async () => {
    const [a, b] = (await match()) as [Outlaw, Outlaw];
    place(a, { x: 0, y: 0, z: 0 });
    expect(a.self!.dynamite).toBe(3);
    await a.hold(BUTTON.dynamite, 600);
    await expect.poll(() => b.state.sticks.length).toBe(1);
    await expect.poll(() => a.self!.dynamite).toBe(2);
    await expect.poll(() => b.events.some((e) => e.type === 'BLAST'), { timeout: 4000 }).toBe(true);
    await expect.poll(() => b.state.sticks.length).toBe(0);
  }, 20_000);

  it('asks for the password of a private town', async () => {
    const a = await Outlaw.create({ password: 'ouro' });
    await expect(Outlaw.join(a.room.roomId)).rejects.toMatchObject({ code: WRONG_PASSWORD });
    await expect(Outlaw.join(a.room.roomId, 'Caio', { password: 'ouro' })).resolves.toBeDefined();
  });
});
