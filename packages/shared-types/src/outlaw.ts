import type { BodyPart, CharacterId, Cosmetics } from './index.ts';

/** Types of the Outlaw mode. It shares characters with the duel, and nothing of its match state. */

export const GUN_IDS = [
  'revolver',
  'heavy',
  'blunderbuss',
  'shotgun',
  'rifle',
  'derringer',
  'sharps',
] as const;
export type GunId = (typeof GUN_IDS)[number];

/** Blades: the third weapon, which everybody carries. */
export const MELEE_IDS = ['knife', 'switchblade', 'machete', 'axe', 'butterfly'] as const;
export type MeleeId = (typeof MELEE_IDS)[number];

/** Anything that can be in the hands. */
export type HeldId = GunId | MeleeId;

/** What can eliminate someone. */
export type KillTool = HeldId | 'dynamite' | 'keg';

export const AMMO_TYPES = ['revolver', 'rifle', 'shell'] as const;
export type AmmoType = (typeof AMMO_TYPES)[number];

/** Rule sets that a room can run: everyone for themselves, or two gangs. */
export const OUTLAW_MODES = ['ffa', 'tdm'] as const;
export type OutlawModeId = (typeof OUTLAW_MODES)[number];

export const OUTLAW_MAP_IDS = ['dustfall', 'boothill', 'silvergulch', 'redmesa'] as const;
export type OutlawMapId = (typeof OUTLAW_MAP_IDS)[number];

/** Every town can be played whole, only in its middle, or with everything around it. */
export const MAP_SIZES = ['small', 'medium', 'large'] as const;
export type MapSize = (typeof MAP_SIZES)[number];

/** Places of a room, bots included. */
export const ROOM_SIZES = [2, 4, 6, 8, 12, 16] as const;
export type RoomSize = (typeof ROOM_SIZES)[number];

/** Chosen by the host of a room. */
export interface OutlawMatchSettings {
  mode: OutlawModeId;
  map: OutlawMapId;
  size: MapSize;
  players: RoomSize;
  /** Best of this many rounds. */
  rounds: number;
  /** Points, of a player or of a gang, that end a round at once. */
  pointLimit: number;
  /** Longest duration of a round. */
  minutes: number;
}

/** What a host may choose. */
export const OUTLAW_LIMITS = {
  rounds: { min: 1, max: 9, step: 2 },
  pointLimit: { min: 5, max: 60, step: 5 },
  minutes: { min: 2, max: 20, step: 1 },
} as const;

export const BOT_LEVELS = ['easy', 'medium', 'hard'] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];

/** Gang of a player. 0 is nobody's. */
export type OutlawTeam = 0 | 1 | 2;

export type OutlawPhase = 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'ROUND_END' | 'ENDED';
export type Surface = 'dirt' | 'wood' | 'stone' | 'metal' | 'hay' | 'cloth' | 'glass';
export type LootKind = 'weapon' | 'ammo' | 'bandage' | 'dynamite';
export type OutlawZone = 'head' | 'torso' | 'arm' | 'leg';

/** Something lying in the town that can be picked up. */
export interface LootItem {
  id: number;
  kind: LootKind;
  /** GunId of a weapon, AmmoType of a box, or empty for the rest. */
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
  /** Of the current round. */
  roundKills: number;
  /** Eliminations of the round plus the rewards collected, which is what the limit counts. */
  roundPoints: number;
  /** Extra points for whoever eliminates them. */
  bounty: number;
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
  gun: HeldId;
  /** Gun and blade they will come back with. */
  loadout: GunId;
  blade: MeleeId;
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

/** A crate with something rare, announced to the whole town before it comes. */
export interface Supply {
  id: number;
  x: number;
  y: number;
  z: number;
  /** Server time at which it can be opened. */
  landsAt: number;
  /** From 0 to 1. */
  progress: number;
  /** Who is opening it, or empty. */
  by: string;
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
  /** Points in this round and rounds won, of gangs 1 and 2. */
  teamPoints: number[];
  teamRounds: number[];
  /** Server clock of the positions below. */
  time: number;
  /** One bit per door, set when it is open. */
  doors: number;
  /** Objects that somebody broke, by their position in the map. */
  broken: number[];
  players: OutlawPlayer[];
  items: LootItem[];
  sticks: Dynamite[];
  /** None or one. */
  supplies: Supply[];
}

export type Point = readonly [x: number, y: number, z: number];

/** Where a pellet ended, and what it met there. */
export interface Impact {
  at: Point;
  surface: Surface | 'body' | 'none';
  /** Way out of the surface, when it met one. */
  normal?: Point;
  /** The bullet went on from here. */
  through?: true;
}

export type OutlawEvent =
  | { type: 'SHOT'; playerId: string; gun: GunId; left: boolean; from: Point; impacts: Impact[] }
  /** A blade starts to move. `back` is a stab in the back. */
  | { type: 'SWING'; playerId: string; tool: MeleeId; back: boolean }
  /** What the blade met. */
  | { type: 'STRIKE'; playerId: string; tool: MeleeId; impact: Impact }
  /** Somebody is worth more than before. */
  | { type: 'WANTED'; playerId: string; bounty: number }
  | { type: 'SUPPLY'; state: 'coming' | 'opened'; playerId: string; rare: boolean }
  | {
      type: 'KILL';
      killerId: string;
      victimId: string;
      gun: KillTool;
      headshot: boolean;
      /** It went through something first. */
      pierced: boolean;
      backstab: boolean;
      /** Reward collected with it. */
      bounty: number;
      direction: Point;
      /** Parts of the body that come off. */
      severed: BodyPart[];
    }
  | { type: 'BLAST'; at: Point }
  | { type: 'BREAK'; object: number }
  /** Only for who fired. */
  | { type: 'HIT'; to: string; zone: OutlawZone; damage: number; killed: boolean }
  /** Only for who was hit; tells where it came from. */
  | { type: 'HURT'; to: string; damage: number; x: number; z: number }
  | { type: 'PICKUP'; to: string; kind: LootKind; item: string; amount: number }
  | { type: 'REFUSED'; to: string; reason: 'full' | 'last-gun' | 'blade' | 'blocked' }
  /** Heard only by who is close enough. */
  | { type: 'NOISE'; sound: 'pickup' | 'drop'; at: Point; radius: number };
