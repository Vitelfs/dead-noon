import type { BodyPart, CharacterId, Cosmetics } from './index.ts';

/** Types of the Outlaw mode. It shares characters with the duel, and nothing of its match state. */

export const GUN_IDS = ['revolver', 'heavy', 'blunderbuss', 'shotgun', 'rifle', 'derringer'] as const;
export type GunId = (typeof GUN_IDS)[number];

/** What can eliminate someone. */
export type KillTool = GunId | 'dynamite';

export const AMMO_TYPES = ['revolver', 'rifle', 'shell'] as const;
export type AmmoType = (typeof AMMO_TYPES)[number];

/** Rule sets that a room can run: everyone for themselves, or two gangs. */
export const OUTLAW_MODES = ['ffa', 'tdm'] as const;
export type OutlawModeId = (typeof OUTLAW_MODES)[number];

export const OUTLAW_MAP_IDS = ['dustfall', 'boothill', 'silvergulch', 'redmesa'] as const;
export type OutlawMapId = (typeof OUTLAW_MAP_IDS)[number];

/** Chosen by the host of a room. */
export interface OutlawMatchSettings {
  mode: OutlawModeId;
  map: OutlawMapId;
  /** Best of this many rounds. */
  rounds: number;
  /** Eliminations, of a player or of a gang, that end a round at once. */
  killLimit: number;
  /** Longest duration of a round. */
  minutes: number;
}

/** What a host may choose. */
export const OUTLAW_LIMITS = {
  rounds: { min: 1, max: 9, step: 2 },
  killLimit: { min: 5, max: 60, step: 5 },
  minutes: { min: 2, max: 20, step: 1 },
} as const;

export const BOT_LEVELS = ['easy', 'medium', 'hard'] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];

/** Gang of a player. 0 is nobody's. */
export type OutlawTeam = 0 | 1 | 2;

export type OutlawPhase = 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'ROUND_END' | 'ENDED';
export type Surface = 'dirt' | 'wood' | 'stone' | 'metal' | 'hay';
export type LootKind = 'weapon' | 'ammo' | 'bandage';
export type OutlawZone = 'head' | 'torso' | 'arm' | 'leg';

/** Something lying in the town that can be picked up. */
export interface LootItem {
  id: number;
  kind: LootKind;
  /** GunId of a weapon, AmmoType of a box, or empty for bandages. */
  type: string;
  x: number;
  y: number;
  z: number;
  /** Rounds in the magazine of a weapon, or in the box. */
  amount: number;
  dropped: boolean;
}

/** What everyone in the room may know about a player. Health and ammunition are not here. */
export interface OutlawPlayer {
  id: string;
  name: string;
  character: CharacterId;
  cosmetics: Cosmetics;
  ready: boolean;
  connected: boolean;
  pingMs: number;
  team: OutlawTeam;
  /** Of the whole match. */
  kills: number;
  deaths: number;
  /** Of the current round, which is what the limit counts. */
  roundKills: number;
  roundsWon: number;
  alive: boolean;
  shielded: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  /** Height of the eyes above the feet; tells how low the body is. */
  eye: number;
  gun: GunId;
  /** Gun they will come back with. */
  loadout: GunId;
  /** Difficulty of a player moved by the server, or empty for people. */
  bot: BotLevel | '';
  /** Bits of POSE. */
  pose: number;
}

export const POSE = {
  grounded: 1,
  running: 2,
  aiming: 4,
  reloading: 8,
  healing: 16,
  rolling: 32,
  climbing: 64,
  throwing: 128,
  /** One gun in each hand. */
  twin: 256,
} as const;

/** A lit stick of dynamite, flying or lying there. */
export interface Dynamite {
  id: number;
  x: number;
  y: number;
  z: number;
}

export interface OutlawSnapshot {
  phase: OutlawPhase;
  phaseEndsAt: number;
  settings: OutlawMatchSettings;
  /** Who may change the settings. */
  hostId: string;
  /** From 1. */
  round: number;
  /** Winner of the last round, or of the match once it has ended. Empty and 0 are a draw. */
  winnerId: string;
  winnerTeam: OutlawTeam;
  /** Eliminations in this round and rounds won, of gangs 1 and 2. */
  teamKills: number[];
  teamRounds: number[];
  /** Server clock of the positions below. */
  time: number;
  /** One bit per door, set when it is open. */
  doors: number;
  players: OutlawPlayer[];
  items: LootItem[];
  sticks: Dynamite[];
}

export type Point = readonly [x: number, y: number, z: number];

/** Where a pellet ended, and what it met there. */
export interface Impact {
  at: Point;
  surface: Surface | 'body' | 'none';
}

export type OutlawEvent =
  | { type: 'SHOT'; playerId: string; gun: GunId; left: boolean; from: Point; impacts: Impact[] }
  | {
      type: 'KILL';
      killerId: string;
      victimId: string;
      gun: KillTool;
      headshot: boolean;
      direction: Point;
      /** Parts of the body that come off. */
      severed: BodyPart[];
    }
  | { type: 'BLAST'; at: Point }
  /** Only for who fired. */
  | { type: 'HIT'; to: string; zone: OutlawZone; damage: number; killed: boolean }
  /** Only for who was hit; tells where it came from. */
  | { type: 'HURT'; to: string; damage: number; x: number; z: number }
  | { type: 'PICKUP'; to: string; kind: LootKind; item: string; amount: number }
  | { type: 'REFUSED'; to: string; reason: 'full' | 'last-gun' | 'blocked' }
  /** Heard only by who is close enough. */
  | { type: 'NOISE'; sound: 'pickup' | 'drop'; at: Point; radius: number };
