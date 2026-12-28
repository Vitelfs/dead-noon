import type { GameEvent, Intent, RoomSnapshot } from '@dead-noon/shared-types';
import type { ConnectionStatus } from '../../stores/match.ts';

type WithoutSeq<T> = T extends { seq: number } ? Omit<T, 'seq'> : T;
export type Action = WithoutSeq<Intent>;

/** A match as seen by one player. Online play and training look the same to the rest of the game. */
export interface DuelSession {
  readonly kind: 'online' | 'training';
  readonly localId: string;
  readonly roomCode: string | null;
  paused: boolean;
  onEvent: (event: GameEvent) => void;
  onStatus: (status: ConnectionStatus) => void;
  /** Ends the entries of a tournament. Only the host can, and only online. */
  startCrowd?(): void;
  /** Authority clock, in milliseconds. */
  now(): number;
  /** Latest state, or null before the first one. The same object is returned until it changes. */
  snapshot(): RoomSnapshot | null;
  /** Sends an intent and returns its sequence number, or 0 for unsequenced ones. */
  send(action: Action): number;
  update(dt: number): void;
  leave(): void;
}

const SEQUENCED: ReadonlySet<string> = new Set([
  'DRAW_REQUEST',
  'AIM_UPDATE',
  'STEADY',
  'FIRE_REQUEST',
  'RELOAD_REQUEST',
]);
export const isSequenced = (action: Action) => SEQUENCED.has(action.type);
