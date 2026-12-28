import type {
  Credentials,
  HistoryEntry,
  JoinOptions,
  LeaderboardEntry,
  PlayerProfile,
} from '@dead-noon/protocol';
import type { Cosmetics } from '@dead-noon/shared-types';
import { QueryClient, queryOptions } from '@tanstack/react-query';
import { usePreferences } from './stores/settings.ts';

export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  // Proxies answer with plain text or HTML when the API is down.
  const data = (await res.json().catch(() => null)) as (T & { message?: string }) | null;
  if (res.ok) return data as T;
  throw new ApiFailure(res.status, data?.message ?? 'Serviço de contas indisponível');
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (count, error) => count < 1 && !(error instanceof ApiFailure && error.status < 500),
    },
  },
});

/** Rooms come from the game server, not from the API, and change all the time. */
export const roomsQuery = queryOptions({
  queryKey: ['rooms'],
  queryFn: async ({ signal }) => (await import('./game/networking/OnlineSession.ts')).listRooms(signal),
  refetchInterval: 2_500,
  staleTime: 0,
});

/** The signed-in account, or null for a guest. Fails only when the service is unreachable. */
export const accountQuery = queryOptions({
  queryKey: ['me'],
  queryFn: () =>
    call<PlayerProfile>('GET', '/me').catch((e: unknown) => {
      if (e instanceof ApiFailure && e.status === 401) return null;
      throw e;
    }),
});
export const historyQuery = (username: string) =>
  queryOptions({
    queryKey: ['history', username],
    queryFn: () => call<HistoryEntry[]>('GET', `/players/${encodeURIComponent(username)}/matches`),
  });
export const leaderboardQuery = (by: 'rating' | 'reputation') =>
  queryOptions({
    queryKey: ['leaderboard', by],
    queryFn: () => call<LeaderboardEntry[]>('GET', `/leaderboard?by=${by}`),
  });

const remember = (profile: PlayerProfile | null) => queryClient.setQueryData(accountQuery.queryKey, profile);

export const api = {
  async enter(kind: 'login' | 'register', credentials: Credentials): Promise<void> {
    remember(await call<PlayerProfile>('POST', `/auth/${kind}`, credentials));
  },
  async logout(): Promise<void> {
    await call('POST', '/auth/logout');
    remember(null);
  },
  async equip(cosmetics: Cosmetics): Promise<void> {
    remember(await call<PlayerProfile>('PUT', '/me/cosmetics', cosmetics));
  },
  /** A match was recorded: everything that shows results is out of date. */
  refresh(): void {
    void queryClient.invalidateQueries();
  },
};

export const knownAccount = () => queryClient.getQueryData(accountQuery.queryKey) ?? null;

/** Who the player is, for the game server. Guests and unreachable accounts still get to play. */
export async function joinOptions(): Promise<JoinOptions> {
  const { name, character, weapon } = usePreferences.getState().profile;
  const options = { name: name.trim() || 'Forasteiro', character, weapon };
  const account = await queryClient.ensureQueryData(accountQuery).catch(() => null);
  if (!account) return options;
  try {
    const { ticket } = await call<{ ticket: string }>('POST', '/me/ticket');
    return { ...options, name: account.username, ticket };
  } catch (e) {
    if (e instanceof ApiFailure && e.status === 401) remember(null);
    return options;
  }
}
