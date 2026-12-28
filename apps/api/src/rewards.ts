import type { MatchReport } from '@dead-noon/protocol';

type Mode = MatchReport['mode'];
type ReportedPlayer = MatchReport['players'][number];

const PROVISIONAL_MATCHES = 10;

/** Elo change for one player. New accounts move faster until their level is known. */
export function ratingChange(own: number, rival: number, score: number, playedRanked: number): number {
  const expected = 1 / (1 + 10 ** ((rival - own) / 400));
  return Math.round((playedRanked < PROVISIONAL_MATCHES ? 48 : 24) * (score - expected));
}

const WIN: Record<Mode, number> = { private: 6, wanted: 10, tournament: 15, ranked: 20 };

/** Reputation only unlocks cosmetics. Losing still pays a little; walking away pays nothing. */
export function reputationFor(player: ReportedPlayer, report: MatchReport): number {
  if (report.reason === 'FORFEIT' && !player.won) return 0;
  if (player.shots === 0 && !player.won) return 0;
  const base = WIN[report.mode];
  return player.won
    ? base + Math.min(5, player.headshots) + Math.min(3, player.finishers) * 2
    : Math.floor(base / 4) + Math.min(5, player.headshots);
}
