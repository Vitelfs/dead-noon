import type { MatchReward } from '@dead-noon/protocol';
import type { CrowdMember, MatchSnapshot, PlayerSnapshot, WeaponState } from '@dead-noon/shared-types';
import { create } from 'zustand';

export type ConnectionStatus = 'connected' | 'reconnecting' | 'closed' | 'kicked';

export interface UiPlayer extends Omit<PlayerSnapshot, 'fighter' | 'lastSeq'> {
  health: number;
  disarmed: boolean;
}

/** What the interface needs from a match. It changes a few times per round, never per frame. */
export interface UiMatch extends Omit<
  MatchSnapshot,
  'players' | 'drawAt' | 'phaseStartedAt' | 'phaseEndsAt'
> {
  players: UiPlayer[];
  localId: string;
  kind: 'online' | 'training';
  roomCode: string | null;
  /** Watching from the crowd instead of fighting. */
  spectating: boolean;
  crowd: CrowdMember[];
  crowdStarted: boolean;
  /** Countdown of the phases that wait for a decision. */
  secondsLeft: number | null;
  /** 3, 2 or 1 while counting, 0 during the silence, null otherwise. */
  count: number | null;
  signalled: boolean;
  ammo: number;
  weaponState: WeaponState;
}

export interface Feedback {
  id: number;
  text: string;
  tone: 'hit' | 'info';
}

interface MatchStore {
  ready: boolean;
  match: UiMatch | null;
  connection: ConnectionStatus;
  feedback: Feedback | null;
  /** What the last match was worth, once the API confirms it. */
  reward: MatchReward | null;
  settingsOpen: boolean;
  pointerLocked: boolean;
}

export const useMatch = create<MatchStore>()(() => ({
  ready: false,
  match: null,
  connection: 'connected',
  feedback: null,
  reward: null,
  settingsOpen: false,
  pointerLocked: false,
}));

/** Elements moved directly by the game loop, bypassing React. */
export const hudElements: {
  crosshair: HTMLElement | null;
  breath: HTMLElement | null;
  hurt: HTMLElement | null;
  flash: HTMLElement | null;
  reload: HTMLElement | null;
} = { crosshair: null, breath: null, hurt: null, flash: null, reload: null };
