import type { BotDifficulty, Intent } from '@dead-noon/shared-types';
import type { MatchEngine } from './engine.ts';
import { aimQualityAt, effectiveAim } from './fighter.ts';
import { anglesTo, duelDistance } from './hitboxes.ts';
import { createRng, gaussian, range, type Rng } from './rng.ts';
import { WEAPONS } from './weapons.ts';

export interface BotConfig {
  /** Mean and deviation of the reaction to the signal, in milliseconds. */
  reactionMs: number;
  reactionJitterMs: number;
  /** Half-size of the area around the aim point that the bot accepts, in metres at the target. */
  aimError: number;
  /** Instability below which the bot is willing to shoot. */
  patience: number;
  /** Chance, per shot, of losing composure and firing as soon as possible. */
  errorProbability: number;
  /** Extra pause between shots, in milliseconds. */
  shotIntervalMs: number;
  /** Fraction of the remaining aim distance covered per second. */
  aimSpeed: number;
  headshotChance: number;
  /** Chance of finishing a defeated or disarmed opponent instead of just shooting. */
  cruelty: number;
}

export const BOTS: Record<BotDifficulty, BotConfig> = {
  novice: {
    reactionMs: 520,
    reactionJitterMs: 110,
    aimError: 0.3,
    patience: 0.35,
    errorProbability: 0.4,
    shotIntervalMs: 650,
    aimSpeed: 3.6,
    headshotChance: 0.03,
    cruelty: 0.4,
  },
  gunslinger: {
    reactionMs: 330,
    reactionJitterMs: 60,
    aimError: 0.17,
    patience: 0.3,
    errorProbability: 0.2,
    shotIntervalMs: 260,
    aimSpeed: 6.5,
    headshotChance: 0.15,
    cruelty: 0.65,
  },
  legendary: {
    reactionMs: 225,
    reactionJitterMs: 28,
    aimError: 0.09,
    patience: 0.24,
    errorProbability: 0.06,
    shotIntervalMs: 70,
    aimSpeed: 11,
    headshotChance: 0.4,
    cruelty: 0.9,
  },
};

/**
 * Rule-based duelist. It only talks to the engine through player intents, so draw time, cooldown,
 * ammunition, sway and recoil constrain it exactly as they constrain a person.
 */
export class BotBrain {
  #rng: Rng;
  #seq = 0;
  #round = -1;
  #reactAt = 0;
  #nextShotAt = 0;
  #rushing = false;
  #lastTick = 0;
  #finishAt = 0;
  #cruel = false;
  #target = { x: 0, y: 1.2 };

  constructor(
    private readonly engine: MatchEngine,
    private readonly id: string,
    private readonly config: BotConfig,
    seed: number,
  ) {
    this.#rng = createRng(seed);
  }

  tick(now: number): void {
    const { engine, config } = this;
    const me = engine.players.find((p) => p.id === this.id);
    if (!me) return;
    const dt = Math.min(0.1, (now - this.#lastTick) / 1000);
    this.#lastTick = now;

    if (engine.phase === 'CHARACTER_SELECTION' && !me.ready) {
      this.#send({ type: 'PLAYER_READY', ready: true }, now);
    }
    const rival = engine.players.find((p) => p.id !== this.id);
    const canFinish = engine.phase === 'FINISHER' || (engine.phase === 'COMBAT' && rival?.disarmedAt != null);
    if (canFinish && me.deadAt === null) {
      if (!this.#finishAt) {
        this.#finishAt = now + range(this.#rng, 900, 1800);
        this.#cruel = this.#rng() < config.cruelty;
      }
      if (this.#cruel && now >= this.#finishAt) this.#send({ type: 'FINISH_REQUEST' }, now);
    } else this.#finishAt = 0;
    if (engine.phase !== 'DRAW' && engine.phase !== 'COMBAT') {
      this.#round = -1;
      return;
    }
    if (this.#round !== engine.snapshot().round) {
      this.#round = engine.snapshot().round;
      this.#reactAt =
        engine.signalAt + Math.max(150, config.reactionMs + gaussian(this.#rng) * config.reactionJitterMs);
      this.#nextShotAt = 0;
      this.#pickTarget();
    }
    if (now < this.#reactAt || me.deadAt !== null || me.disarmedAt !== null) return;
    if (me.fighter.weaponState === 'HOLSTERED') {
      this.#send({ type: 'DRAW_REQUEST', seq: ++this.#seq }, now);
      return;
    }

    const weapon = WEAPONS[me.weapon];
    const f = me.fighter;
    const goal = anglesTo(engine.arena, this.#target.x, this.#target.y);
    const actual = effectiveAim(f, weapon, engine.rules, now);
    // Chases the visible crosshair, as a person does, rather than reading the sway formula.
    const k = 1 - Math.exp(-config.aimSpeed * dt);
    const yaw = f.yaw + (goal.yaw - actual.yaw) * k;
    const pitch = f.pitch + (goal.pitch - actual.pitch) * k;
    this.#send({ type: 'AIM_UPDATE', seq: ++this.#seq, yaw, pitch }, now);

    if (f.weaponState !== 'READY') return;
    if (f.ammo === 0) {
      this.#send({ type: 'RELOAD_REQUEST', seq: ++this.#seq }, now);
      return;
    }
    if (now < Math.max(f.cooldownUntil, this.#nextShotAt)) return;
    const { instability } = aimQualityAt(f, weapon, engine.rules, now);
    const reach = duelDistance(engine.arena) + engine.arena.aimOrigin.back;
    const error = Math.hypot(goal.yaw - actual.yaw, goal.pitch - actual.pitch) * reach;
    const calm = instability < config.patience && error < config.aimError;
    const rushed = this.#rushing && error < config.aimError * 2.5;
    if (!calm && !rushed) return;
    this.#send({ type: 'FIRE_REQUEST', seq: ++this.#seq, yaw, pitch }, now);
    this.#nextShotAt = now + weapon.fireCooldown + config.shotIntervalMs * range(this.#rng, 0.6, 1.4);
    this.#pickTarget();
  }

  #pickTarget(): void {
    const { config } = this;
    this.#rushing = this.#rng() < config.errorProbability;
    const head = this.#rng() < config.headshotChance;
    this.#target = {
      x: gaussian(this.#rng) * config.aimError * 0.6,
      y: (head ? 1.67 : 1.2) + gaussian(this.#rng) * config.aimError * 0.6,
    };
  }

  #send(intent: Intent, now: number): void {
    this.engine.handle(this.id, intent, { now });
  }
}
