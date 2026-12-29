import {
  ARENA_IDS,
  CHARACTER_IDS,
  type GameEvent,
  type Intent,
  type IntentType,
  type OutlawMatchSettings,
  WEAPON_IDS,
} from '@dead-noon/shared-types';
import { z } from 'zod';
import { outlawSettingsSchema } from './outlaw.ts';

export const ROOMS = {
  private: 'duel',
  ranked: 'ranked',
  wanted: 'wanted',
  tournament: 'tournament',
  outlaw: 'outlaw',
  /** Waiting line that pairs ranked players. */
  queue: 'ranked-queue',
} as const;
export const ROOM_CODE_LENGTH = 5;
/** No vowels or look-alike characters: codes are read aloud and never spell words. */
export const ROOM_CODE_ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ';
export const RECONNECT_WINDOW_S = 20;

const seq = z.int().positive();
const angle = z.number().min(-3.2).max(3.2);
const empty = z.object({}).optional();

/** Payload accepted for each player intent. The message name is the intent type. */
export const INTENT_SCHEMAS = {
  SELECT_CHARACTER: z.strictObject({ character: z.enum(CHARACTER_IDS) }),
  SELECT_WEAPON: z.strictObject({ weapon: z.enum(WEAPON_IDS) }),
  SELECT_ARENA: z.strictObject({ arena: z.enum(ARENA_IDS) }),
  PLAYER_READY: z.strictObject({ ready: z.boolean() }),
  LOADED: empty,
  SKIP_INTRO: empty,
  DRAW_REQUEST: z.strictObject({ seq }),
  AIM_UPDATE: z.strictObject({ seq, yaw: angle, pitch: angle }),
  STEADY: z.strictObject({ seq, active: z.boolean() }),
  FIRE_REQUEST: z.strictObject({ seq, yaw: angle, pitch: angle }),
  RELOAD_REQUEST: z.strictObject({ seq }),
  FINISH_REQUEST: empty,
  TAUNT_REQUEST: empty,
  REMATCH_REQUEST: empty,
} satisfies Record<IntentType, z.ZodType>;

export const INTENT_TYPES = Object.keys(INTENT_SCHEMAS) as IntentType[];

/** Returns the intent, or null when the payload is not acceptable. */
export function parseIntent(type: IntentType, payload: unknown): Intent | null {
  const result = INTENT_SCHEMAS[type].safeParse(payload);
  return result.success ? ({ type, ...(result.data ?? {}) } as Intent) : null;
}

/** Text typed by a player that others will read. */
const label = (max: number) =>
  z.string().transform((s) =>
    s
      .replace(/[^\p{L}\p{N} ._'!?-]/gu, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, max),
  );

export const joinOptionsSchema = z.object({
  name: label(16).pipe(z.string().min(1)),
  character: z.enum(CHARACTER_IDS),
  weapon: z.enum(WEAPON_IDS),
  /** Signed identity issued by the API. Guests do not have one. */
  ticket: z.string().max(2000).optional(),
});
export type JoinOptions = z.input<typeof joinOptionsSchema>;

export const ROOM_TITLE_LENGTH = 28;
export const ROOM_PASSWORD_LENGTH = 32;
/** Chosen by whoever opens a room. With a password the room is still listed, but closed to others. */
export const roomOptionsSchema = z.object({
  title: label(ROOM_TITLE_LENGTH).optional(),
  password: z.string().max(ROOM_PASSWORD_LENGTH).optional(),
  /** What is going to be played, in an Outlaw room. */
  outlaw: outlawSettingsSchema.optional(),
});
export type RoomOptions = z.input<typeof roomOptionsSchema>;

/** Rooms that anyone can open and find in the list. */
export const OPEN_ROOMS = ['private', 'wanted', 'tournament'] as const;
export type RoomKind = (typeof OPEN_ROOMS)[number];
/** Duel rooms plus the ones of the other game mode, which has a lobby of its own. */
export const LISTED_ROOMS = [...OPEN_ROOMS, 'outlaw'] as const;
export type ListedKind = (typeof LISTED_ROOMS)[number];

export interface RoomListing {
  code: string;
  title: string;
  kind: ListedKind;
  /** Needs a password. */
  locked: boolean;
  players: number;
  capacity: number;
  /** There is a free seat and entries are not closed. */
  open: boolean;
  /** What is played there, in an Outlaw room. */
  outlaw?: OutlawMatchSettings;
}
/** HTTP path of the game server with every listed room. */
export const ROOMS_PATH = '/rooms';
export const WRONG_PASSWORD = 4403;
/** The code belongs to a room of the other game mode. */
export const OTHER_MODE = 4404;

/** Client asks for the server clock: { c } is its own clock, echoed back. */
export const clockRequestSchema = z.strictObject({ c: z.number() });
export interface ClockReply {
  c: number;
  s: number;
}
/** Server measures round trip by itself: it sends { id } and the client must echo it. */
export const probeReplySchema = z.strictObject({ id: z.int() });

export const CLOCK = 'CLOCK';
export const PROBE = 'PROBE';
export const EVENT = 'EVENT';
/** Sent by the host of a tournament to close the entries. */
export const START_CROWD = 'START_CROWD';
/** Tells an account what the recorded match was worth. */
export const REWARD = 'REWARD';
/** Seat reservation of a ranked match, sent by the queue. */
export const MATCH_FOUND = 'MATCH_FOUND';
export type ServerEvent = GameEvent;
