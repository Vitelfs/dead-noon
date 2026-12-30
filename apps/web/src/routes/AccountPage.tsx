import { cosmeticName } from '@dead-noon/game-core';
import type { HistoryEntry, PlayerProfile } from '@dead-noon/protocol';
import { Button, Paged } from '@dead-noon/ui';
import { useQuery } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { accountQuery, api, historyQuery } from '../api.ts';
import { Sheet } from '../components/Sheet.tsx';
import { ARENA_NAMES, MODE_NAMES } from '../components/labels.ts';

const number = new Intl.NumberFormat('pt-BR');
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

function EnterForm() {
  const [kind, setKind] = useState<'login' | 'register'>('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const register = kind === 'register';

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      await api.enter(kind, {
        username: String(data.get('username')).trim(),
        password: String(data.get('password')),
      });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível entrar');
      setBusy(false);
    }
  };
  const field =
    'mt-1 block w-full border-b-2 border-bone/50 bg-ink/60 px-2 py-1 text-2xl outline-none focus:border-brass';

  return (
    <form onSubmit={submit} className="max-w-sm space-y-5">
      <p className="text-xl">
        {register
          ? 'A conta guarda estatísticas, histórico, ranking e o que você desbloquear.'
          : 'Você também pode jogar como convidado, sem conta.'}
      </p>
      <label className="block text-lg font-semibold">
        Nome
        <input
          name="username"
          required
          minLength={3}
          maxLength={16}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          className={field}
        />
      </label>
      <label className="block text-lg font-semibold">
        Senha
        <input
          name="password"
          type="password"
          required
          minLength={8}
          maxLength={128}
          autoComplete={register ? 'new-password' : 'current-password'}
          className={field}
        />
        {register && (
          <span className="mt-1 block text-base font-medium text-bone/80">No mínimo 8 caracteres</span>
        )}
      </label>
      {error && (
        <p role="alert" className="text-lg font-semibold text-brass">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" disabled={busy}>
          {register ? 'Criar conta' : 'Entrar'}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setKind(register ? 'login' : 'register');
            setError('');
          }}
        >
          {register ? 'Já tenho conta' : 'Criar uma conta'}
        </Button>
      </div>
    </form>
  );
}

function Poster({ profile }: { profile: PlayerProfile }) {
  return (
    <section
      aria-label="Cartaz de procurado"
      className="w-full max-w-72 -rotate-1 self-start bg-[#dcc394] px-6 py-7 text-center text-ink shadow-[0_10px_30px_rgb(0_0_0/0.5)]"
    >
      <p className="font-display text-[2.6rem] leading-none">Procurado</p>
      <p className="mt-2 border-y-2 border-ink/70 py-1 text-lg font-bold">Vivo ou morto</p>
      <p className="mt-5 font-display text-3xl leading-tight break-words">{profile.username}</p>
      <p className="mt-1 text-xl font-semibold">{cosmeticName('title', profile.cosmetics.title)}</p>
      <p className="mt-6 text-lg font-semibold">Recompensa</p>
      <p className="font-display text-4xl leading-none">$ {number.format(50 + profile.reputation * 10)}</p>
    </section>
  );
}

function reasonText(m: HistoryEntry): string {
  if (m.reason === 'FORFEIT') return m.won ? 'Vitória por abandono' : 'Abandono';
  return m.draw ? 'Empate' : m.won ? 'Vitória' : 'Derrota';
}

function Profile({ profile }: { profile: PlayerProfile }) {
  const { stats } = profile;
  const history = useQuery(historyQuery(profile.username));
  const rows: [string, string][] = [
    ['Reputação', number.format(profile.reputation)],
    ['Ranking', profile.rankedMatches ? number.format(profile.rating) : 'Sem partidas ranqueadas'],
    ['Partidas', number.format(stats.matches)],
    ['Vitórias', stats.matches ? `${stats.wins} (${Math.round((100 * stats.wins) / stats.matches)}%)` : '0'],
    ['Precisão', stats.shots ? `${Math.round((100 * stats.hits) / stats.shots)}%` : '-'],
    ['Tiros na cabeça', number.format(stats.headshots)],
    ['Finalizações', number.format(stats.finishers)],
    ['Melhor saque', stats.bestReactionMs === null ? '-' : `${stats.bestReactionMs} ms`],
  ];
  return (
    <div className="flex flex-1 gap-10">
      <div className="flex w-72 shrink-0 flex-col justify-between gap-6">
        <Poster profile={profile} />
        <Button className="self-start" onClick={() => void api.logout().catch(console.error)}>
          Sair da conta
        </Button>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <dl className="grid grid-cols-[auto_1fr_auto_1fr] content-start gap-x-6 gap-y-1 text-xl">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-bone/85">{label}</dt>
              <dd className="font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <h2 className="mt-6 mb-2 font-display text-3xl">Últimas partidas</h2>
        {history.isError && <p className="text-xl">Não foi possível carregar o histórico.</p>}
        {history.data?.length === 0 && (
          <p className="text-xl">Nenhuma ainda. Duelos online entram aqui; o treinamento não conta.</p>
        )}
        {history.data && history.data.length > 0 && (
          <Paged items={history.data} rowHeight={33} head={34}>
            {(shown) => (
              <table className="w-full text-left text-base tabular-nums" data-testid="history">
                <thead className="border-b border-bone/30">
                  <tr>
                    {['Resultado', 'Placar', 'Adversário', 'Modo', 'Cenário', 'Ganhos', 'Quando'].map((h) => (
                      <th key={h} scope="col" className="py-1 pr-5 font-bold whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shown.map((m) => (
                    <tr key={m.id} className="border-b border-bone/10 whitespace-nowrap">
                      <td className={m.won ? 'py-1 pr-5 font-bold text-brass' : 'py-1 pr-5'}>
                        {reasonText(m)}
                      </td>
                      <td className="pr-5">
                        {m.roundsWon} a {m.roundsLost}
                      </td>
                      <td className="pr-5">{m.opponent}</td>
                      <td className="pr-5">{MODE_NAMES[m.mode]}</td>
                      <td className="pr-5">{ARENA_NAMES[m.arena as keyof typeof ARENA_NAMES]}</td>
                      <td className="pr-5">
                        +{m.reputation}
                        {m.ratingChange !== null &&
                          ` / ${m.ratingChange > 0 ? '+' : ''}${m.ratingChange} no ranking`}
                      </td>
                      <td>{date.format(new Date(m.endedAt))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Paged>
        )}
      </div>
    </div>
  );
}

export function AccountPage() {
  const { data, isPending, isError, refetch } = useQuery(accountQuery);
  return (
    <Sheet title={data ? data.username : 'Conta'}>
      {isPending ? (
        <p className="text-xl">Carregando…</p>
      ) : isError ? (
        <div>
          <p className="max-w-lg text-xl">
            O serviço de contas não respondeu. Duelos por código e treinamento funcionam sem ele.
          </p>
          <Button className="mt-4" onClick={() => void refetch()}>
            Tentar de novo
          </Button>
        </div>
      ) : data ? (
        <Profile profile={data} />
      ) : (
        <EnterForm />
      )}
    </Sheet>
  );
}
