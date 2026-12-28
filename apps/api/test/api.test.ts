import { randomUUID } from 'node:crypto';
import type {
  HistoryEntry,
  LeaderboardEntry,
  MatchReport,
  MatchRewards,
  PlayerProfile,
} from '@dead-noon/protocol';
import { readTicket, sharedSecret } from '@dead-noon/protocol/ticket';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { PrismaService } from '../src/prisma.ts';
import { ratingChange } from '../src/rewards.ts';

const SECRET = sharedSecret(process.env);
const PASSWORD = 'correct horse';
let app: NestExpressApplication;
let base: string;
let prisma: PrismaService;
let visitor = 0;

beforeAll(async () => {
  app = await createApp();
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
  prisma = app.get(PrismaService);
});
afterAll(() => app.close());
beforeEach(async () => {
  await prisma.match.deleteMany();
  await prisma.user.deleteMany();
  visitor += 1;
});

class Visitor {
  cookie = '';
  id = '';
  async call<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(base + path, {
      method,
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': `10.0.0.${visitor}`,
        cookie: this.cookie,
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const set = res.headers.getSetCookie()[0];
    if (set) this.cookie = set.split(';')[0]!;
    const text = await res.text();
    return { status: res.status, set, body: (text ? JSON.parse(text) : null) as T };
  }
  static async named(username: string) {
    const v = new Visitor();
    expect((await v.call('POST', '/api/auth/register', { username, password: PASSWORD })).status).toBe(201);
    v.id = (await prisma.user.findFirstOrThrow({ where: { username } })).id;
    return v;
  }
}

const player = (userId: string | null, won: boolean, extra = {}) => ({
  userId,
  name: 'X',
  character: 'cowboy' as const,
  weapon: 'classic' as const,
  won,
  roundsWon: won ? 3 : 1,
  shots: 5,
  hits: 3,
  headshots: won ? 2 : 0,
  finishers: won ? 1 : 0,
  bestReactionMs: won ? 210 : null,
  ...extra,
});
const reportOf = (players: MatchReport['players'], extra: Partial<MatchReport> = {}): MatchReport => ({
  id: randomUUID(),
  mode: 'ranked',
  arena: 'dustfall',
  reason: 'KILL',
  durationMs: 60_000,
  players,
  ...extra,
});
const record = (report: unknown, secret = SECRET) =>
  new Visitor().call<MatchRewards>('POST', '/internal/matches', report, {
    authorization: `Bearer ${secret}`,
  });

describe('accounts', () => {
  it('registers, keeps the session, logs out and logs back in', async () => {
    const v = new Visitor();
    const created = await v.call<PlayerProfile>('POST', '/api/auth/register', {
      username: 'Ringo',
      password: PASSWORD,
    });
    expect(created.set).toMatch(/HttpOnly/);
    expect(created.set).toMatch(/SameSite=Lax/);
    expect(JSON.stringify(created.body)).not.toMatch(/password|hash/i);
    expect((await v.call<PlayerProfile>('GET', '/api/me')).body.username).toBe('Ringo');
    const old = v.cookie;
    expect((await v.call('POST', '/api/auth/logout')).status).toBe(204);
    v.cookie = old;
    expect((await v.call('GET', '/api/me')).status).toBe(401);
    expect((await v.call('POST', '/api/auth/login', { username: 'ringo', password: PASSWORD })).status).toBe(
      200,
    );
    expect((await v.call('GET', '/api/me')).status).toBe(200);
  });

  it('refuses duplicates, bad input and wrong passwords', async () => {
    await Visitor.named('Ringo');
    const v = new Visitor();
    const post = (path: string, body: unknown) => v.call<{ message: string }>('POST', path, body);
    expect((await post('/api/auth/register', { username: 'RINGO', password: PASSWORD })).status).toBe(409);
    expect((await post('/api/auth/register', { username: 'a b', password: PASSWORD })).status).toBe(400);
    expect((await post('/api/auth/register', { username: 'Doc', password: 'short' })).status).toBe(400);
    const wrong = await post('/api/auth/login', { username: 'Ringo', password: 'wrong password' });
    const unknown = await post('/api/auth/login', { username: 'Nobody', password: 'wrong password' });
    expect([wrong.status, unknown.status]).toEqual([401, 401]);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('stores neither passwords nor session tokens', async () => {
    const v = await Visitor.named('Ringo');
    const rows = JSON.stringify([await prisma.user.findMany(), await prisma.session.findMany()]);
    expect(rows).not.toContain(PASSWORD);
    expect(rows).not.toContain(v.cookie.split('=')[1]);
  });

  it('limits login attempts per address', async () => {
    const v = new Visitor();
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      statuses.push(
        (await v.call('POST', '/api/auth/login', { username: 'Nobody', password: PASSWORD })).status,
      );
    }
    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(401));
    expect(statuses.slice(10)).toEqual([429, 429]);
  });
});

describe('cosmetics and tickets', () => {
  it('equips only what was unlocked and signs it into the ticket', async () => {
    const v = await Visitor.named('Ringo');
    const wanted = {
      hat: 'tophat',
      outfit: 'dust',
      face: 'default',
      gun: 'gold',
      victory: 'taunt',
      finisher: 'butcher',
      title: 'default',
    };
    const equipped = await v.call<PlayerProfile>('PUT', '/api/me/cosmetics', wanted);
    expect(equipped.body.cosmetics).toEqual({ ...wanted, hat: 'default', gun: 'default' });
    const { ticket } = (await v.call<{ ticket: string }>('POST', '/api/me/ticket')).body;
    expect(readTicket(ticket, SECRET)).toMatchObject({
      userId: v.id,
      username: 'Ringo',
      cosmetics: { finisher: 'butcher' },
    });
    expect(readTicket(ticket, 'another secret')).toBeNull();
    expect(readTicket(ticket, SECRET, Date.now() + 3_600_000)).toBeNull();
    const [body, signature] = ticket.split('.');
    const forged = Buffer.from(Buffer.from(body!, 'base64url').toString().replace('Ringo', 'Bingo')).toString(
      'base64url',
    );
    expect(readTicket(`${forged}.${signature}`, SECRET)).toBeNull();
    expect((await new Visitor().call('POST', '/api/me/ticket')).status).toBe(401);
  });
});

describe('match reports', () => {
  it('updates rating, reputation, statistics, history and leaderboard once', async () => {
    const [a, b] = [await Visitor.named('Ringo'), await Visitor.named('Doc')];
    const report = reportOf([player(a.id, true), player(b.id, false, { name: 'Doc' })]);
    const first = await record(report);
    expect(first.body[a.id]).toEqual({ reputation: 24, ratingBefore: 1000, ratingAfter: 1024 });
    expect(first.body[b.id]).toEqual({ reputation: 5, ratingBefore: 1000, ratingAfter: 976 });
    expect((await record(report)).body).toEqual(first.body);
    const me = (await a.call<PlayerProfile>('GET', '/api/me')).body;
    expect(me).toMatchObject({ reputation: 24, rating: 1024, rankedMatches: 1 });
    expect(me.stats).toMatchObject({ matches: 1, wins: 1, headshots: 2, finishers: 1, bestReactionMs: 210 });
    const history = (await a.call<HistoryEntry[]>('GET', '/api/players/Ringo/matches')).body;
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      won: true,
      opponent: 'Doc',
      roundsWon: 3,
      roundsLost: 1,
      ratingChange: 24,
    });
    const top = (await a.call<LeaderboardEntry[]>('GET', '/api/leaderboard')).body;
    expect(top.map((x) => x.username)).toEqual(['Ringo', 'Doc']);
  });

  it('does not lose updates when matches of one player end together', async () => {
    const [a, b] = [await Visitor.named('Ringo'), await Visitor.named('Doc')];
    const reports = Array.from({ length: 8 }, (_, i) =>
      reportOf(i % 2 ? [player(a.id, true), player(b.id, false)] : [player(b.id, false), player(a.id, true)]),
    );
    const results = await Promise.all(reports.map((r) => record(r)));
    expect(results.every((r) => r.status === 200)).toBe(true);
    expect((await a.call<PlayerProfile>('GET', '/api/me')).body.stats).toMatchObject({ matches: 8, wins: 8 });
  });

  it('pays nothing against guests, against oneself or for walking away', async () => {
    const [a, b] = [await Visitor.named('Ringo'), await Visitor.named('Doc')];
    const guest = await record(reportOf([player(a.id, true), player(null, false)]));
    expect(guest.body[a.id]).toEqual({ reputation: 0, ratingBefore: null, ratingAfter: null });
    const self = await record(reportOf([player(a.id, true), player(a.id, false)]));
    expect(self.body[a.id]!.reputation).toBe(0);
    const left = await record(
      reportOf([player(a.id, true), player(b.id, false)], { reason: 'FORFEIT', mode: 'private' }),
    );
    expect(left.body[b.id]).toEqual({ reputation: 0, ratingBefore: null, ratingAfter: null });
  });

  it('accepts only the game server', async () => {
    const report = reportOf([player(null, true), player(null, false)]);
    expect((await record(report, 'guess')).status).toBe(401);
    expect((await record({ ...report, mode: 'training' })).status).toBe(400);
  });
});

describe('rating', () => {
  it('is zero-sum between experienced players and rewards upsets', () => {
    expect(ratingChange(1000, 1200, 1, 50)).toBe(-ratingChange(1200, 1000, 0, 50));
    expect(ratingChange(1000, 1200, 1, 50)).toBeGreaterThan(ratingChange(1200, 1000, 1, 50));
  });
});
