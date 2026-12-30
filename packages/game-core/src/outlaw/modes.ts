import {
  MAP_SIZES,
  type MapSize,
  type OutlawMapId,
  type OutlawMatchSettings,
  type OutlawModeId,
  type OutlawTeam,
  type RoomSize,
} from '@dead-noon/shared-types';

export interface Standing {
  kills: number;
  deaths: number;
  roundKills: number;
  roundPoints: number;
  roundsWon: number;
}

/**
 * What tells one mode from another. The engine asks these questions and knows nothing else about
 * how people are divided, so new modes are new entries here.
 */
export interface OutlawMode {
  id: OutlawModeId;
  teams: boolean;
  defaults: Pick<OutlawMatchSettings, 'rounds' | 'pointLimit' | 'minutes'>;
  /** Whether what one player does hurts another. */
  hostile(a: { id: string; team: OutlawTeam }, b: { id: string; team: OutlawTeam }): boolean;
}

export const OUTLAW_MODE_RULES: Record<OutlawModeId, OutlawMode> = {
  ffa: {
    id: 'ffa',
    teams: false,
    defaults: { rounds: 1, pointLimit: 20, minutes: 7 },
    hostile: (a, b) => a.id !== b.id,
  },
  tdm: {
    id: 'tdm',
    teams: true,
    defaults: { rounds: 3, pointLimit: 20, minutes: 5 },
    hostile: (a, b) => a.team !== b.team,
  },
};

export const defaultSettings = (
  mode: OutlawModeId = 'ffa',
  map: OutlawMapId = 'dustfall',
): OutlawMatchSettings => ({ mode, map, size: 'medium', players: 8, ...OUTLAW_MODE_RULES[mode].defaults });

/** Fewest and most people with whom each size is at its best. */
export const MAP_CROWDS: Record<MapSize, readonly [min: RoomSize, max: RoomSize]> = {
  small: [2, 4],
  medium: [4, 8],
  large: [8, 16],
};

/** Sizes that suit a number of players, the first one being the usual choice. */
export const sizesFor = (players: number): MapSize[] =>
  MAP_SIZES.filter((s) => players >= MAP_CROWDS[s][0] && players <= MAP_CROWDS[s][1]);

/** Best first: by the round being played, or by the whole match. */
export function rankOutlaws<T extends Standing>(players: readonly T[], by: 'round' | 'match'): T[] {
  return players.toSorted((a, b) =>
    by === 'round'
      ? b.roundPoints - a.roundPoints || b.roundKills - a.roundKills || a.deaths - b.deaths
      : b.roundsWon - a.roundsWon || b.kills - a.kills || a.deaths - b.deaths,
  );
}
