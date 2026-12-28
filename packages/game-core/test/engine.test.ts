import type { GameEvent, Intent, WeaponId } from '@dead-noon/shared-types';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  anglesTo,
  BotBrain,
  BOTS,
  canTransition,
  castShot,
  damageFor,
  DEFAULT_RULES,
  DUSTFALL,
  effectiveAim,
  MatchEngine,
  PhaseMachine,
  type Rules,
  startingAim,
  WEAPONS,
} from '../src/index.ts';

/** No sway, recoil or dispersion, so that aiming at a body part hits it. */
const STILL: Rules = {
  ...DEFAULT_RULES,
  aim: { ...DEFAULT_RULES.aim, baseSway: 0, instabilitySway: 0, instabilitySpread: 0 },
};
const HEAD = anglesTo(DUSTFALL, 0, 1.67);
const TORSO = anglesTo(DUSTFALL, 0, 1.2);
const LEG = anglesTo(DUSTFALL, 0.2, 0.4);
/** The raised gun arm: 0.6 m nearer than the body, hence the scaled offsets. */
const GUN_ARM = anglesTo(DUSTFALL, -0.21, 1.41);
const OFF_ARM = anglesTo(DUSTFALL, 0.31, 1.05);
const MISS = anglesTo(DUSTFALL, 1.5, 1.2);

class Harness {
  engine: MatchEngine;
  now = 1000;
  events: GameEvent[] = [];
  seq = { A: 0, B: 0 };

  constructor(rules = STILL, weapon: WeaponId = 'classic', seed = 7) {
    this.engine = new MatchEngine({ seed, rules });
    this.engine.addPlayer({ id: 'A', name: 'A', character: 'cowboy', weapon }, this.now);
    this.engine.addPlayer({ id: 'B', name: 'B', character: 'sheriff', weapon }, this.now);
  }
  send(id: 'A' | 'B', intent: Intent, oneWayMs = 0, jitterMs = 0) {
    this.engine.handle(id, intent, { now: this.now, oneWayMs, jitterMs });
    this.collect();
  }
  draw(id: 'A' | 'B', oneWay = 0, jitter = 0) {
    this.send(id, { type: 'DRAW_REQUEST', seq: ++this.seq[id] }, oneWay, jitter);
  }
  fire(id: 'A' | 'B', aim = TORSO, oneWay = 0) {
    this.send(id, { type: 'FIRE_REQUEST', seq: ++this.seq[id], ...aim }, oneWay);
  }
  advance(ms: number) {
    const end = this.now + ms;
    while (this.now < end) {
      this.now = Math.min(end, this.now + 5);
      this.engine.tick(this.now);
      this.collect();
    }
  }
  until(phase: string, limit = 60_000) {
    const end = this.now + limit;
    while (this.engine.phase !== phase && this.now < end) this.advance(5);
    expect(this.engine.phase).toBe(phase);
  }
  collect() {
    this.events.push(...this.engine.drainEvents());
  }
  of<T extends GameEvent['type']>(type: T) {
    return this.events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
  }
  player(id: 'A' | 'B') {
    return this.engine.snapshot().players.find((p) => p.id === id)!;
  }
  start() {
    for (const id of ['A', 'B'] as const) this.send(id, { type: 'PLAYER_READY', ready: true });
    for (const id of ['A', 'B'] as const) this.send(id, { type: 'LOADED' });
    this.until('COUNTDOWN');
  }
  /** Both guns out and ready. */
  armed() {
    this.start();
    this.until('DRAW');
    this.draw('A');
    this.draw('B');
    this.advance(700);
  }
  /** Lets the aim-rate limiter accept a jump to the target. */
  aim(id: 'A' | 'B', aim: { yaw: number; pitch: number }) {
    this.send(id, { type: 'AIM_UPDATE', seq: ++this.seq[id], ...aim });
  }
}

describe('state machine', () => {
  it('rejects transitions outside the flow', () => {
    expect(canTransition('COUNTDOWN', 'DRAW')).toBe(true);
    expect(canTransition('COUNTDOWN', 'COMBAT')).toBe(false);
    expect(() => new PhaseMachine().transition('DRAW')).toThrow(/Invalid match transition/);
  });

  it('follows lobby, loading, intro, countdown and draw', () => {
    const h = new Harness();
    expect(h.engine.phase).toBe('CHARACTER_SELECTION');
    h.send('A', { type: 'PLAYER_READY', ready: true });
    expect(h.engine.phase).toBe('CHARACTER_SELECTION');
    h.send('B', { type: 'PLAYER_READY', ready: true });
    expect(h.engine.phase).toBe('LOADING');
    h.send('A', { type: 'LOADED' });
    h.send('B', { type: 'LOADED' });
    expect(h.engine.phase).toBe('INTRO');
    h.until('COUNTDOWN');
    h.until('DRAW');
  });

  it('returns to selection when a client never loads', () => {
    const h = new Harness();
    h.send('A', { type: 'PLAYER_READY', ready: true });
    h.send('B', { type: 'PLAYER_READY', ready: true });
    h.send('A', { type: 'LOADED' });
    h.until('CHARACTER_SELECTION');
    expect(h.player('A').ready).toBe(false);
  });
});

describe('countdown and draw', () => {
  let h: Harness;
  beforeEach(() => {
    h = new Harness();
    h.start();
  });

  it('hides the signal instant until shortly before it', () => {
    expect(h.engine.snapshot().drawAt).toBe(0);
    while (!h.engine.snapshot().drawAt) h.advance(5);
    const lead = h.engine.snapshot().drawAt - h.now;
    expect(lead).toBeGreaterThan(200);
    expect(lead).toBeLessThanOrEqual(DEFAULT_RULES.drawRevealLeadMs);
  });

  it('varies the signal between rounds within the configured range', () => {
    const waits = Array.from({ length: 20 }, (_, i) => {
      const x = new Harness(STILL, 'classic', i);
      x.start();
      const from = x.engine.snapshot().phaseStartedAt;
      return x.engine.signalAt - from - DEFAULT_RULES.countdownMs;
    });
    expect(Math.min(...waits)).toBeGreaterThanOrEqual(DEFAULT_RULES.suspenseMinMs);
    expect(Math.max(...waits)).toBeLessThanOrEqual(DEFAULT_RULES.suspenseMaxMs);
    expect(new Set(waits.map(Math.round)).size).toBeGreaterThan(10);
  });

  it('gives the round to the opponent on an early draw', () => {
    h.draw('A');
    expect(h.engine.phase).toBe('ROUND_END');
    expect(h.of('ROUND_RESULT')[0]).toMatchObject({ winnerId: 'B', reason: 'FALSE_START' });
    expect(h.player('B').roundsWon).toBe(1);
  });

  it('detects an early draw that arrives after the signal because of latency', () => {
    h.until('DRAW');
    h.advance(20);
    h.draw('A', 80, 5);
    expect(h.of('ROUND_RESULT')[0]).toMatchObject({ winnerId: 'B', reason: 'FALSE_START' });
  });

  it('forgives a difference within measured jitter', () => {
    h.until('DRAW');
    h.advance(20);
    h.draw('A', 35, 25);
    expect(h.of('DRAW')[0]).toMatchObject({ playerId: 'A', reactionMs: 0 });
  });

  it('credits latency, up to the limit, to the reaction time', () => {
    h.until('DRAW');
    h.advance(300);
    h.draw('A', 60);
    h.draw('B', 5000);
    const [a, b] = h.of('DRAW');
    expect(a!.reactionMs).toBeGreaterThan(230);
    expect(a!.reactionMs).toBeLessThanOrEqual(245);
    expect(b!.reactionMs).toBeGreaterThanOrEqual(200);
  });
});

describe('shooting', () => {
  it('only fires after the draw time', () => {
    const h = new Harness();
    h.start();
    h.until('DRAW');
    h.fire('A');
    h.draw('A');
    h.advance(200);
    h.fire('A');
    expect(h.of('SHOT')).toHaveLength(0);
    expect(h.of('ACTION_REJECTED').map((e) => e.reason)).toEqual(['holstered', 'drawing']);
    h.advance(230);
    h.fire('A');
    expect(h.of('SHOT')).toHaveLength(1);
    expect(h.engine.phase).toBe('COMBAT');
  });

  it.each([
    ['head', HEAD, 0],
    ['torso', TORSO, 40],
    ['offLeg', LEG, 65],
  ] as const)('damages the %s', (zone, aim, health) => {
    const h = new Harness();
    h.armed();
    h.aim('A', aim);
    h.fire('A', aim);
    expect(h.of('SHOT')[0]!.hit).toMatchObject({ zone, health });
  });

  it('misses beside the target', () => {
    const h = new Harness();
    h.armed();
    h.aim('A', MISS);
    h.fire('A', MISS);
    expect(h.of('SHOT')[0]!.hit).toBeNull();
  });

  it('applies the weapon multiplier except to headshots', () => {
    expect(damageFor('torso', WEAPONS.doubleaction, DEFAULT_RULES)).toBe(51);
    expect(damageFor('head', WEAPONS.doubleaction, DEFAULT_RULES)).toBe(100);
  });

  it('enforces the cooldown and ammunition', () => {
    const h = new Harness();
    h.armed();
    h.aim('A', MISS);
    h.fire('A', MISS);
    h.fire('A', MISS);
    expect(h.of('SHOT')).toHaveLength(1);
    expect(h.of('ACTION_REJECTED').at(-1)!.reason).toBe('cooldown');
    for (let i = 0; i < 6; i++) {
      h.advance(560);
      h.fire('A', MISS);
    }
    expect(h.of('SHOT')).toHaveLength(6);
    expect(h.of('ACTION_REJECTED').at(-1)!.reason).toBe('empty');
    expect(h.player('A').fighter.ammo).toBe(0);
  });

  it('blocks shots while reloading and refills afterwards', () => {
    const h = new Harness();
    h.armed();
    h.aim('A', MISS);
    h.fire('A', MISS);
    h.advance(600);
    h.send('A', { type: 'RELOAD_REQUEST', seq: ++h.seq.A });
    expect(h.of('RELOAD')).toHaveLength(1);
    h.advance(500);
    h.fire('A', MISS);
    expect(h.of('ACTION_REJECTED').at(-1)!.reason).toBe('reloading');
    h.advance(1400);
    expect(h.player('A').fighter).toMatchObject({ ammo: 6, weaponState: 'READY' });
  });

  it('processes each sequence number once', () => {
    const h = new Harness();
    h.armed();
    h.aim('A', MISS);
    const seq = ++h.seq.A;
    h.send('A', { type: 'FIRE_REQUEST', seq, ...MISS });
    h.advance(1000);
    h.send('A', { type: 'FIRE_REQUEST', seq, ...MISS });
    h.send('A', { type: 'FIRE_REQUEST', seq: seq - 1, ...MISS });
    expect(h.of('SHOT')).toHaveLength(1);
  });

  it('limits how fast the aim can turn', () => {
    const h = new Harness();
    h.armed();
    h.aim('A', { yaw: 0.4, pitch: 0 });
    h.aim('A', { yaw: -0.4, pitch: 0 });
    expect(h.player('A').fighter.yaw).toBeGreaterThan(0.3);
  });

  it('settles with time and is disturbed again by recoil', () => {
    const h = new Harness(DEFAULT_RULES);
    h.armed();
    const wobble = () => {
      const f = h.player('A').fighter;
      const aim = effectiveAim(f, WEAPONS.classic, DEFAULT_RULES, f.aimAt + 1);
      return Math.abs(aim.pitch - f.pitch) + f.instability;
    };
    h.aim('A', MISS);
    h.advance(1500);
    h.send('A', { type: 'STEADY', seq: ++h.seq.A, active: false });
    const settled = wobble();
    h.fire('A', MISS);
    expect(wobble()).toBeGreaterThan(settled + 0.4);
  });

  it('moves the gun arm hitbox to where an armed target holds it, and drops lost arms', () => {
    const hanging = anglesTo(DUSTFALL, -0.32, 1.0);
    const pose = { aiming: true, lostGunArm: false, lostOffArm: false };
    expect(castShot(DUSTFALL, hanging.yaw, hanging.pitch).zone).toBe('gunArm');
    expect(castShot(DUSTFALL, hanging.yaw, hanging.pitch, pose).zone).toBeNull();
    expect(castShot(DUSTFALL, GUN_ARM.yaw, GUN_ARM.pitch, pose).zone).toBe('gunArm');
    expect(castShot(DUSTFALL, GUN_ARM.yaw, GUN_ARM.pitch, { ...pose, lostGunArm: true }).zone).not.toBe(
      'gunArm',
    );
  });
});

describe('round and match results', () => {
  const kill = (h: Harness, id: 'A' | 'B') => {
    h.aim(id, HEAD);
    h.fire(id, HEAD);
  };

  it('scores a kill after waiting for shots in flight', () => {
    const h = new Harness();
    h.armed();
    kill(h, 'A');
    expect(h.engine.phase).toBe('COMBAT');
    h.advance(200);
    expect(h.of('ROUND_RESULT')[0]).toMatchObject({ winnerId: 'A', reason: 'KILL' });
  });

  it('replays the round when lethal shots are simultaneous', () => {
    const h = new Harness();
    h.armed();
    h.aim('B', HEAD);
    kill(h, 'A');
    h.advance(20);
    h.fire('B', HEAD);
    h.advance(200);
    expect(h.of('ROUND_RESULT')[0]).toMatchObject({ winnerId: '', reason: 'SIMULTANEOUS' });
    expect([h.player('A').roundsWon, h.player('B').roundsWon]).toEqual([0, 0]);
    h.until('COUNTDOWN');
  });

  it('gives the round to the earlier shot even if it arrives later', () => {
    const h = new Harness();
    h.armed();
    h.aim('B', HEAD);
    kill(h, 'A');
    h.advance(30);
    h.fire('B', HEAD, 90);
    h.advance(200);
    expect(h.of('ROUND_RESULT')[0]).toMatchObject({ winnerId: 'B', reason: 'KILL' });
  });

  it('rejects a shot fired after death', () => {
    const h = new Harness();
    h.armed();
    h.aim('B', HEAD);
    kill(h, 'A');
    h.advance(60);
    h.fire('B', HEAD);
    expect(h.of('ACTION_REJECTED').at(-1)!.reason).toBe('dead');
  });

  it('decides by health at the time limit and draws when equal', () => {
    const h = new Harness();
    h.armed();
    h.aim('A', TORSO);
    h.fire('A', TORSO);
    h.until('ROUND_END');
    expect(h.of('ROUND_RESULT')[0]).toMatchObject({ winnerId: 'A', reason: 'TIME_LIMIT' });
    h.until('DRAW');
    h.until('ROUND_END');
    expect(h.of('ROUND_RESULT')[1]).toMatchObject({ winnerId: '', reason: 'TIME_LIMIT' });
  });

  it('ends an abandoned match after consecutive undecided rounds', () => {
    const h = new Harness();
    h.start();
    h.until('MATCH_END', 300_000);
    expect(h.of('ROUND_RESULT')).toHaveLength(3);
    expect(h.engine.snapshot().matchWinnerId).toBe('');
  });

  it('is won by the first to three rounds, and can be rematched', () => {
    const h = new Harness();
    h.start();
    for (let i = 0; i < 3; i++) {
      h.until('COUNTDOWN');
      h.draw('B');
      h.advance(5300);
    }
    expect(h.engine.phase).toBe('MATCH_END');
    expect(h.engine.snapshot().matchWinnerId).toBe('A');
    h.send('A', { type: 'REMATCH_REQUEST' });
    expect(h.engine.phase).toBe('MATCH_END');
    h.send('B', { type: 'REMATCH_REQUEST' });
    expect(h.engine.phase).toBe('LOADING');
    expect(h.player('A').roundsWon).toBe(0);
  });

  it('forfeits when a player leaves and holds the countdown while one is offline', () => {
    const h = new Harness();
    h.start();
    h.engine.setConnected('B', false, h.now);
    h.advance(10_000);
    expect(h.engine.phase).toBe('COUNTDOWN');
    h.draw('A');
    expect(h.of('FALSE_START')).toHaveLength(0);
    h.engine.setConnected('B', true, h.now);
    h.until('DRAW');
    h.engine.removePlayer('B', h.now);
    expect(h.engine.phase).toBe('MATCH_END');
    expect(h.engine.snapshot()).toMatchObject({ matchWinnerId: 'A', roundReason: 'FORFEIT' });
  });
});

describe('dismemberment', () => {
  const shoot = (h: Harness, id: 'A' | 'B', aim: { yaw: number; pitch: number }) => {
    h.aim(id, aim);
    h.fire(id, aim);
  };

  it('disarms a duelist who loses the gun arm', () => {
    const h = new Harness();
    h.armed();
    shoot(h, 'A', GUN_ARM);
    expect(h.of('SHOT')[0]!.hit).toMatchObject({ zone: 'gunArm', severed: 'gunArm', health: 65 });
    expect(h.player('B').fighter).toMatchObject({ weaponState: 'DISARMED', lostGunArm: true });
    h.advance(100);
    h.fire('B', TORSO);
    h.send('B', { type: 'RELOAD_REQUEST', seq: ++h.seq.B });
    expect(h.of('SHOT')).toHaveLength(1);
    expect(h.of('ACTION_REJECTED').map((e) => e.reason)).toEqual(['disarmed', 'reload']);
    h.until('COUNTDOWN');
    expect(h.player('B').fighter).toMatchObject({ weaponState: 'HOLSTERED', lostGunArm: false });
  });

  it('prevents a draw when the arm is lost before the gun leaves the holster', () => {
    const h = new Harness();
    h.start();
    h.until('DRAW');
    h.draw('A');
    h.advance(700);
    shoot(h, 'A', anglesTo(DUSTFALL, -0.32, 1.0));
    h.draw('B');
    expect(h.player('B').fighter.weaponState).toBe('DISARMED');
    expect(h.of('DRAW')).toHaveLength(1);
  });

  it('accepts a shot that left before the arm was lost', () => {
    const h = new Harness();
    h.armed();
    h.aim('B', HEAD);
    shoot(h, 'A', GUN_ARM);
    h.advance(50);
    h.fire('B', HEAD, 60);
    expect(h.of('SHOT')).toHaveLength(2);
    expect(h.player('B').fighter.weaponState).toBe('DISARMED');
    h.advance(200);
    expect(h.of('ROUND_RESULT')[0]).toMatchObject({ winnerId: 'B', reason: 'KILL' });
  });

  it('slows the reload without the other arm', () => {
    const h = new Harness();
    h.armed();
    h.aim('B', MISS);
    h.fire('B', MISS);
    shoot(h, 'A', OFF_ARM);
    expect(h.player('B').fighter).toMatchObject({ lostOffArm: true, weaponState: 'READY' });
    h.advance(600);
    h.send('B', { type: 'RELOAD_REQUEST', seq: ++h.seq.B });
    const f = h.player('B').fighter;
    expect(f.reloadEndsAt - h.now).toBeCloseTo(WEAPONS.classic.reloadTime * DEFAULT_RULES.oneArmedReload, 0);
  });

  it('takes legs and head off only with the lethal shot', () => {
    const h = new Harness();
    h.armed();
    shoot(h, 'A', LEG);
    expect(h.of('SHOT')[0]!.hit!.severed).toBeNull();
    h.advance(600);
    shoot(h, 'A', HEAD);
    expect(h.of('SHOT')[1]!.hit!.severed).toBe('head');
  });

  it('decides by health when both are disarmed', () => {
    const h = new Harness();
    h.armed();
    h.aim('B', GUN_ARM);
    h.aim('A', LEG);
    h.fire('A', LEG);
    h.advance(4000);
    shoot(h, 'A', GUN_ARM);
    h.fire('B', GUN_ARM);
    h.advance(300);
    expect(h.of('ROUND_RESULT')[0]).toMatchObject({ winnerId: 'A', reason: 'DISARMED' });
  });
});

describe('finishers', () => {
  const toMatchPoint = (h: Harness) => {
    h.start();
    for (let i = 0; i < 2; i++) {
      h.until('COUNTDOWN');
      h.draw('B');
      h.advance(200);
    }
    h.until('DRAW');
    h.draw('A');
    h.draw('B');
    h.advance(700);
  };
  const killByTorso = (h: Harness) => {
    h.aim('A', TORSO);
    h.fire('A', TORSO);
    h.advance(700);
    h.fire('A', TORSO);
    h.advance(200);
  };

  it('opens for the winner of the match and ends it after the execution', () => {
    const h = new Harness();
    toMatchPoint(h);
    killByTorso(h);
    expect(h.engine.phase).toBe('FINISHER');
    h.send('B', { type: 'FINISH_REQUEST' });
    expect(h.engine.phase).toBe('FINISHER');
    h.send('A', { type: 'FINISH_REQUEST' });
    expect(h.of('EXECUTION')[0]).toMatchObject({ playerId: 'A', targetId: 'B', finisher: 'pointblank' });
    h.until('MATCH_END');
    expect(h.engine.snapshot().matchWinnerId).toBe('A');
    expect(h.player('A').stats.finishers).toBe(1);
    expect(h.of('ROUND_RESULT')).toHaveLength(3);
  });

  it('ends normally when the winner does nothing', () => {
    const h = new Harness();
    toMatchPoint(h);
    killByTorso(h);
    h.until('MATCH_END');
    expect(h.of('EXECUTION')).toHaveLength(0);
    expect(h.engine.snapshot().matchWinnerId).toBe('A');
  });

  it('does not open without a head to aim at, or before the last round', () => {
    const h = new Harness();
    toMatchPoint(h);
    h.aim('A', HEAD);
    h.fire('A', HEAD);
    h.advance(200);
    expect(h.engine.phase).toBe('ROUND_END');
    const first = new Harness();
    first.armed();
    killByTorso(first);
    expect(first.engine.phase).toBe('ROUND_END');
  });

  it('can be used on a disarmed opponent, after their shots in flight', () => {
    const h = new Harness();
    h.armed();
    h.send('A', { type: 'FINISH_REQUEST' });
    h.aim('A', GUN_ARM);
    h.fire('A', GUN_ARM);
    h.send('A', { type: 'FINISH_REQUEST' });
    expect(h.of('EXECUTION')).toHaveLength(0);
    h.advance(600);
    h.send('A', { type: 'FINISH_REQUEST' });
    expect(h.engine.phase).toBe('EXECUTION');
    h.until('ROUND_END');
    expect(h.of('ROUND_RESULT')[0]).toMatchObject({ winnerId: 'A', reason: 'KILL' });
  });

  it('forfeits when the loser leaves in the middle of it', () => {
    const h = new Harness();
    toMatchPoint(h);
    killByTorso(h);
    h.engine.removePlayer('B', h.now);
    expect(h.engine.snapshot()).toMatchObject({ phase: 'MATCH_END', matchWinnerId: 'A' });
  });
});

describe('bot', () => {
  it.each(['novice', 'gunslinger', 'legendary'] as const)('%s plays a whole match', (level) => {
    const engine = new MatchEngine({ seed: 3 });
    let now = 0;
    engine.addPlayer({ id: 'A', name: 'A', character: 'cowboy', weapon: 'classic', isBot: true }, now);
    engine.addPlayer({ id: 'B', name: 'B', character: 'cowgirl', weapon: 'classic', isBot: true }, now);
    const a = new BotBrain(engine, 'A', BOTS[level], 1);
    const b = new BotBrain(engine, 'B', BOTS[level], 2);
    const events: GameEvent[] = [];
    while (engine.phase !== 'MATCH_END' && now < 400_000) {
      now += 16;
      if (engine.phase === 'LOADING') engine.handle('A', { type: 'LOADED' }, { now });
      a.tick(now);
      b.tick(now);
      engine.tick(now);
      events.push(...engine.drainEvents());
    }
    expect(engine.snapshot().matchWinnerId).not.toBe('');
    expect(events.some((e) => e.type === 'FALSE_START')).toBe(false);
  });
});

describe('starting aim', () => {
  const chest = anglesTo(DUSTFALL, 0, 1.16);

  it('is always off the opponent, at one distance, in any of the four corners', () => {
    const corners = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const aim = startingAim(DUSTFALL, DEFAULT_RULES, Math.random);
      const [yaw, pitch] = [aim.yaw - chest.yaw, aim.pitch - chest.pitch];
      expect(Math.hypot(yaw, pitch)).toBeCloseTo(DEFAULT_RULES.aim.startDistance, 5);
      expect(castShot(DUSTFALL, aim.yaw, aim.pitch).zone).toBeNull();
      corners.add(`${yaw > 0}/${pitch > 0}`);
    }
    expect(corners.size).toBe(4);
  });

  it('is the same for both players', () => {
    for (let seed = 1; seed < 20; seed++) {
      const h = new Harness(STILL, 'classic', seed);
      h.start();
      const [a, b] = h.engine.players;
      expect(a!.fighter.yaw).toBe(b!.fighter.yaw);
      expect(a!.fighter.pitch).toBe(b!.fighter.pitch);
    }
  });
});
