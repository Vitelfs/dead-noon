export * from './outlaw.ts';

export const CHARACTER_IDS = [
  'cowboy',
  'cowgirl',
  'sheriff',
  'scout',
  'outlaw',
  'soldadera',
  'drifter',
  'widow',
  'gambler',
  'blacksmith',
  'bountyhunter',
  'undertaker',
] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];

export const WEAPON_IDS = [
  'classic',
  'quickdraw',
  'longbarrel',
  'doubleaction',
  'derringer',
  'handcannon',
] as const;
export type WeaponId = (typeof WEAPON_IDS)[number];

export const ARENA_IDS = ['dustfall', 'boothill', 'silvergulch'] as const;
export type ArenaId = (typeof ARENA_IDS)[number];

export const GAME_MODES = ['private', 'ranked', 'wanted', 'tournament', 'training'] as const;
export type GameMode = (typeof GAME_MODES)[number];

export const FINISHER_IDS = ['pointblank', 'butcher', 'overshoulder'] as const;
export type FinisherId = (typeof FINISHER_IDS)[number];

export const COSMETIC_SLOTS = ['hat', 'outfit', 'face', 'gun', 'victory', 'finisher', 'title'] as const;
export type CosmeticSlot = (typeof COSMETIC_SLOTS)[number];
/** Equipped item id of each slot. */
export type Cosmetics = Record<CosmeticSlot, string>;

export const MATCH_PHASES = [
  'WAITING_FOR_PLAYERS',
  'CHARACTER_SELECTION',
  'LOADING',
  'INTRO',
  'COUNTDOWN',
  'DRAW',
  'COMBAT',
  /** The match is decided and the winner may finish the kneeling loser. */
  'FINISHER',
  'EXECUTION',
  'ROUND_END',
  'MATCH_END',
] as const;
export type MatchPhase = (typeof MATCH_PHASES)[number];

export type WeaponState = 'HOLSTERED' | 'DRAWING' | 'READY' | 'RELOADING' | 'DISARMED';
export type HitZone = 'head' | 'torso' | 'gunArm' | 'offArm' | 'gunLeg' | 'offLeg';
/** Parts that a shot can tear off. */
export type BodyPart = Exclude<HitZone, 'torso'>;
export type RoundReason = 'KILL' | 'DISARMED' | 'FALSE_START' | 'TIME_LIMIT' | 'SIMULTANEOUS' | 'FORFEIT';
export type BotDifficulty = 'novice' | 'gunslinger' | 'legendary';
export type Slot = 0 | 1;

/** All competitive state of a duelist. Times are server milliseconds, angles are radians. */
export interface FighterState {
  health: number;
  ammo: number;
  weaponState: WeaponState;
  /** Instant at which the gun finishes leaving the holster. */
  readyAt: number;
  cooldownUntil: number;
  reloadEndsAt: number;
  /** Aim requested by the player, before sway and recoil. Positive yaw is right, positive pitch is up. */
  yaw: number;
  pitch: number;
  /** Instant to which instability, recoil and breath refer; they decay from here in closed form. */
  aimAt: number;
  instability: number;
  recoil: number;
  steady: boolean;
  /** Remaining milliseconds of held breath. */
  breath: number;
  swaySeed: number;
  /** Without the gun arm a duelist cannot shoot; without the other one, reloading is slower. */
  lostGunArm: boolean;
  lostOffArm: boolean;
}

export interface PlayerStats {
  shots: number;
  hits: number;
  headshots: number;
  finishers: number;
  damage: number;
  /** Milliseconds, 0 when there is no sample. */
  lastReaction: number;
  bestReaction: number;
  totalReaction: number;
  reactions: number;
}

export interface PlayerSnapshot {
  id: string;
  slot: Slot;
  name: string;
  character: CharacterId;
  weapon: WeaponId;
  cosmetics: Cosmetics;
  isBot: boolean;
  ready: boolean;
  loaded: boolean;
  connected: boolean;
  wantsRematch: boolean;
  roundsWon: number;
  pingMs: number;
  /** Last action sequence processed by the authority; drives client reconciliation. */
  lastSeq: number;
  fighter: FighterState;
  stats: PlayerStats;
}

export interface MatchSnapshot {
  phase: MatchPhase;
  phaseStartedAt: number;
  /** 0 when the phase has no scheduled end. */
  phaseEndsAt: number;
  round: number;
  /** 0 until revealed, shortly before the signal, so that clients cannot read it early. */
  drawAt: number;
  roundWinnerId: string;
  roundReason: RoundReason | '';
  matchWinnerId: string;
  mode: GameMode;
  arena: ArenaId;
  roundsToWin: number;
  /** Finisher being performed by the round winner, or empty. */
  finisher: FinisherId | '';
  players: PlayerSnapshot[];
}

export type Intent =
  | { type: 'SELECT_CHARACTER'; character: CharacterId }
  | { type: 'SELECT_WEAPON'; weapon: WeaponId }
  | { type: 'SELECT_ARENA'; arena: ArenaId }
  | { type: 'PLAYER_READY'; ready: boolean }
  | { type: 'LOADED' }
  | { type: 'SKIP_INTRO' }
  | { type: 'DRAW_REQUEST'; seq: number }
  | { type: 'AIM_UPDATE'; seq: number; yaw: number; pitch: number }
  | { type: 'STEADY'; seq: number; active: boolean }
  | { type: 'FIRE_REQUEST'; seq: number; yaw: number; pitch: number }
  | { type: 'RELOAD_REQUEST'; seq: number }
  | { type: 'FINISH_REQUEST' }
  | { type: 'TAUNT_REQUEST' }
  | { type: 'REMATCH_REQUEST' };
export type IntentType = Intent['type'];

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface ShotHit {
  targetId: string;
  zone: HitZone;
  damage: number;
  health: number;
  /** Part torn off by this shot, if any. */
  severed: BodyPart | null;
}

/** A match as a room shows it: some rooms also have a crowd. */
export interface RoomSnapshot extends MatchSnapshot {
  crowd?: CrowdMember[];
  crowdStarted?: boolean;
}

/** Someone in a crowd room, fighting or watching. */
export interface CrowdMember {
  id: string;
  name: string;
  wins: number;
  streak: number;
  status: 'fighting' | 'waiting' | 'eliminated' | 'champion';
}

export type GameEvent =
  | { type: 'DRAW'; playerId: string; at: number; reactionMs: number }
  | { type: 'FALSE_START'; playerId: string }
  | { type: 'SHOT'; playerId: string; seq: number; at: number; end: Vec3; hit: ShotHit | null }
  | { type: 'RELOAD'; playerId: string }
  | { type: 'EXECUTION'; playerId: string; targetId: string; finisher: FinisherId }
  | { type: 'TAUNT'; playerId: string }
  | { type: 'ACTION_REJECTED'; playerId: string; seq: number; reason: string }
  | { type: 'ROUND_RESULT'; winnerId: string; loserId: string; reason: RoundReason }
  | { type: 'MATCH_RESULT'; winnerId: string; reason: RoundReason };
