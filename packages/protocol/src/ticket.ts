import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { cosmeticsSchema } from './api.ts';

/**
 * Proof of identity that the API hands to the page and the page hands to the game server. The two
 * servers share a secret, so the game server trusts it without a network call.
 */
const ticketSchema = z.object({
  userId: z.uuid(),
  username: z.string(),
  rating: z.number(),
  cosmetics: cosmeticsSchema,
  expiresAt: z.number(),
});
export type Ticket = z.infer<typeof ticketSchema>;

const sign = (body: string, secret: string) => createHmac('sha256', secret).update(`ticket.${body}`).digest();

export function createTicket(ticket: Ticket, secret: string): string {
  const body = Buffer.from(JSON.stringify(ticket)).toString('base64url');
  return `${body}.${sign(body, secret).toString('base64url')}`;
}

export function readTicket(token: string, secret: string, now = Date.now()): Ticket | null {
  const [body, signature] = token.split('.');
  if (!body || !signature) return null;
  const given = Buffer.from(signature, 'base64url');
  const expected = sign(body, secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const parsed = ticketSchema.safeParse(JSON.parse(Buffer.from(body, 'base64url').toString()));
  return parsed.success && parsed.data.expiresAt > now ? parsed.data : null;
}

const DEV_SECRET = 'dead-noon-development-only';

/** The secret has a default only outside production. */
export function sharedSecret(env: NodeJS.ProcessEnv): string {
  const secret = env.INTERNAL_SECRET;
  if (env.NODE_ENV === 'production' && (!secret || secret.length < 32)) {
    throw new Error('INTERNAL_SECRET must have at least 32 characters in production');
  }
  return secret || DEV_SECRET;
}
