import type {
  ArenaId,
  BodyPart,
  CharacterId,
  Cosmetics,
  FinisherId,
  FighterState,
  GameEvent,
  GameMode,
  HitZone,
  Intent,
  MatchPhase,
  MatchSnapshot,
  PlayerSnapshot,
  PlayerStats,
  RoundReason,
  Slot,
  WeaponState,
  WeaponId,
} from '@dead-noon/shared-types';
import type { ArenaConfig } from './arena.ts';
import { ARENAS } from './arena.ts';
import { DEFAULT_COSMETICS } from './cosmetics.ts';
import {
  applyFire,
  checkFire,
  clampAim,
  createFighter,
  damageFor,
  effectiveAim,
  setSteady,
  settleWeapon,
  spreadAt,
  startDraw,
  startingAim,
  startReload,
} from './fighter.ts';
import { FINISHERS } from './finishers.ts';
import { castShot, toWorld } from './hitboxes.ts';
import { createRng, range, type Rng } from './rng.ts';
import { DEFAULT_RULES, type Rules } from './rules.ts';
import { PhaseMachine } from './stateMachine.ts';
import { WEAPONS } from './weapons.ts';

/** Network conditions measured by the server itself, never reported by the client. */
export interface ActionContext {
  now: number;
  oneWayMs?: number;
  jitterMs?: number;
}

export interface NewPlayer {
  id: string;
  name: string;
  character: CharacterId;
  weapon: WeaponId;
  cosmetics?: Cosmetics;
  isBot?: boolean;
}

interface Player extends PlayerSnapshot {
  /** Instant of the lethal shot received in this round, or null. */
  deadAt: number | null;
  lastActionAt: number;
  lastAimAt: number;
  lastTauntAt: number;
  skipIntro: boolean;
  headLost: boolean;
  disarmedAt: number | null;
  /** Kept to judge a shot that left just before the arm was lost. */
  stateBeforeDisarm: WeaponState;
}

export interface EngineOptions {
  seed: number;
  rules?: Rules;
  arena?: ArenaId;
  mode?: GameMode;
}

const emptyStats = (): PlayerStats => ({
  shots: 0,
  hits: 0,
  headshots: 0,
  finishers: 0,
  damage: 0,
  lastReaction: 0,
  bestReaction: 0,
  totalReaction: 0,
  reactions: 0,
});

/**
 * Complete rules of a match. It has no timers, network or rendering: callers feed it intents and
 * a clock. The online room and offline training run this same class.
 */
export class MatchEngine {
  readonly rules: Rules;
  readonly mode: GameMode;
  readonly players: Player[] = [];

  #arena: ArenaId;
  #finisher: FinisherId | '' = '';
  #machine = new PhaseMachine();
  #rng: Rng;
  #events: GameEvent[] = [];
  #phaseStartedAt = 0;
  #phaseEndsAt = 0;
  #round = 0;
  #drawAt = 0;
  #drawRevealed = false;
  #resolveAt = 0;
  #consecutiveDraws = 0;
  #roundWinnerId = '';
  #roundReason: RoundReason | '' = '';
  #matchWinnerId = '';

  constructor(options: EngineOptions) {
    this.rules = options.rules ?? DEFAULT_RULES;
    this.mode = options.mode ?? 'private';
    this.#arena = options.arena ?? 'dustfall';
    this.#rng = createRng(options.seed);
  }

  get arena(): ArenaConfig {
    return ARENAS[this.#arena];
  }

  set arenaId(id: ArenaId) {
    this.#arena = id;
  }

  get phase(): MatchPhase {
    return this.#machine.phase;
  }

  // ---------------------------------------------------------------- players

  addPlayer(input: NewPlayer, now: number): void {
    if (this.players.length >= 2) throw new Error('Match is full');
    if (this.#player(input.id)) throw new Error('Player already joined');
    const slot: Slot = this.players.some((p) => p.slot === 0) ? 1 : 0;
    this.players.push({
      ...input,
      cosmetics: { ...(input.cosmetics ?? DEFAULT_COSMETICS) },
      isBot: input.isBot ?? false,
      slot,
      ready: false,
      loaded: false,
      connected: true,
      wantsRematch: false,
      roundsWon: 0,
      pingMs: 0,
      lastSeq: 0,
      fighter: this.#newFighter(input.weapon),
      stats: emptyStats(),
      deadAt: null,
      lastActionAt: 0,
      lastAimAt: 0,
      lastTauntAt: -Infinity,
      skipIntro: false,
      headLost: false,
      disarmedAt: null,
      stateBeforeDisarm: 'HOLSTERED',
    });
    this.players.sort((a, b) => a.slot - b.slot);
    if (this.phase === 'MATCH_END') this.#resetScore();
    if (this.players.length === 2) {
      this.#enter('CHARACTER_SELECTION', now, this.#withStrangers ? this.rules.selectionLimitMs : 0);
    }
  }

  /** The player left for good. Leaving during a match forfeits it. */
  removePlayer(id: string, now: number): void {
    const index = this.players.findIndex((p) => p.id === id);
    if (index < 0) return;
    const inMatch = !['WAITING_FOR_PLAYERS', 'CHARACTER_SELECTION', 'MATCH_END'].includes(this.phase);
    const other = this.players[1 - index];
    this.players.splice(index, 1);
    if (inMatch) {
      this.#endMatch(other?.id ?? '', 'FORFEIT', now);
    } else if (this.phase === 'CHARACTER_SELECTION') {
      if (other) other.ready = false;
      this.#enter('WAITING_FOR_PLAYERS', now);
    }
  }

  /** Empties a finished match so that other duelists can take the street. */
  clear(now: number): void {
    this.players.length = 0;
    this.#resetScore();
    if (this.phase !== 'WAITING_FOR_PLAYERS') this.#enter('WAITING_FOR_PLAYERS', now);
  }

  setConnected(id: string, connected: boolean, now: number): void {
    const p = this.#player(id);
    if (!p || p.connected === connected) return;
    p.connected = connected;
    if (this.phase === 'COUNTDOWN') this.#beginCountdown(now);
  }

  setPing(id: string, pingMs: number): void {
    const p = this.#player(id);
    if (p) p.pingMs = Math.round(pingMs);
  }

  // ---------------------------------------------------------------- intents

  handle(id: string, intent: Intent, ctx: ActionContext): void {
    const p = this.#player(id);
    if (!p) return;
    if ('seq' in intent) {
      // Repeated or reordered actions are dropped, so nothing is ever applied twice.
      if (!Number.isSafeInteger(intent.seq) || intent.seq <= p.lastSeq) return;
      p.lastSeq = intent.seq;
    }
    const { now } = ctx;
    switch (intent.type) {
      case 'SELECT_CHARACTER':
        if (this.#inLobby() && !p.ready) p.character = intent.character;
        break;
      case 'SELECT_WEAPON':
        if (this.#inLobby() && !p.ready) p.weapon = intent.weapon;
        break;
      case 'SELECT_ARENA':
        // The host chooses, while nobody has committed to it yet.
        if (
          this.mode === 'private' &&
          this.#inLobby() &&
          p.slot === 0 &&
          !this.players.some((x) => x.ready)
        ) {
          this.#arena = intent.arena;
        }
        break;
      case 'FINISH_REQUEST':
        this.#finish(p, now);
        break;
      case 'PLAYER_READY':
        if (this.phase !== 'CHARACTER_SELECTION') break;
        p.ready = intent.ready;
        if (this.#both((x) => x.ready)) this.#beginLoading(now);
        break;
      case 'LOADED':
        if (this.phase !== 'LOADING') break;
        p.loaded = true;
        if (this.#both((x) => x.loaded)) this.#enter('INTRO', now, this.rules.introMs);
        break;
      case 'SKIP_INTRO':
        if (this.phase !== 'INTRO') break;
        p.skipIntro = true;
        if (this.#both((x) => x.skipIntro || x.isBot)) this.#nextRound(now);
        break;
      case 'DRAW_REQUEST':
        this.#draw(p, intent.seq, ctx);
        break;
      case 'AIM_UPDATE':
        if (this.#fighting()) this.#aim(p, intent.yaw, intent.pitch, now);
        break;
      case 'STEADY':
        if (this.#canAct(p)) {
          setSteady(p.fighter, WEAPONS[p.weapon], this.rules, intent.active, this.#when(p, ctx));
        }
        break;
      case 'FIRE_REQUEST':
        this.#fire(p, intent, ctx);
        break;
      case 'RELOAD_REQUEST':
        if (this.#canAct(p) && startReload(p.fighter, WEAPONS[p.weapon], this.rules, this.#when(p, ctx))) {
          this.#events.push({ type: 'RELOAD', playerId: p.id });
        } else {
          this.#reject(p, intent.seq, 'reload');
        }
        break;
      case 'TAUNT_REQUEST':
        if (!['INTRO', 'COUNTDOWN', 'ROUND_END', 'MATCH_END'].includes(this.phase)) break;
        if (p.deadAt !== null || now - p.lastTauntAt < this.rules.tauntCooldownMs) break;
        p.lastTauntAt = now;
        this.#events.push({ type: 'TAUNT', playerId: p.id });
        break;
      case 'REMATCH_REQUEST':
        if (this.phase !== 'MATCH_END' || this.players.length < 2 || this.#withStrangers) break;
        p.wantsRematch = true;
        if (this.#both((x) => x.wantsRematch || x.isBot)) this.#beginLoading(now);
        break;
    }
  }

  /**
   * Instant credited to an action: arrival minus measured one-way latency, bounded, and never
   * before the player's previous action. The client has no say in it.
   */
  #when(p: Player, ctx: ActionContext): number {
    const credit = Math.min(Math.max(ctx.oneWayMs ?? 0, 0), this.rules.maxCompensationMs);
    const at = Math.max(ctx.now - credit, p.lastActionAt);
    p.lastActionAt = at;
    return at;
  }

  #draw(p: Player, seq: number, ctx: ActionContext): void {
    if (this.phase === 'COUNTDOWN') {
      if (this.players.every((x) => x.connected) && this.#drawAt > 0) this.#falseStart(p, ctx.now);
      return;
    }
    if (!this.#canAct(p)) return this.#reject(p, seq, 'phase');
    let at = this.#when(p, ctx);
    if (at < this.#drawAt) {
      const tolerance = Math.min(ctx.jitterMs ?? 0, this.rules.maxJitterToleranceMs);
      if (at < this.#drawAt - tolerance && p.fighter.weaponState === 'HOLSTERED') {
        return this.#falseStart(p, ctx.now);
      }
      at = this.#drawAt;
    }
    if (!startDraw(p.fighter, WEAPONS[p.weapon], at)) return this.#reject(p, seq, 'drawn');
    const reaction = Math.round(at - this.#drawAt);
    const s = p.stats;
    s.lastReaction = reaction;
    s.bestReaction = s.reactions === 0 ? reaction : Math.min(s.bestReaction, reaction);
    s.totalReaction += reaction;
    s.reactions += 1;
    this.#events.push({ type: 'DRAW', playerId: p.id, at, reactionMs: reaction });
  }

  #falseStart(p: Player, now: number): void {
    this.#events.push({ type: 'FALSE_START', playerId: p.id });
    this.#endRound(this.#opponent(p)?.id ?? '', 'FALSE_START', now);
  }

  #aim(p: Player, yaw: number, pitch: number, now: number): void {
    const a = this.rules.aim;
    const target = clampAim(this.rules, yaw, pitch);
    const f = p.fighter;
    const dt = Math.min(1, Math.max(0, now - p.lastAimAt) / 1000);
    const limit = a.maxTurnRate * dt + a.turnSlack;
    const distance = Math.hypot(target.yaw - f.yaw, target.pitch - f.pitch);
    const k = distance > limit ? limit / distance : 1;
    f.yaw += (target.yaw - f.yaw) * k;
    f.pitch += (target.pitch - f.pitch) * k;
    p.lastAimAt = now;
  }

  #fire(p: Player, intent: Extract<Intent, { type: 'FIRE_REQUEST' }>, ctx: ActionContext): void {
    if (!this.#fighting()) return this.#reject(p, intent.seq, 'phase');
    const weapon = WEAPONS[p.weapon];
    const f = p.fighter;
    const at = this.#when(p, ctx);
    const disarmed = p.disarmedAt !== null;
    if (disarmed && at <= p.disarmedAt! + this.rules.simultaneousWindowMs)
      f.weaponState = p.stateBeforeDisarm;
    const check = checkFire(f, weapon, this.rules, at, ctx.now);
    if (disarmed) f.weaponState = 'DISARMED';
    if (!check.ok) return this.#reject(p, intent.seq, check.reason);
    // A dead duelist may only land a shot that left before, or together with, the lethal one.
    if (p.deadAt !== null && check.at > p.deadAt + this.rules.simultaneousWindowMs) {
      return this.#reject(p, intent.seq, 'dead');
    }
    this.#aim(p, intent.yaw, intent.pitch, ctx.now);

    const aim = effectiveAim(f, weapon, this.rules, check.at);
    const spread = spreadAt(f, weapon, this.rules, check.at) * Math.sqrt(this.#rng());
    const angle = this.#rng() * Math.PI * 2;
    applyFire(f, weapon, this.rules, check.at);
    if (disarmed) f.weaponState = 'DISARMED';
    if (this.phase === 'DRAW') this.#machine.transition('COMBAT');
    p.stats.shots += 1;

    const target = this.#opponent(p);
    const result = castShot(
      this.arena,
      aim.yaw + Math.cos(angle) * spread,
      aim.pitch + Math.sin(angle) * spread,
      target && {
        aiming: target.fighter.weaponState !== 'HOLSTERED',
        lostGunArm: target.fighter.lostGunArm,
        lostOffArm: target.fighter.lostOffArm,
      },
    );
    let hit = null;
    if (result.zone && target) {
      const damage = damageFor(result.zone, weapon, this.rules);
      target.fighter.health = Math.max(0, target.fighter.health - damage);
      const severed = this.#sever(target, result.zone, check.at);
      p.stats.hits += 1;
      p.stats.damage += damage;
      if (result.zone === 'head') p.stats.headshots += 1;
      hit = { targetId: target.id, zone: result.zone, damage, health: target.fighter.health, severed };
      if (target.fighter.health <= 0 && target.deadAt === null) {
        target.deadAt = check.at;
        if (!this.#resolveAt) this.#resolveAt = ctx.now + this.rules.resolutionDelayMs;
      }
    }
    this.#events.push({
      type: 'SHOT',
      playerId: p.id,
      seq: intent.seq,
      at: check.at,
      end: toWorld(this.arena, p.slot, result.point),
      hit,
    });
  }

  /** Arms come off at any hit and disarm; head and legs only with the lethal shot. */
  #sever(target: Player, zone: HitZone, at: number): BodyPart | null {
    const f = target.fighter;
    if (zone === 'torso') return null;
    if (zone === 'gunArm') {
      f.lostGunArm = true;
      target.disarmedAt = at;
      target.stateBeforeDisarm = f.weaponState;
      f.weaponState = 'DISARMED';
      f.steady = false;
      return zone;
    }
    if (zone === 'offArm') {
      f.lostOffArm = true;
      return zone;
    }
    if (f.health > 0) return null;
    if (zone === 'head') target.headLost = true;
    return zone;
  }

  /** Allowed to the winner of a decided match, or against a disarmed opponent during the fight. */
  #finish(p: Player, now: number): void {
    const target = this.#opponent(p);
    if (!target) return;
    if (this.phase === 'COMBAT') {
      const { rules } = this;
      settleWeapon(p.fighter, WEAPONS[p.weapon], rules, now);
      const disarmedFor = target.disarmedAt === null ? 0 : now - target.disarmedAt;
      // Waits for a last shot of the opponent that may still be travelling through the network.
      if (disarmedFor < rules.resolutionDelayMs + rules.maxCompensationMs) return;
      if (this.#resolveAt || p.fighter.weaponState !== 'READY' || p.fighter.ammo < 1) return;
      target.fighter.health = 0;
      target.deadAt = now;
      this.#roundWinnerId = p.id;
      this.#roundReason = 'KILL';
    } else if (this.phase !== 'FINISHER' || this.#roundWinnerId !== p.id) return;
    const finisher = p.cosmetics.finisher as FinisherId;
    this.#finisher = finisher in FINISHERS ? finisher : 'pointblank';
    p.stats.finishers += 1;
    this.#events.push({ type: 'EXECUTION', playerId: p.id, targetId: target.id, finisher: this.#finisher });
    this.#enter('EXECUTION', now, FINISHERS[this.#finisher].durationMs);
  }

  #reject(p: Player, seq: number, reason: string): void {
    this.#events.push({ type: 'ACTION_REJECTED', playerId: p.id, seq, reason });
  }

  // ---------------------------------------------------------------- clock

  tick(now: number): void {
    const elapsed = this.#phaseEndsAt > 0 && now >= this.#phaseEndsAt;
    const allConnected = this.players.every((p) => p.connected);
    switch (this.phase) {
      case 'CHARACTER_SELECTION':
        if (elapsed) this.#beginLoading(now);
        break;
      case 'LOADING':
        if (elapsed && this.#withStrangers) {
          const ready = this.players.filter((p) => p.loaded);
          this.#endMatch(ready.length === 1 ? ready[0]!.id : '', 'FORFEIT', now);
        } else if (elapsed) {
          for (const p of this.players) p.ready = false;
          this.#resetScore();
          this.#enter('CHARACTER_SELECTION', now);
        }
        break;
      case 'INTRO':
        if (elapsed && allConnected) this.#nextRound(now);
        break;
      case 'COUNTDOWN':
        if (!this.#drawAt) break;
        if (now >= this.#drawAt - this.rules.drawRevealLeadMs) this.#drawRevealed = true;
        if (now >= this.#drawAt) {
          this.#enter('DRAW', now, this.rules.roundLimitMs);
          for (const p of this.players) p.lastAimAt = now;
        }
        break;
      case 'DRAW':
      case 'COMBAT':
        for (const p of this.players) {
          // Kept behind the compensation window so a late but valid action still sees its own past.
          settleWeapon(p.fighter, WEAPONS[p.weapon], this.rules, now - this.rules.maxCompensationMs);
        }
        if (this.phase === 'DRAW' && this.players.some((p) => p.fighter.weaponState === 'READY')) {
          this.#machine.transition('COMBAT');
        }
        if (this.#resolveAt) {
          if (now >= this.#resolveAt) this.#resolveDeaths(now);
        } else if (this.players.length === 2 && this.players.every((p) => p.disarmedAt !== null)) {
          this.#resolveAt = now + this.rules.resolutionDelayMs;
        } else if (elapsed) {
          this.#resolveTimeLimit(now);
        }
        break;
      case 'FINISHER':
      case 'EXECUTION':
        if (elapsed) this.#endRound(this.#roundWinnerId, 'KILL', now);
        break;
      case 'ROUND_END':
        if (elapsed && allConnected) this.#afterRound(now);
        break;
      default:
        break;
    }
  }

  drainEvents(): GameEvent[] {
    const events = this.#events;
    this.#events = [];
    return events;
  }

  /** The hidden signal instant, for the authority only (used by the training bot). */
  get signalAt(): number {
    return this.#drawAt;
  }

  snapshot(): MatchSnapshot {
    return {
      phase: this.phase,
      phaseStartedAt: this.#phaseStartedAt,
      phaseEndsAt: this.#phaseEndsAt,
      round: this.#round,
      drawAt: this.#drawRevealed ? this.#drawAt : 0,
      roundWinnerId: this.#roundWinnerId,
      roundReason: this.#roundReason,
      matchWinnerId: this.#matchWinnerId,
      mode: this.mode,
      arena: this.#arena,
      roundsToWin: this.rules.roundsToWin,
      finisher: this.#finisher,
      players: this.players.map((p) => ({
        id: p.id,
        slot: p.slot,
        name: p.name,
        character: p.character,
        weapon: p.weapon,
        cosmetics: { ...p.cosmetics },
        isBot: p.isBot,
        ready: p.ready,
        loaded: p.loaded,
        connected: p.connected,
        wantsRematch: p.wantsRematch,
        roundsWon: p.roundsWon,
        pingMs: p.pingMs,
        lastSeq: p.lastSeq,
        fighter: { ...p.fighter },
        stats: { ...p.stats },
      })),
    };
  }

  // ---------------------------------------------------------------- flow

  #enter(phase: MatchPhase, now: number, duration = 0): void {
    this.#machine.transition(phase);
    this.#phaseStartedAt = now;
    this.#phaseEndsAt = duration > 0 ? now + duration : 0;
  }

  #beginLoading(now: number): void {
    this.#resetScore();
    for (const p of this.players) {
      p.loaded = p.isBot;
      p.wantsRematch = false;
      p.skipIntro = false;
      p.stats = emptyStats();
      p.fighter = this.#newFighter(p.weapon);
    }
    this.#enter('LOADING', now, this.rules.loadingTimeoutMs);
  }

  #resetScore(): void {
    this.#round = 0;
    this.#consecutiveDraws = 0;
    this.#roundWinnerId = '';
    this.#roundReason = '';
    this.#matchWinnerId = '';
    this.#finisher = '';
    this.#drawAt = 0;
    this.#drawRevealed = false;
    this.#resolveAt = 0;
    for (const p of this.players) {
      p.roundsWon = 0;
      p.deadAt = null;
      p.ready = false;
    }
  }

  #nextRound(now: number): void {
    this.#round += 1;
    this.#beginCountdown(now);
  }

  #beginCountdown(now: number): void {
    const start = startingAim(this.arena, this.rules, this.#rng);
    this.#roundWinnerId = '';
    this.#roundReason = '';
    this.#finisher = '';
    this.#resolveAt = 0;
    this.#drawRevealed = false;
    for (const p of this.players) {
      p.fighter = this.#newFighter(p.weapon, start);
      p.deadAt = null;
      p.headLost = false;
      p.disarmedAt = null;
      p.lastActionAt = 0;
    }
    const { countdownMs, suspenseMinMs, suspenseMaxMs } = this.rules;
    if (this.players.every((p) => p.connected)) {
      this.#enter('COUNTDOWN', now, countdownMs);
      this.#drawAt = now + countdownMs + range(this.#rng, suspenseMinMs, suspenseMaxMs);
    } else {
      // Held until the missing player comes back or their seat expires.
      this.#enter('COUNTDOWN', now);
      this.#drawAt = 0;
    }
  }

  #resolveDeaths(now: number): void {
    const [a, b] = this.players;
    if (!a || !b) return;
    if (a.deadAt !== null && b.deadAt !== null) {
      const gap = a.deadAt - b.deadAt;
      if (Math.abs(gap) <= this.rules.simultaneousWindowMs) {
        this.#endRound('', 'SIMULTANEOUS', now);
      } else {
        this.#endRound(gap < 0 ? b.id : a.id, 'KILL', now);
      }
      return;
    }
    if (a.deadAt === null && b.deadAt === null) {
      // Both lost their guns: whoever bled less wins.
      const diff = a.fighter.health - b.fighter.health;
      return this.#endRound(diff === 0 ? '' : diff > 0 ? a.id : b.id, 'DISARMED', now);
    }
    const [winner, loser] = a.deadAt !== null ? [b, a] : [a, b];
    const decisive = winner.roundsWon + 1 >= this.rules.roundsToWin;
    if (decisive && !loser.headLost && winner.disarmedAt === null) {
      this.#resolveAt = 0;
      this.#roundWinnerId = winner.id;
      this.#roundReason = 'KILL';
      return this.#enter('FINISHER', now, this.rules.finisherWindowMs);
    }
    this.#endRound(winner.id, 'KILL', now);
  }

  #resolveTimeLimit(now: number): void {
    const [a, b] = this.players;
    if (!a || !b) return;
    const diff = a.fighter.health - b.fighter.health;
    this.#endRound(diff === 0 ? '' : diff > 0 ? a.id : b.id, 'TIME_LIMIT', now);
  }

  #endRound(winnerId: string, reason: RoundReason, now: number): void {
    const winner = this.#player(winnerId);
    if (winner) {
      winner.roundsWon += 1;
      this.#consecutiveDraws = 0;
    } else {
      this.#consecutiveDraws += 1;
    }
    this.#roundWinnerId = winnerId;
    this.#roundReason = reason;
    this.#resolveAt = 0;
    this.#events.push({
      type: 'ROUND_RESULT',
      winnerId,
      loserId: winner ? (this.#opponent(winner)?.id ?? '') : '',
      reason,
    });
    this.#enter('ROUND_END', now, this.rules.roundEndMs);
  }

  #afterRound(now: number): void {
    const champion = this.players.find((p) => p.roundsWon >= this.rules.roundsToWin);
    if (champion) return this.#endMatch(champion.id, 'KILL', now);
    if (this.#consecutiveDraws >= this.rules.maxConsecutiveDraws) {
      const [a, b] = this.players;
      const diff = (a?.roundsWon ?? 0) - (b?.roundsWon ?? 0);
      const winner = diff === 0 ? undefined : diff > 0 ? a : b;
      return this.#endMatch(winner?.id ?? '', 'TIME_LIMIT', now);
    }
    this.#nextRound(now);
  }

  #endMatch(winnerId: string, reason: RoundReason, now: number): void {
    this.#matchWinnerId = winnerId;
    if (reason === 'FORFEIT') this.#roundReason = reason;
    for (const p of this.players) p.wantsRematch = false;
    this.#events.push({ type: 'MATCH_RESULT', winnerId, reason });
    this.#enter('MATCH_END', now);
  }

  // ---------------------------------------------------------------- helpers

  #newFighter(weapon: WeaponId, start = { yaw: 0, pitch: 0 }): FighterState {
    return createFighter(WEAPONS[weapon], this.rules, Math.floor(this.#rng() * 10_000), start);
  }

  #player(id: string) {
    return this.players.find((p) => p.id === id);
  }

  #opponent(p: Player) {
    return this.players.find((x) => x !== p);
  }

  #both(test: (p: Player) => boolean): boolean {
    return this.players.length === 2 && this.players.every(test);
  }

  get #withStrangers(): boolean {
    return this.mode !== 'private' && this.mode !== 'training';
  }

  #inLobby(): boolean {
    return this.phase === 'WAITING_FOR_PLAYERS' || this.phase === 'CHARACTER_SELECTION';
  }

  #fighting(): boolean {
    return this.phase === 'DRAW' || this.phase === 'COMBAT';
  }

  #canAct(p: Player): boolean {
    return this.#fighting() && p.deadAt === null;
  }
}
