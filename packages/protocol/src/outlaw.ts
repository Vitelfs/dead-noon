import {
  BOT_LEVELS,
  CHARACTER_IDS,
  GUN_IDS,
  OUTLAW_LIMITS,
  OUTLAW_MAP_IDS,
  OUTLAW_MODES,
} from '@dead-noon/shared-types';
import { z } from 'zod';

/** Messages of an Outlaw room. Clock, probe and events use the same names as in the duel. */
export const OUTLAW_INPUT = 'INPUT';
export const OUTLAW_READY = 'READY';
export const OUTLAW_CHARACTER = 'CHARACTER';
/** Private state of one player: [lastSeq, respawnAt, ...fields of the actor]. */
export const OUTLAW_SELF = 'SELF';

export const MAX_COMMANDS = 8;
/** Input is only what is pressed and where the player looks. Nothing about results. */
export const outlawInputSchema = z.strictObject({
  /** Server time of the picture on the screen, for latency compensation. The server limits it. */
  t: z.number(),
  c: z
    .array(
      z.tuple([
        z.int().positive(),
        z.int().min(0).max(131_071),
        z.number().min(-3.15).max(3.15),
        z.number().min(-1.56).max(1.56),
      ]),
    )
    .min(1)
    .max(MAX_COMMANDS),
});
export type OutlawInput = z.infer<typeof outlawInputSchema>;
const within = ({ min, max }: { min: number; max: number }) => z.int().min(min).max(max);
/** Sent by the host while the room is in the lobby, and accepted when the room is created. */
export const OUTLAW_SETTINGS = 'SETTINGS';
export const outlawSettingsSchema = z.strictObject({
  mode: z.enum(OUTLAW_MODES),
  map: z.enum(OUTLAW_MAP_IDS),
  rounds: within(OUTLAW_LIMITS.rounds).refine((n) => n % 2 === 1, 'must be odd'),
  killLimit: within(OUTLAW_LIMITS.killLimit),
  minutes: within(OUTLAW_LIMITS.minutes),
});
export const OUTLAW_TEAM = 'TEAM';
export const outlawTeamSchema = z.strictObject({ team: z.union([z.literal(1), z.literal(2)]) });
/** Gun of the next life. */
export const OUTLAW_GUN = 'GUN';
export const outlawGunSchema = z.strictObject({ gun: z.enum(GUN_IDS) });
/** The host fills the town: a level brings a bot in, and an id sends it away. */
export const OUTLAW_BOT = 'BOT';
export const outlawBotSchema = z.union([
  z.strictObject({ level: z.enum(BOT_LEVELS) }),
  z.strictObject({ remove: z.string().max(40) }),
]);
export const outlawReadySchema = z.strictObject({ ready: z.boolean() });
export const outlawCharacterSchema = z.strictObject({ character: z.enum(CHARACTER_IDS) });
