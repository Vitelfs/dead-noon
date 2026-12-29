import { schema, type SchemaType, t } from '@colyseus/schema';
import type { CrowdMember, MatchSnapshot } from '@dead-noon/shared-types';

/** Synchronized room state. Mirrors MatchSnapshot field by field, so clients can use it as one. */
const FighterSchema = schema(
  {
    health: t.uint8(),
    ammo: t.uint8(),
    weaponState: t.string(),
    readyAt: t.float64(),
    cooldownUntil: t.float64(),
    reloadEndsAt: t.float64(),
    yaw: t.float32(),
    pitch: t.float32(),
    aimAt: t.float64(),
    instability: t.float64(),
    recoil: t.float64(),
    steady: t.boolean(),
    breath: t.float64(),
    swaySeed: t.uint16(),
    lostGunArm: t.boolean(),
    lostOffArm: t.boolean(),
  },
  'Fighter',
);

const StatsSchema = schema(
  {
    shots: t.uint16(),
    hits: t.uint16(),
    headshots: t.uint16(),
    finishers: t.uint16(),
    damage: t.uint16(),
    lastReaction: t.uint16(),
    bestReaction: t.uint16(),
    totalReaction: t.uint32(),
    reactions: t.uint16(),
  },
  'Stats',
);

export const CosmeticsSchema = schema(
  {
    hat: t.string(),
    outfit: t.string(),
    face: t.string(),
    gun: t.string(),
    victory: t.string(),
    finisher: t.string(),
    title: t.string(),
  },
  'Cosmetics',
);

const CrowdMemberSchema = schema(
  {
    id: t.string(),
    name: t.string(),
    wins: t.uint16(),
    streak: t.uint16(),
    status: t.string(),
  },
  'CrowdMember',
);

const PlayerSchema = schema(
  {
    id: t.string(),
    slot: t.uint8(),
    name: t.string(),
    character: t.string(),
    weapon: t.string(),
    isBot: t.boolean(),
    ready: t.boolean(),
    loaded: t.boolean(),
    connected: t.boolean(),
    wantsRematch: t.boolean(),
    roundsWon: t.uint8(),
    pingMs: t.uint16(),
    lastSeq: t.uint32(),
    cosmetics: t.ref(CosmeticsSchema),
    fighter: t.ref(FighterSchema),
    stats: t.ref(StatsSchema),
  },
  'Player',
);

export const DuelState = schema(
  {
    phase: t.string(),
    phaseStartedAt: t.float64(),
    phaseEndsAt: t.float64(),
    round: t.uint8(),
    drawAt: t.float64(),
    roundWinnerId: t.string(),
    roundReason: t.string(),
    matchWinnerId: t.string(),
    mode: t.string(),
    arena: t.string(),
    roundsToWin: t.uint8(),
    finisher: t.string(),
    players: t.array(PlayerSchema),
    /** Everyone in a room with more than two people. */
    crowd: t.array(CrowdMemberSchema),
    crowdStarted: t.boolean(),
  },
  'DuelState',
);
export type DuelState = SchemaType<typeof DuelState>;

/** Copies the engine snapshot into the synchronized state; only changed fields go to the wire. */
export function syncState(state: DuelState, snapshot: MatchSnapshot): void {
  const { players, ...match } = snapshot;
  Object.assign(state, match);
  for (let i = state.players.length - 1; i >= 0; i--) {
    if (!players.some((p) => p.id === state.players[i]!.id)) state.players.splice(i, 1);
  }
  for (const p of players) {
    let target = state.players.find((x) => x.id === p.id);
    const { fighter, stats, cosmetics, ...fields } = p;
    if (!target) {
      target = new PlayerSchema();
      target.fighter = new FighterSchema();
      target.stats = new StatsSchema();
      target.cosmetics = new CosmeticsSchema();
      Object.assign(target.cosmetics, cosmetics);
      Object.assign(target, fields);
      Object.assign(target.fighter, fighter);
      Object.assign(target.stats, stats);
      state.players.push(target);
      continue;
    }
    Object.assign(target, fields);
    Object.assign(target.fighter, fighter);
    Object.assign(target.stats, stats);
  }
}

export function syncCrowd(state: DuelState, members: readonly CrowdMember[], started: boolean): void {
  state.crowdStarted = started;
  for (let i = state.crowd.length - 1; i >= 0; i--) {
    if (!members.some((m) => m.id === state.crowd[i]!.id)) state.crowd.splice(i, 1);
  }
  for (const m of members) {
    let target = state.crowd.find((x) => x.id === m.id);
    if (!target) {
      target = new CrowdMemberSchema();
      Object.assign(target, m);
      state.crowd.push(target);
    } else Object.assign(target, m);
  }
}
