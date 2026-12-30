import { KICKED, OTHER_MODE, WRONG_PASSWORD } from '@dead-noon/protocol';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { OutlawHud } from '../components/OutlawHud.tsx';
import { OutlawLobby, OutlawResults } from '../components/OutlawLobby.tsx';
import { useGame } from '../game/useGame.ts';
import { useOutlaw } from '../stores/outlaw.ts';
import { Notice, PasswordForm } from './DuelPages.tsx';

export function OutlawPage({ code }: { code: string }) {
  const game = useGame();
  const navigate = useNavigate();
  const { ui, connection } = useOutlaw();
  const [error, setError] = useState<'password' | 'closed' | 'kicked' | null>(null);
  /** A new object for each attempt, so that trying the same password again still counts. */
  const [attempt, setAttempt] = useState<{ password?: string }>({});

  useEffect(() => {
    let cancelled = false;
    // Does nothing when this room was just created from the list.
    game.joinTown(code, attempt.password).then(
      () => cancelled && game.leave(),
      (e: unknown) => {
        if (cancelled) return;
        const reason = (e as { code?: number }).code;
        if (reason === OTHER_MODE)
          return void navigate({ to: '/duelo/$code', params: { code }, replace: true });
        const locked = reason === WRONG_PASSWORD;
        if (!locked) console.error(e);
        setError(locked ? 'password' : reason === KICKED ? 'kicked' : 'closed');
      },
    );
    return () => {
      cancelled = true;
      game.leave();
    };
  }, [game, code, attempt, navigate]);

  const leave = () => {
    game.leave();
    void navigate({ to: '/outlaw' });
  };

  if (error === 'password') {
    return (
      <PasswordForm
        wrong={attempt.password !== undefined}
        onSubmit={(password) => {
          setError(null);
          setAttempt({ password });
        }}
        onLeave={leave}
      />
    );
  }
  if (error === 'kicked' || connection === 'kicked')
    return <Notice text="Você foi expulso desta sala." onLeave={leave} />;
  if (error) {
    return (
      <Notice
        text={`Não foi possível entrar na sala ${code}. Ela pode estar cheia, encerrada ou o código estar errado.`}
        onLeave={leave}
      />
    );
  }
  if (connection === 'closed') return <Notice text="A conexão com a sala foi encerrada." onLeave={leave} />;
  if (!ui) return <Notice text="Cavalgando até a cidade…" />;
  return (
    <>
      {ui.phase === 'LOBBY' ? (
        <OutlawLobby ui={ui} onLeave={leave} />
      ) : ui.phase === 'ENDED' ? (
        <OutlawResults ui={ui} onLeave={leave} />
      ) : (
        <OutlawHud ui={ui} />
      )}
      {connection === 'reconnecting' && <Notice text="Conexão perdida. Tentando voltar à cidade…" />}
    </>
  );
}
