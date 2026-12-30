import type { Target } from '@dead-noon/game-core';
import type {
  BotLevel,
  CharacterId,
  GunId,
  MeleeId,
  KillTool,
  OutlawMatchSettings,
  OutlawPhase,
  OutlawTeam,
} from '@dead-noon/shared-types';
import { create } from 'zustand';
import type { ConnectionStatus } from './match.ts';

export interface OutlawRow {
  id: string;
  /** Difficulty of a player that the server moves. */
  bot: BotLevel | '';
  name: string;
  character: CharacterId;
  team: OutlawTeam;
  /** Of the whole match. */
  kills: number;
  deaths: number;
  roundKills: number;
  /** Eliminations and rewards, which is what wins a round. */
  roundPoints: number;
  /** What eliminating them pays on top. */
  bounty: number;
  roundsWon: number;
  pingMs: number;
  ready: boolean;
  connected: boolean;
  alive: boolean;
}

/** What the interface shows of an Outlaw match. It is replaced only when something in it changes. */
export interface OutlawUi {
  roomCode: string;
  localId: string;
  phase: OutlawPhase;
  settings: OutlawMatchSettings;
  hostId: string;
  round: number;
  /** Of the round while it is being played, or of the match. */
  winnerId: string;
  winnerTeam: OutlawTeam;
  teamPoints: number[];
  teamRounds: number[];
  secondsLeft: number;
  /** Best first. */
  players: OutlawRow[];
  alive: boolean;
  respawnIn: number;
  health: number;
  /** What is in the hands: 0 and 1 are guns, and 2 is the blade. */
  slot: number;
  /** The two places for guns. A twin is one in each hand. */
  carried: ({ id: GunId; twin: boolean; rounds: number } | null)[];
  blade: MeleeId;
  /** The gun in hand, or the last one that was. */
  gun: GunId;
  /** Gun and blade of the next life. */
  loadout: GunId;
  nextBlade: MeleeId;
  capacity: number;
  rounds: number;
  reserve: number;
  bandages: number;
  dynamite: number;
  shielded: boolean;
  supply: { landsIn: number; progress: number; by: string; mine: boolean; distance: number } | null;
  target: TargetHint | null;
}
export type TargetHint =
  | { kind: 'door'; open: boolean }
  | { kind: 'supply' }
  | { kind: Extract<Target, { kind: 'item' }>['item']['kind']; type: string; amount: number };

/** What the whole town should know. */
export type News = { id: number; name: string; mine: boolean } & (
  { kind: 'wanted'; bounty: number } | { kind: 'supply' | 'opened'; rare: boolean }
);

export interface KillLine {
  id: number;
  killer: string;
  victim: string;
  killerTeam: OutlawTeam;
  victimTeam: OutlawTeam;
  /** Blew themselves up. */
  alone: boolean;
  gun: KillTool;
  headshot: boolean;
  /** The bullet went through something first. */
  pierced: boolean;
  backstab: boolean;
  /** Reward that came with it. */
  bounty: number;
  /** The local player took part in it. */
  mine: boolean;
  at: number;
}

interface OutlawStore {
  ui: OutlawUi | null;
  connection: ConnectionStatus;
  kills: KillLine[];
  /** Who last eliminated the local player. */
  nemesis: { name: string; gun: KillTool; headshot: boolean; backstab: boolean; self: boolean } | null;
  note: { id: number; text: string } | null;
  news: News | null;
  scores: boolean;
}

export const useOutlaw = create<OutlawStore>()(() => ({
  ui: null,
  connection: 'connected',
  kills: [],
  nemesis: null,
  note: null,
  news: null,
  scores: false,
}));

/** Elements that the game loop moves by itself, without going through React. */
export const outlawElements: Record<
  'crosshair' | 'dot' | 'focus' | 'hitmarker' | 'stamina' | 'action' | 'hurt' | 'direction',
  HTMLElement | null
> = {
  crosshair: null,
  dot: null,
  focus: null,
  hitmarker: null,
  stamina: null,
  action: null,
  hurt: null,
  direction: null,
};
