import { cosmeticName } from '@dead-noon/game-core';
import { Button, cn, Paged } from '@dead-noon/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { accountQuery, leaderboardQuery } from '../api.ts';
import { Sheet } from '../components/Sheet.tsx';

const ORDERS = [
  ['rating', 'Duelos ranqueados'],
  ['reputation', 'Reputação'],
] as const;

export function RankingPage() {
  const [by, setBy] = useState<'rating' | 'reputation'>('rating');
  const { data, isError, isPending } = useQuery(leaderboardQuery(by));
  const me = useQuery(accountQuery).data?.username;
  return (
    <Sheet title="Ranking">
      <div className="mb-4 flex gap-2" role="group" aria-label="Ordenar por">
        {ORDERS.map(([id, label]) => (
          <Button
            key={id}
            aria-pressed={by === id}
            className={cn(by === id && 'border-brass bg-brass/25')}
            onClick={() => setBy(id)}
          >
            {label}
          </Button>
        ))}
      </div>
      {isPending && <p className="text-xl">Carregando…</p>}
      {isError && <p className="text-xl">O serviço de contas não respondeu. Tente de novo em instantes.</p>}
      {data?.length === 0 && (
        <p className="text-xl">Ninguém por aqui ainda. Vença um duelo contra outra conta e abra a lista.</p>
      )}
      {data && data.length > 0 && (
        <Paged items={data} rowHeight={37} head={38}>
          {(rows, first) => (
            <table className="w-full min-w-lg text-left text-xl tabular-nums" data-testid="leaderboard">
              <thead className="border-b border-bone/30">
                <tr>
                  <th scope="col" className="py-1 pr-4">
                    #
                  </th>
                  <th scope="col">Pistoleiro</th>
                  <th scope="col">Título</th>
                  <th scope="col" className="text-right">
                    Vitórias
                  </th>
                  <th scope="col" className="text-right">
                    {by === 'rating' ? 'Pontos' : 'Reputação'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p, i) => (
                  <tr
                    key={p.username}
                    className={cn('border-b border-bone/10', p.username === me && 'font-bold text-brass')}
                  >
                    <td className="py-1 pr-4">{first + i + 1}</td>
                    <td>{p.username}</td>
                    <td>{cosmeticName('title', p.title)}</td>
                    <td className="text-right">
                      {p.wins} de {p.matches}
                    </td>
                    <td className="text-right font-bold">{by === 'rating' ? p.rating : p.reputation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Paged>
      )}
    </Sheet>
  );
}
