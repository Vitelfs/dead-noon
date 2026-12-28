import {
  ARENA_IDS,
  CHARACTER_IDS,
  type Cosmetics,
  type GameMode,
  type RoundReason,
  WEAPON_IDS,
} from '@dead-noon/shared-types';
import { z } from 'zod';

/** Contract of the REST API, shared by the page, the API and the game server. */

export const credentialsSchema = z.strictObject({
  username: z
    .string()
    .trim()
    .normalize('NFKC')
    .regex(/^[\p{L}\p{N}_-]{3,16}$/u, 'Use de 3 a 16 letras, números, _ ou -'),
  password: z.string().min(8, 'A senha precisa de pelo menos 8 caracteres').max(128, 'Senha longa demais'),
});
export type Credentials = z.infer<typeof credentialsSchema>;

const item = z.string().max(24);
export const cosmeticsSchema = z.strictObject({
  hat: item,
  outfit: item,
  face: item,
  gun: item,
  victory: item,
  finisher: item,
  title: item,
}) satisfies z.ZodType<Cosmetics>;

const count = z.int().min(0).max(65_535);
export const matchReportSchema = z.strictObject({
  id: z.uuid(),
  mode: z.enum(['private', 'ranked', 'wanted', 'tournament']),
  arena: z.enum(ARENA_IDS),
  reason: z.enum(['KILL', 'DISARMED', 'FALSE_START', 'SIMULTANEOUS', 'TIME_LIMIT', 'FORFEIT']),
  durationMs: z.int().min(0),
  players: z
    .array(
      z.strictObject({
        userId: z.uuid().nullable(),
        name: z.string().max(24),
        character: z.enum(CHARACTER_IDS),
        weapon: z.enum(WEAPON_IDS),
        won: z.boolean(),
        roundsWon: count,
        shots: count,
        hits: count,
        headshots: count,
        finishers: count,
        bestReactionMs: count.nullable(),
      }),
    )
    .length(2),
});
export type MatchReport = z.infer<typeof matchReportSchema>;

/** What a finished match was worth to one account. */
export interface MatchReward {
  reputation: number;
  ratingBefore: number | null;
  ratingAfter: number | null;
}
export type MatchRewards = Record<string, MatchReward>;

export interface PlayerProfile {
  username: string;
  reputation: number;
  rating: number;
  rankedMatches: number;
  cosmetics: Cosmetics;
  createdAt: string;
  stats: {
    matches: number;
    wins: number;
    shots: number;
    hits: number;
    headshots: number;
    finishers: number;
    bestReactionMs: number | null;
  };
}

export interface HistoryEntry {
  id: string;
  mode: GameMode;
  arena: string;
  reason: RoundReason;
  endedAt: string;
  won: boolean;
  draw: boolean;
  roundsWon: number;
  roundsLost: number;
  opponent: string;
  weapon: string;
  reputation: number;
  ratingChange: number | null;
}

export interface LeaderboardEntry {
  username: string;
  title: string;
  rating: number;
  reputation: number;
  matches: number;
  wins: number;
}

export interface ApiError {
  message: string;
}
