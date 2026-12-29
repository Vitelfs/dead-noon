import type { OutlawMapId, OutlawMatchSettings, OutlawModeId, OutlawTeam } from '@dead-noon/shared-types';

export interface Standing {
  kills: number;
  deaths: number;
  roundKills: number;
  roundsWon: number;
}

/**
 * What tells one mode from another. The engine asks these questions and knows nothing else about
 * how people are divided, so new modes are new entries here.
 */
export interface OutlawMode {
  id: OutlawModeId;
  teams: boolean;
  defaults: Pick<OutlawMatchSettings, 'rounds' | 'killLimit' | 'minutes'>;
  /** Whether what one player does hurts another. */
  hostile(a: { id: string; team: OutlawTeam }, b: { id: string; team: OutlawTeam }): boolean;
}

export const OUTLAW_MODE_RULES: Record<OutlawModeId, OutlawMode> = {
  ffa: {
    id: 'ffa',
    teams: false,
    defaults: { rounds: 1, killLimit: 20, minutes: 7 },
    hostile: (a, b) => a.id !== b.id,
  },
  tdm: {
    id: 'tdm',
    teams: true,
    defaults: { rounds: 3, killLimit: 20, minutes: 5 },
    hostile: (a, b) => a.team !== b.team,
  },
};

export const defaultSettings = (
  mode: OutlawModeId = 'ffa',
  map: OutlawMapId = 'dustfall',
): OutlawMatchSettings => ({ mode, map, ...OUTLAW_MODE_RULES[mode].defaults });

/** Best first: by the round being played, or by the whole match. */
export function rankOutlaws<T extends Standing>(players: readonly T[], by: 'round' | 'match'): T[] {
  return players.toSorted((a, b) =>
    by === 'round'
      ? b.roundKills - a.roundKills || a.deaths - b.deaths
      : b.roundsWon - a.roundsWon || b.kills - a.kills || a.deaths - b.deaths,
  );
}
