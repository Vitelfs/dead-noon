import {
  type JoinOptions,
  joinOptionsSchema,
  type MatchReport,
  type MatchRewards,
} from '@dead-noon/protocol';
import { readTicket, sharedSecret, type Ticket } from '@dead-noon/protocol/ticket';
import { ServerError } from '@colyseus/core';

const secret = sharedSecret(process.env);
export const apiUrl = process.env.API_URL ?? 'http://127.0.0.1:3101';
const RETRY_MS = [0, 1_000, 4_000, 15_000, 60_000, 180_000];

export type Entrant = Omit<JoinOptions, 'ticket'> & { account: Ticket | null };

/** Validates join options. The name of an account comes from its ticket, never from the client. */
export function readEntrant(options: unknown): Entrant {
  const parsed = joinOptionsSchema.safeParse(options);
  if (!parsed.success) throw new ServerError(4400, 'Dados de jogador inválidos');
  const { ticket, ...entrant } = parsed.data;
  const account = ticket ? readTicket(ticket, secret) : null;
  if (ticket && !account) throw new ServerError(4401, 'Sua sessão expirou. Entre novamente.');
  return { ...entrant, name: account?.username ?? entrant.name, account };
}

/**
 * Delivers a result to the API. Retrying is safe because the API stores each match id once.
 * Duels never wait for this, so the game goes on when the API is down.
 */
export async function reportMatch(report: MatchReport): Promise<MatchRewards | null> {
  for (const delay of RETRY_MS) {
    await new Promise((resolve) => setTimeout(resolve, delay).unref());
    try {
      const res = await fetch(`${apiUrl}/internal/matches`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${secret}` },
        body: JSON.stringify(report),
        signal: AbortSignal.timeout(5_000),
      });
      if (res.ok) return (await res.json()) as MatchRewards;
      if (res.status < 500) {
        console.error(`Match ${report.id} refused by the API: ${res.status} ${await res.text()}`);
        return null;
      }
    } catch {
      // Unreachable: try again later.
    }
  }
  console.error(`Match ${report.id} was not recorded: the API did not answer`);
  return null;
}
