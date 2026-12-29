import {
  AMMO_TYPES,
  type AmmoType,
  type BotLevel,
  type BodyPart,
  CHARACTER_IDS,
  type CharacterId,
  type Cosmetics,
  type GunId,
  type HitZone,
  type Impact,
  type KillTool,
  type LootItem,
  type OutlawEvent,
  type OutlawMatchSettings,
  type OutlawPhase,
  type OutlawPlayer,
  type OutlawSnapshot,
  type OutlawTeam,
  type OutlawZone,
  type Point,
} from '@dead-noon/shared-types';
import { DEFAULT_COSMETICS } from '../cosmetics.ts';
import { createRng, type Rng } from '../rng.ts';
import {
  ACT,
  type Actor,
  addReserve,
  type Command,
  createActor,
  equip,
  eyePoint,
  firedLeft,
  gunIn,
  heldGun,
  isTwin,
  poseOf,
  raiseGun,
  recoilOf,
  reserveOf,
  roundsIn,
  setGun,
  shotDirection,
  spreadOf,
  stepActor,
} from './actor.ts';
import { type BodyAt, castBody } from './body.ts';
import { BOT_NAMES, OutlawBot } from './bot.ts';
import { DynamiteSystem } from './dynamite.ts';
import { GUNS, pelletDamage, STARTER } from './guns.ts';
import { findTarget } from './interaction.ts';
import { type LootDemand, LootSystem } from './loot.ts';
import { createWorld, outlawMap } from './maps.ts';
import { defaultSettings, OUTLAW_MODE_RULES, type OutlawMode, rankOutlaws } from './modes.ts';
import type { OutlawMap } from './plan.ts';
import { OUTLAW_MAX_PLAYERS, OUTLAW_RULES, type OutlawRules } from './rules.ts';
import type { World } from './world.ts';

const BULLET_RANGE = 160;

interface Player {
  id: string;
  name: string;
  character: CharacterId;
  cosmetics: Cosmetics;
  ready: boolean;
  connected: boolean;
  pingMs: number;
  team: OutlawTeam;
  kills: number;
  deaths: number;
  roundKills: number;
  roundDeaths: number;
  roundsWon: number;
  actor: Actor;
  alive: boolean;
  respawnAt: number;
  shieldUntil: number;
  /** Last command applied, for the reconciliation of the client. */
  lastSeq: number;
  queue: { command: Command; viewTime: number }[];
  /** Ticks that this player may still simulate: one per tick of the server, with a small reserve. */
  credit: number;
  history: (BodyAt & { t: number })[];
  /** Gun to be born with. */
  loadout: GunId;
  bot: OutlawBot | null;
}

export interface OutlawEngineOptions {
  seed: number;
  settings?: OutlawMatchSettings;
  rules?: OutlawRules;
  /** Finer than what a host can choose, for tests and simulations. */
  limits?: { timeLimitMs?: number; killLimit?: number };
}

const MIN_PLAYERS = 2;
type Hit = { zone: OutlawZone; part: HitZone };

/** Runs a whole Outlaw room. Like the duel engine, it knows no network, clock or rendering. */
export class OutlawEngine {
  readonly rules: OutlawRules;
  settings: OutlawMatchSettings;
  map!: OutlawMap;
  world!: World;
  loot!: LootSystem;
  dynamite!: DynamiteSystem;
  phase: OutlawPhase = 'LOBBY';
  phaseEndsAt = 0;
  round = 1;
  winnerId = '';
  winnerTeam: OutlawTeam = 0;
  teamKills: [number, number] = [0, 0];
  teamRounds: [number, number] = [0, 0];
  readonly #limits: NonNullable<OutlawEngineOptions['limits']>;
  #players = new Map<string, Player>();
  #events: OutlawEvent[] = [];
  #recentDeaths: { at: Point; t: number }[] = [];
  #spawnUsed = new Map<number, number>();
  #rng: Rng;
  #now = 0;
  #nextBot = 0;

  constructor(options: OutlawEngineOptions) {
    this.rules = options.rules ?? OUTLAW_RULES;
    this.settings = options.settings ?? defaultSettings();
    this.#limits = options.limits ?? {};
    this.#rng = createRng(options.seed);
    this.#layOut();
  }

  /** Goes to the town of the settings. */
  #layOut(): void {
    this.map = outlawMap(this.settings.map);
    this.world = createWorld(this.map);
    this.loot = new LootSystem(this.map.loot, this.rules, this.#rng);
    this.dynamite = new DynamiteSystem(this.world, this.rules);
  }

  get mode(): OutlawMode {
    return OUTLAW_MODE_RULES[this.settings.mode];
  }

  /** The one who has been here for longest decides what is played. */
  get hostId(): string {
    return this.#people().find((p) => p.connected)?.id ?? this.#people()[0]?.id ?? '';
  }

  #people = () => [...this.#players.values()].filter((p) => !p.bot);

  changeSettings(id: string, settings: OutlawMatchSettings): void {
    if (this.phase !== 'LOBBY' || id !== this.hostId) return;
    const before = this.settings;
    this.settings = settings;
    if (settings.map !== before.map) this.#layOut();
    if (settings.mode !== before.mode) {
      for (const p of this.#players.values()) p.team = 0;
      if (this.mode.teams) for (const p of this.#players.values()) p.team = this.#smallerTeam();
    }
    // Nobody is ready for something they have not seen.
    for (const p of this.#players.values()) p.ready = p.bot !== null;
  }

  chooseTeam(id: string, team: 1 | 2): void {
    const p = this.#players.get(id);
    if (p && this.phase === 'LOBBY' && this.mode.teams && !p.ready) p.team = team;
  }

  #members = (team: OutlawTeam) => [...this.#players.values()].filter((p) => p.team === team);
  #smallerTeam(): OutlawTeam {
    return this.#members(2).length < this.#members(1).length ? 2 : 1;
  }

  // ---------------------------------------------------------------- people

  /** Only the host brings in and sends away players that the server moves, and only before a match. */
  addBot(by: string, level: BotLevel, now: number): void {
    if (this.phase !== 'LOBBY' || by !== this.hostId || this.#players.size >= OUTLAW_MAX_PLAYERS) return;
    this.#nextBot += 1;
    const id = `bot-${this.#nextBot}`;
    const taken = new Set([...this.#players.values()].map((p) => p.name));
    const names = BOT_NAMES.filter((n) => !taken.has(n));
    const name = names[Math.floor(this.#rng() * names.length)] ?? id;
    // Nobody looks like somebody else: there are more characters than places.
    const worn = new Set([...this.#players.values()].map((p) => p.character));
    const free = CHARACTER_IDS.filter((c) => !worn.has(c));
    const character = free[Math.floor(this.#rng() * free.length)]!;
    this.addPlayer({ id, name, character }, now);
    const bot = this.#players.get(id)!;
    bot.bot = new OutlawBot(level, this.#rng);
    bot.ready = true;
  }

  removeBot(by: string, id: string, now: number): void {
    if (this.phase === 'LOBBY' && by === this.hostId && this.#players.get(id)?.bot)
      this.removePlayer(id, now);
  }

  /** Taken to the next life, or used at once by who has not started to fight. */
  chooseGun(id: string, gun: GunId): void {
    const p = this.#players.get(id);
    if (!p) return;
    p.loadout = gun;
    if (p.alive && this.phase === 'COUNTDOWN') equip(p.actor, gun, this.rules);
  }

  addPlayer(
    p: { id: string; name: string; character: CharacterId; cosmetics?: Cosmetics | undefined },
    now: number,
  ): void {
    this.#now = now;
    // People have priority over bots.
    if (this.#players.size >= OUTLAW_MAX_PLAYERS) {
      const bot = [...this.#players.values()].findLast((x) => x.bot);
      if (bot) this.removePlayer(bot.id, now);
    }
    const player: Player = {
      ...p,
      cosmetics: p.cosmetics ?? DEFAULT_COSMETICS,
      ready: false,
      connected: true,
      pingMs: 0,
      team: this.mode.teams ? this.#smallerTeam() : 0,
      kills: 0,
      deaths: 0,
      roundKills: 0,
      roundDeaths: 0,
      roundsWon: 0,
      actor: createActor(this.rules, 0, 0, 0, 0),
      alive: false,
      respawnAt: 0,
      shieldUntil: 0,
      lastSeq: 0,
      queue: [],
      credit: 0,
      history: [],
      loadout: STARTER,
      bot: null,
    };
    this.#players.set(p.id, player);
    // The town stays open: whoever arrives late joins the fight right away.
    if (this.phase === 'PLAYING' || this.phase === 'COUNTDOWN') this.#spawn(player, now);
  }

  removePlayer(id: string, now: number): void {
    this.#now = now;
    const player = this.#players.get(id);
    if (!player) return;
    if (player.alive && this.phase === 'PLAYING') this.#dropGuns(player);
    this.#players.delete(id);
    if (this.#enough() || this.phase === 'LOBBY' || this.phase === 'ENDED') return;
    if (this.phase === 'COUNTDOWN' && this.round === 1) this.#openLobby();
    else this.#endMatch(now);
  }

  #enough(): boolean {
    if (this.#players.size < MIN_PLAYERS) return false;
    return !this.mode.teams || (this.#members(1).length > 0 && this.#members(2).length > 0);
  }

  setConnected(id: string, connected: boolean): void {
    const p = this.#players.get(id);
    if (!p) return;
    p.connected = connected;
    p.queue = [];
    if (!connected) p.ready = false;
  }

  setPing(id: string, ms: number): void {
    const p = this.#players.get(id);
    if (p) p.pingMs = Math.min(9_999, Math.round(ms));
  }

  setReady(id: string, ready: boolean): void {
    const p = this.#players.get(id);
    if (p && this.phase === 'LOBBY') p.ready = ready;
  }

  selectCharacter(id: string, character: CharacterId): void {
    const p = this.#players.get(id);
    if (p && this.phase === 'LOBBY' && !p.ready) p.character = character;
  }

  // ---------------------------------------------------------------- input

  /** Stores commands until the next tick. Repeated, old and excessive ones are ignored. */
  enqueue(id: string, commands: readonly Command[], viewTime: number): void {
    const p = this.#players.get(id);
    if (!p) return;
    for (const command of commands) {
      const last = p.queue.at(-1)?.command.seq ?? p.lastSeq;
      if (command.seq > last) p.queue.push({ command, viewTime });
    }
    const excess = p.queue.length - this.rules.maxBacklog;
    if (excess > 0) p.queue.splice(0, excess);
  }

  // ---------------------------------------------------------------- time

  tick(now: number): void {
    this.#now = now;
    switch (this.phase) {
      case 'LOBBY':
        this.#tickLobby(now);
        break;
      case 'COUNTDOWN':
        this.#tickPlayers(now);
        if (now >= this.phaseEndsAt) {
          this.phase = 'PLAYING';
          this.phaseEndsAt = now + (this.#limits.timeLimitMs ?? this.settings.minutes * 60_000);
        }
        break;
      case 'PLAYING':
        this.#tickPlayers(now);
        for (const { at, owner } of this.dynamite.tick()) this.#explode(at, owner);
        this.loot.update(now, this.#demand());
        this.#tickRespawns(now);
        if (now >= this.phaseEndsAt || this.#best() >= this.#killLimit) this.#endRound(now);
        break;
      case 'ROUND_END':
        for (const p of this.#players.values()) this.#skipQueue(p);
        if (now >= this.phaseEndsAt) {
          this.round += 1;
          this.#beginRound(now);
        }
        break;
      case 'ENDED':
        if (now >= this.phaseEndsAt) this.#openLobby();
        break;
    }
  }

  #tickLobby(now: number): void {
    for (const p of this.#players.values()) this.#skipQueue(p);
    const players = [...this.#players.values()].filter((p) => p.connected);
    if (!this.#enough() || players.length < MIN_PLAYERS || !players.every((p) => p.ready)) return;
    // Bots do not play by themselves.
    if (players.every((p) => p.bot) && this.#people().length) return;
    this.round = 1;
    this.teamRounds = [0, 0];
    for (const p of this.#players.values()) p.kills = p.deaths = p.roundsWon = 0;
    this.#beginRound(now);
  }

  #beginRound(now: number): void {
    this.phase = 'COUNTDOWN';
    this.phaseEndsAt = now + this.rules.countdownMs;
    this.winnerId = '';
    this.winnerTeam = 0;
    this.teamKills = [0, 0];
    this.world.doors = 0;
    this.dynamite.clear();
    this.#recentDeaths = [];
    this.#spawnUsed.clear();
    for (const p of this.#players.values()) {
      p.roundKills = p.roundDeaths = 0;
      p.alive = false;
      p.actor.dynamite = this.rules.dynamite.start;
    }
    for (const p of this.#players.values()) this.#spawn(p, now);
    this.loot.reset(this.#demand());
  }

  #openLobby(): void {
    this.phase = 'LOBBY';
    this.phaseEndsAt = 0;
    this.loot.clear();
    this.dynamite.clear();
    for (const p of this.#players.values()) {
      p.ready = p.bot !== null;
      p.alive = false;
    }
  }

  get #killLimit(): number {
    return this.#limits.killLimit ?? this.settings.killLimit;
  }

  #best(): number {
    return this.mode.teams
      ? Math.max(...this.teamKills)
      : Math.max(0, ...[...this.#players.values()].map((p) => p.roundKills));
  }

  #endRound(now: number): void {
    this.dynamite.clear();
    const rest = this.settings.rounds - this.round;
    let lead: number;
    if (this.mode.teams) {
      const [a, b] = this.teamKills;
      this.winnerTeam = a === b ? 0 : a > b ? 1 : 2;
      this.winnerId = '';
      if (this.winnerTeam) this.teamRounds[this.winnerTeam - 1]! += 1;
      lead = Math.abs(this.teamRounds[0] - this.teamRounds[1]);
    } else {
      const [first, second] = [...this.#players.values()].sort(
        (a, b) => b.roundKills - a.roundKills || a.roundDeaths - b.roundDeaths,
      );
      const tied =
        second && first!.roundKills === second.roundKills && first!.roundDeaths === second.roundDeaths;
      this.winnerId = !first || tied ? '' : first.id;
      if (first && !tied) first.roundsWon += 1;
      const [x = 0, y = 0] = [...this.#players.values()].map((p) => p.roundsWon).sort((p, q) => q - p);
      lead = x - y;
    }
    // Over when nobody can catch up with the leader any more.
    if (rest <= 0 || lead > rest) return this.#endMatch(now);
    this.phase = 'ROUND_END';
    this.phaseEndsAt = now + this.rules.roundEndMs;
  }

  #endMatch(now: number): void {
    this.phase = 'ENDED';
    this.phaseEndsAt = now + this.rules.endedMs;
    this.dynamite.clear();
    this.winnerId = '';
    this.winnerTeam = 0;
    if (this.mode.teams) {
      const [a, b] = [this.#members(1).length, this.#members(2).length];
      // An abandoned town belongs to the gang that stayed.
      const score = !a || !b ? a - b : this.teamRounds[0] - this.teamRounds[1];
      this.winnerTeam = score === 0 ? 0 : score > 0 ? 1 : 2;
      return;
    }
    const [first, second] = rankOutlaws([...this.#players.values()], 'match');
    const tied =
      second &&
      first!.roundsWon === second.roundsWon &&
      first!.kills === second.kills &&
      first!.deaths === second.deaths;
    this.winnerId = !first || tied ? '' : first.id;
  }

  #demand(): LootDemand {
    const alive = [...this.#players.values()].filter((p) => p.alive);
    return {
      players: this.#players.size,
      positions: alive.map(({ actor: a }) => [a.x, a.y, a.z]),
      held: alive.flatMap(({ actor }) => [gunIn(actor, 0) ?? [], gunIn(actor, 1) ?? []].flat()),
    };
  }

  /** Forgets input that no longer applies, while still acknowledging it. */
  #skipQueue(p: Player): void {
    p.lastSeq = p.queue.at(-1)?.command.seq ?? p.lastSeq;
    p.queue.length = 0;
  }

  #tickPlayers(now: number): void {
    const { maxBacklog } = this.rules;
    if (this.phase === 'PLAYING') this.#moveBots(now);
    for (const p of this.#players.values()) {
      if (!p.alive) {
        this.#skipQueue(p);
        continue;
      }
      // One tick of life per tick of the server: sending faster does not make anyone faster.
      p.credit = Math.min(maxBacklog, p.credit + 1);
      while (p.alive && p.queue.length && p.credit >= 1) {
        const { command, viewTime } = p.queue.shift()!;
        p.credit -= 1;
        p.lastSeq = command.seq;
        this.#step(p, command, viewTime);
      }
      // A silent connection does not freeze in the air or keep a finger on the trigger.
      if (p.alive && !p.queue.length && p.credit >= maxBacklog) {
        p.credit -= 1;
        const { yaw, pitch } = p.actor;
        this.#step(p, { seq: p.lastSeq, buttons: 0, yaw, pitch }, now);
      }
    }
    for (const { alive, actor: a, history } of this.#players.values()) {
      if (alive) history.push({ t: now, x: a.x, y: a.y, z: a.z, yaw: a.yaw, eye: a.eye });
      while (history.length && history[0]!.t < now - this.rules.maxRewindMs - 100) history.shift();
    }
  }

  #moveBots(now: number): void {
    for (const p of this.#players.values()) {
      if (!p.bot || !p.alive) continue;
      const enemies = [...this.#players.values()].filter((o) => o.alive && this.mode.hostile(p, o));
      const command = p.bot.think({
        me: p.actor,
        enemies: enemies.map((o) => ({ id: o.id, actor: o.actor, shielded: o.shieldUntil > now })),
        items: this.loot.items,
        map: this.map,
        world: this.world,
        rules: this.rules,
      });
      p.queue.push({ command: { ...command, seq: p.lastSeq + 1 }, viewTime: now });
    }
  }

  #step(p: Player, command: Command, viewTime: number): void {
    // Before the signal everyone may look around but not leave.
    const waiting = this.phase === 'COUNTDOWN';
    const acts = stepActor(p.actor, waiting ? { ...command, buttons: 0 } : command, this.world, this.rules);
    if (acts & ACT.shot) this.#fire(p, viewTime);
    if (acts & ACT.interact) this.#interact(p);
    if (acts & ACT.drop) this.#dropHeld(p);
    if (acts & ACT.toss) {
      p.shieldUntil = 0;
      this.dynamite.toss(p.id, p.actor);
    }
  }

  // ---------------------------------------------------------------- combat

  /** Where a player was at a past instant, between two recorded ticks. */
  #bodyAt(p: Player, t: number): BodyAt {
    const { history: h, actor: a } = p;
    for (let i = h.length - 1; i > 0; i--) {
      const [from, to] = [h[i - 1]!, h[i]!];
      if (t < from.t) continue;
      const k = Math.min(1, Math.max(0, (t - from.t) / Math.max(1, to.t - from.t)));
      const mix = (key: 'x' | 'y' | 'z' | 'eye') => from[key] + (to[key] - from[key]) * k;
      return { x: mix('x'), y: mix('y'), z: mix('z'), eye: mix('eye'), yaw: to.yaw };
    }
    return h[0] ?? a;
  }

  #fire(p: Player, viewTime: number): void {
    const { actor: a } = p;
    const gun = heldGun(a);
    p.shieldUntil = 0;
    const from = eyePoint(a);
    const aim = shotDirection(a);
    const spread = spreadOf(a, this.rules);
    recoilOf(a);
    // The past that the shooter was looking at, no further than the measured delay allows.
    const allowed = Math.min(this.rules.maxRewindMs, p.pingMs + this.rules.interpolationMs + 40);
    const when = Math.min(this.#now, Math.max(viewTime, this.#now - allowed));
    const targets = [...this.#players.values()]
      .filter((t) => t.alive && this.mode.hostile(p, t))
      .map((player) => ({ player, body: this.#bodyAt(player, when) }));

    const impacts: Impact[] = [];
    const hits = new Map<Player, Hit & { damage: number; distance: number }>();
    for (let i = 0; i < gun.pellets; i++) {
      const d = scatter(aim, spread, this.#rng);
      const wall = this.world.raycast(from, d, BULLET_RANGE);
      let end = wall.distance;
      let hit: (Hit & { player: Player }) | null = null;
      for (const { player, body } of targets) {
        const found = castBody(from, d, body, end);
        if (!found) continue;
        end = found.distance;
        hit = { player, zone: found.zone, part: found.part };
      }
      impacts.push({
        at: [from[0] + d[0] * end, from[1] + d[1] * end, from[2] + d[2] * end],
        surface: hit ? 'body' : wall.surface,
      });
      if (!hit) continue;
      const before = hits.get(hit.player);
      hits.set(hit.player, {
        damage: (before?.damage ?? 0) + pelletDamage(gun, hit.zone, end),
        ...(before && ORDER.indexOf(before.zone) >= ORDER.indexOf(hit.zone)
          ? { zone: before.zone, part: before.part }
          : { zone: hit.zone, part: hit.part }),
        distance: end,
      });
    }
    this.#events.push({ type: 'SHOT', playerId: p.id, gun: gun.id, left: firedLeft(a), from, impacts });
    for (const [victim, { damage, zone, part, distance }] of hits) {
      const severed: BodyPart[] = part === 'torso' ? [] : [part];
      // A whole load of shot from close by does not leave anyone in one piece.
      if (gun.pellets > 1 && distance < 8 && damage > 70) severed.push(...this.#pieces(1));
      this.#hurt(p, victim, damage, { zone, tool: gun.id, severed, direction: aim }, p.actor);
    }
  }

  /** Random parts of the body, without repeating. */
  #pieces(count: number): BodyPart[] {
    const parts: BodyPart[] = ['head', 'gunArm', 'offArm', 'gunLeg', 'offLeg'];
    return Array.from({ length: count }, () => parts.splice(Math.floor(this.#rng() * parts.length), 1)[0]!);
  }

  #explode(at: Point, ownerId: string): void {
    this.#events.push({ type: 'BLAST', at });
    const owner = this.#players.get(ownerId);
    const [near, far] = this.rules.dynamite.range as [number, number];
    const from: Point = [at[0], at[1] + 0.25, at[2]];
    for (const victim of this.#players.values()) {
      const { actor: a } = victim;
      // One's own dynamite is as bad as anybody else's.
      if (!victim.alive || (owner && owner !== victim && !this.mode.hostile(owner, victim))) continue;
      const middle: Point = [a.x, a.y + a.eye * 0.6, a.z];
      const d: Point = [middle[0] - from[0], middle[1] - from[1], middle[2] - from[2]];
      const distance = Math.hypot(...d);
      if (distance >= far) continue;
      // Hiding behind something solid works if it hides everything.
      if (!this.world.sees(from, middle) && !this.world.sees(from, eyePoint(a))) continue;
      const k = Math.min(1, (far - distance) / (far - near));
      const n = Math.max(0.2, distance);
      this.#hurt(
        owner ?? victim,
        victim,
        this.rules.dynamite.damage * k,
        {
          zone: 'torso',
          tool: 'dynamite',
          severed: this.#pieces(k > 0.7 ? 4 : k > 0.45 ? 2 : 1),
          direction: [d[0] / n, 0.35, d[2] / n],
        },
        { x: at[0], z: at[2] },
      );
    }
  }

  #hurt(
    shooter: Player,
    victim: Player,
    raw: number,
    how: { zone: OutlawZone; tool: KillTool; severed: BodyPart[]; direction: Point },
    source: { x: number; z: number },
  ): void {
    if (this.phase !== 'PLAYING' || !victim.alive || victim.shieldUntil > this.#now) return;
    const damage = Math.min(victim.actor.health, Math.round(raw));
    if (damage <= 0) return;
    victim.actor.health -= damage;
    victim.actor.heal = 0;
    if (shooter !== victim) victim.bot?.hurt(source);
    const killed = victim.actor.health <= 0;
    if (shooter !== victim)
      this.#events.push({ type: 'HIT', to: shooter.id, zone: how.zone, damage, killed });
    this.#events.push({ type: 'HURT', to: victim.id, damage, x: source.x, z: source.z });
    if (!killed) return;
    victim.alive = false;
    victim.deaths += 1;
    victim.roundDeaths += 1;
    victim.respawnAt = this.#now + this.rules.respawnMs;
    victim.history.length = 0;
    // Someone who fired and died in the same instant still scores.
    if (shooter !== victim) {
      shooter.kills += 1;
      shooter.roundKills += 1;
      if (shooter.team) this.teamKills[shooter.team - 1]! += 1;
    }
    this.#recentDeaths.push({ at: [victim.actor.x, victim.actor.y, victim.actor.z], t: this.#now });
    this.#dropGuns(victim);
    this.#events.push({
      type: 'KILL',
      killerId: shooter.id,
      victimId: victim.id,
      gun: how.tool,
      headshot: how.zone === 'head',
      direction: how.direction,
      severed: [...new Set(how.severed)],
    });
  }

  // ---------------------------------------------------------------- items and doors

  /** Whatever was in the hands stays there, for anyone who wants a pair. */
  #dropGuns({ actor: a }: Player): void {
    this.#putDown(a, a.slot);
    for (const slot of [0, 1]) setGun(a, slot, null, 0);
  }

  #leave(a: Actor, gun: GunId, rounds: number, aside = 0): void {
    // On the floor below, even when dropped in the middle of a jump.
    const y = this.world.floor(a.x, a.z, 0.2, a.y + 0.1);
    this.loot.drop(gun, rounds, [a.x + aside, y, a.z], this.#now);
    this.#events.push({ type: 'NOISE', sound: 'drop', at: [a.x, y, a.z], radius: 18 });
  }

  #putDown(a: Actor, slot: number): void {
    const gun = gunIn(a, slot);
    if (!gun) return;
    const rounds = roundsIn(a, slot);
    const second = isTwin(a, slot) ? Math.floor(rounds / 2) : 0;
    this.#leave(a, gun, rounds - second);
    if (isTwin(a, slot)) this.#leave(a, gun, second, 0.3);
    setGun(a, slot, null, 0);
  }

  #dropHeld(p: Player): void {
    const { actor: a } = p;
    const other = a.slot ? 0 : 1;
    if (isTwin(a)) {
      // First the one in the other hand.
      const rounds = roundsIn(a, a.slot);
      this.#leave(a, heldGun(a).id, Math.floor(rounds / 2));
      setGun(a, a.slot, heldGun(a).id, Math.ceil(rounds / 2));
      return raiseGun(a);
    }
    if (!gunIn(a, other)) return void this.#events.push({ type: 'REFUSED', to: p.id, reason: 'last-gun' });
    this.#putDown(a, a.slot);
    a.slot = other;
    raiseGun(a);
  }

  #interact(p: Player): void {
    const { actor: a } = p;
    if (a.roll > 0 || a.vault > 0 || a.toss > 0) return;
    const target = findTarget(a, this.loot.items, this.map.doors, this.world, this.rules.reach);
    if (!target) return;
    if (target.kind === 'door') {
      if (!this.#toggle(target.door.id)) this.#events.push({ type: 'REFUSED', to: p.id, reason: 'blocked' });
      return;
    }
    const { item } = target;
    if (!this.#take(a, item)) {
      this.#events.push({ type: 'REFUSED', to: p.id, reason: 'full' });
      return;
    }
    // Removed in the same step that gives it, so two hands can never close on the same thing.
    this.loot.remove(item.id);
    a.heal = 0;
    this.#events.push(
      { type: 'PICKUP', to: p.id, kind: item.kind, item: item.type, amount: item.amount },
      { type: 'NOISE', sound: 'pickup', at: [item.x, item.y, item.z], radius: 14 },
    );
  }

  #take(a: Actor, item: LootItem): boolean {
    if (item.kind === 'bandage') {
      if (a.bandages >= this.rules.bandage.max) return false;
      a.bandages += 1;
      return true;
    }
    if (item.kind === 'ammo') return addReserve(a, item.type as AmmoType, item.amount, this.rules) > 0;
    const gun = GUNS[item.type as GunId];
    if (gunIn(a, gun.slot) === gun.id) {
      // A third one is only worth what is loaded in it.
      if (isTwin(a, gun.slot)) return addReserve(a, gun.ammo, item.amount, this.rules) > 0;
      setGun(a, gun.slot, gun.id, roundsIn(a, gun.slot) + item.amount, true);
      a.slot = gun.slot;
      raiseGun(a);
      return true;
    }
    this.#putDown(a, gun.slot);
    setGun(a, gun.slot, gun.id, item.amount);
    a.slot = gun.slot;
    raiseGun(a);
    return true;
  }

  #toggle(id: number): boolean {
    if (this.world.isOpen(id)) {
      const { radius } = this.rules.move;
      this.world.doors &= ~(1 << id);
      for (const { alive, actor: a } of this.#players.values()) {
        if (!alive || this.world.isFree(a.x, a.y + 0.05, a.z, radius * 0.95, 1)) continue;
        // Someone is standing in the way.
        this.world.doors |= 1 << id;
        return false;
      }
      return true;
    }
    this.world.doors |= 1 << id;
    return true;
  }

  // ---------------------------------------------------------------- respawn

  #tickRespawns(now: number): void {
    this.#recentDeaths = this.#recentDeaths.filter((d) => now - d.t < 12_000);
    for (const p of this.#players.values())
      if (!p.alive && p.connected && now >= p.respawnAt) this.#spawn(p, now);
  }

  #spawn(p: Player, now: number): void {
    const i = this.#chooseSpawn(p, now);
    const { at, yaw } = this.map.spawns[i]!;
    this.#spawnUsed.set(i, now);
    const { dynamite } = p.actor;
    if (p.bot) p.loadout = p.bot.reborn();
    p.actor = createActor(this.rules, at[0], at[1], at[2], yaw, p.loadout);
    p.actor.dynamite = dynamite;
    p.alive = true;
    p.queue.length = 0;
    p.credit = 0;
    p.history.length = 0;
    p.shieldUntil = now + this.rules.shieldMs;
  }

  /** Far from the living, out of their sight and away from where people have just died. */
  #chooseSpawn(p: Player, now: number): number {
    const others = [...this.#players.values()].filter((o) => o.alive && o !== p);
    const enemies = others.filter((o) => this.mode.hostile(p, o));
    const friends = others.filter((o) => !this.mode.hostile(p, o));
    const scored = this.map.spawns.map(({ at }, i) => {
      const flat = (q: Point) => Math.hypot(at[0] - q[0], at[2] - q[2]);
      const head: Point = [at[0], at[1] + 1.6, at[2]];
      let score = this.#rng() * 6;
      let closest = 45;
      for (const { actor: a } of enemies) {
        const d = flat([a.x, a.y, a.z]);
        closest = Math.min(closest, d);
        if (d < 60 && this.world.sees(eyePoint(a), head)) score -= 22;
      }
      score += closest;
      // A gang stays together, as far as the enemy allows.
      if (friends.length)
        score -= 0.5 * Math.min(60, ...friends.map(({ actor: a }) => flat([a.x, a.y, a.z])));
      for (const { at: death, t } of this.#recentDeaths) {
        if (flat(death) < 16) score -= 12 * (1 - (now - t) / 12_000);
      }
      if (now - (this.#spawnUsed.get(i) ?? -Infinity) < 6_000) score -= 20;
      return { i, score };
    });
    return scored.reduce((a, b) => (b.score > a.score ? b : a)).i;
  }

  // ---------------------------------------------------------------- output

  drainEvents(): OutlawEvent[] {
    return this.#events.splice(0);
  }

  /** Private state of a player: what only they may know. */
  self(id: string): { actor: Actor; lastSeq: number; respawnAt: number } | null {
    const p = this.#players.get(id);
    return p
      ? { actor: p.actor, lastSeq: p.lastSeq, respawnAt: p.alive ? 0 : Math.max(1, p.respawnAt) }
      : null;
  }

  snapshot(): OutlawSnapshot {
    return {
      phase: this.phase,
      phaseEndsAt: this.phaseEndsAt,
      settings: { ...this.settings, killLimit: this.#killLimit },
      hostId: this.hostId,
      round: this.round,
      winnerId: this.winnerId,
      winnerTeam: this.winnerTeam,
      teamKills: [...this.teamKills],
      teamRounds: [...this.teamRounds],
      time: this.#now,
      doors: this.world.doors,
      players: [...this.#players.values()].map((p): OutlawPlayer => {
        const a = p.actor;
        return {
          id: p.id,
          name: p.name,
          character: p.character,
          cosmetics: p.cosmetics,
          ready: p.ready,
          connected: p.connected,
          pingMs: p.pingMs,
          team: p.team,
          kills: p.kills,
          deaths: p.deaths,
          roundKills: p.roundKills,
          roundsWon: p.roundsWon,
          alive: p.alive,
          shielded: p.alive && p.shieldUntil > this.#now,
          x: a.x,
          y: a.y,
          z: a.z,
          yaw: a.yaw,
          pitch: a.pitch,
          eye: a.eye,
          gun: heldGun(a).id,
          loadout: p.loadout,
          bot: p.bot?.level ?? '',
          pose: poseOf(a),
        };
      }),
      items: this.loot.items.map(({ id, kind, type, x, y, z, amount, dropped }) => ({
        id,
        kind,
        type,
        x,
        y,
        z,
        amount,
        dropped,
      })),
      sticks: this.dynamite.sticks.map(({ id, x, y, z }) => ({ id, x, y, z })),
    };
  }

  /** Rounds that a player can still fire, for the balance simulation. */
  ammunition(id: string): number {
    const a = this.#players.get(id)?.actor;
    if (!a) return 0;
    const usable = new Set([gunIn(a, 0), gunIn(a, 1)].flatMap((g) => (g ? [GUNS[g].ammo] : [])));
    return (
      a.rounds0 +
      a.rounds1 +
      AMMO_TYPES.reduce((sum, type) => sum + (usable.has(type) ? reserveOf(a, type) : 0), 0)
    );
  }
}

const ORDER = ['leg', 'arm', 'torso', 'head'] as const;

/** Random direction inside a cone, denser towards its axis. */
function scatter(d: Point, spread: number, rng: Rng): Point {
  const r = Math.tan(spread) * Math.sqrt(rng()) * (0.6 + 0.4 * rng());
  const angle = rng() * Math.PI * 2;
  const flat = Math.hypot(d[0], d[2]) || 1e-6;
  // Right and up of the direction.
  const right: Point = [-d[2] / flat, 0, d[0] / flat];
  const up: Point = [-(d[0] / flat) * d[1], flat, -(d[2] / flat) * d[1]];
  const [x, y] = [Math.cos(angle) * r, Math.sin(angle) * r];
  const v: Point = [d[0] + right[0] * x + up[0] * y, d[1] + up[1] * y, d[2] + right[2] * x + up[2] * y];
  const length = Math.hypot(...v);
  return [v[0] / length, v[1] / length, v[2] / length];
}
