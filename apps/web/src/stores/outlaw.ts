import type { Target } from '@dead-noon/game-core';
import type {
  BotLevel,
  CharacterId,
  GunId,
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
  teamKills: number[];
  teamRounds: number[];
  secondsLeft: number;
  /** Best first. */
  players: OutlawRow[];
  alive: boolean;
  respawnIn: number;
  health: number;
  gun: GunId;
  otherGun: GunId | null;
  /** One of them in each hand. */
  twin: boolean;
  otherTwin: boolean;
  /** Gun of the next life. */
  loadout: GunId;
  capacity: number;
  rounds: number;
  reserve: number;
  bandages: number;
  dynamite: number;
  shielded: boolean;
  target: TargetHint | null;
}
export type TargetHint =
  | { kind: 'door'; open: boolean }
  | { kind: Extract<Target, { kind: 'item' }>['item']['kind']; type: string; amount: number };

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
  /** The local player took part in it. */
  mine: boolean;
  at: number;
}

interface OutlawStore {
  ui: OutlawUi | null;
  connection: ConnectionStatus;
  kills: KillLine[];
  /** Who last eliminated the local player. */
  nemesis: { name: string; gun: KillTool; headshot: boolean; self: boolean } | null;
  note: { id: number; text: string } | null;
  scores: boolean;
}

export const useOutlaw = create<OutlawStore>()(() => ({
  ui: null,
  connection: 'connected',
  kills: [],
  nemesis: null,
  note: null,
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
