import { Button } from '@dead-noon/ui';
import type { PlayerStats } from '@dead-noon/shared-types';
import { useEffect } from 'react';
import { api } from '../api.ts';
import { useGame } from '../game/useGame.ts';
import { type UiMatch, useMatch } from '../stores/match.ts';
import { Standings } from './Crowd.tsx';

const ms = (v: number) => (v > 0 ? `${Math.round(v)} ms` : '-');
const ROWS: [string, (s: PlayerStats, rounds: number) => string][] = [
  ['Rodadas vencidas', (_, rounds) => String(rounds)],
  ['Melhor saque', (s) => ms(s.bestReaction)],
  ['Saque médio', (s) => ms(s.reactions ? s.totalReaction / s.reactions : 0)],
  ['Disparos', (s) => String(s.shots)],
  ['Precisão', (s) => (s.shots ? `${Math.round((100 * s.hits) / s.shots)}%` : '-')],
  ['Tiros na cabeça', (s) => String(s.headshots)],
  ['Finalizações', (s) => String(s.finishers)],
];

export function Results({ match, onLeave }: { match: UiMatch; onLeave: () => void }) {
  const game = useGame();
  const reward = useMatch((s) => s.reward);
  useEffect(() => {
    if (reward) api.refresh();
  }, [reward]);
  const me = match.players.find((p) => p.id === match.localId);
  const other = me && match.players.find((p) => p !== me);
  const players = me ? (other ? [me, other] : [me]) : match.players;
  const winner = match.players.find((p) => p.id === match.matchWinnerId);
  const crowded = match.mode === 'wanted' || match.mode === 'tournament';
  const won = match.matchWinnerId === match.localId;
  const title = !match.matchWinnerId
    ? 'Empate'
    : !me
      ? `${winner?.name ?? 'Ninguém'} vence`
      : won
        ? 'Vitória'
        : 'Derrota';
  const best = Math.min(...players.map((p) => p.stats.bestReaction || Infinity));
  const fastest = players.find((p) => p.stats.bestReaction === best);

  return (
    <div
      className="absolute inset-0 overflow-y-auto bg-linear-to-r from-ink/85 via-ink/45 to-transparent"
      data-testid="results"
    >
      <div className="flex min-h-full max-w-lg flex-col justify-center p-8 sm:pl-14">
        <h2 className="on-scene font-display text-[clamp(3rem,8vw,6rem)] leading-none">{title}</h2>
        <p className="on-scene mt-2 text-xl">
          {match.roundReason === 'FORFEIT'
            ? me
              ? won
                ? 'O adversário abandonou o duelo.'
                : 'O duelo foi encerrado.'
              : 'O duelo terminou em abandono.'
            : fastest && `Saque mais rápido da partida: ${fastest.name}, ${ms(best)}`}
        </p>
        {reward && (
          <p className="on-scene mt-2 text-xl font-semibold text-brass" data-testid="reward">
            {reward.reputation > 0 ? `+${reward.reputation} de reputação` : 'Sem reputação neste duelo'}
            {reward.ratingAfter !== null &&
              reward.ratingBefore !== null &&
              `. Ranking: ${reward.ratingBefore} → ${reward.ratingAfter}`}
          </p>
        )}
        <table className="on-scene mt-6 w-full text-xl tabular-nums">
          <thead>
            <tr className="border-b border-bone/30">
              <td />
              {players.map((p) => (
                <th key={p.id} scope="col" className="max-w-36 truncate py-1 pl-4 text-right font-bold">
                  {p.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([label, value]) => (
              <tr key={label}>
                <th scope="row" className="py-1 text-left font-medium">
                  {label}
                </th>
                {players.map((p) => (
                  <td key={p.id} className="pl-4 text-right font-semibold">
                    {value(p.stats, p.roundsWon)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {crowded && (
          <div className="mt-6">
            <Standings match={match} />
            <p className="on-scene mt-2 text-lg">O próximo duelo começa em instantes.</p>
          </div>
        )}
        <div className="mt-8 flex flex-wrap items-center gap-3">
          {me && !crowded && match.mode !== 'ranked' && (
            <Button
              variant="primary"
              disabled={!other || me.wantsRematch}
              onClick={() => game.send({ type: 'REMATCH_REQUEST' })}
            >
              {me.wantsRematch ? 'Esperando resposta…' : 'Revanche'}
            </Button>
          )}
          <Button onClick={onLeave}>Voltar ao menu</Button>
        </div>
        {other?.wantsRematch && !me?.wantsRematch && (
          <p className="on-scene mt-3 text-xl font-semibold text-brass">{other.name} quer revanche.</p>
        )}
      </div>
    </div>
  );
}
