import { OTHER_MODE, ROOM_PASSWORD_LENGTH, WRONG_PASSWORD } from '@dead-noon/protocol';
import { Button } from '@dead-noon/ui';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Hud } from '../components/Hud.tsx';
import { Lobby } from '../components/Lobby.tsx';
import { Results } from '../components/Results.tsx';
import { useGame } from '../game/useGame.ts';
import { useMatch } from '../stores/match.ts';

export function Notice({ text, onLeave }: { text: string; onLeave?: () => void }) {
  return (
    <div className="absolute inset-0 grid place-items-center bg-ink/70 p-6 text-center" role="status">
      <div>
        <p className="max-w-md text-2xl font-semibold">{text}</p>
        {onLeave && (
          <Button className="mt-5" onClick={onLeave}>
            Voltar ao menu
          </Button>
        )}
      </div>
    </div>
  );
}

function MatchScreen({ waiting }: { waiting: string }) {
  const game = useGame();
  const navigate = useNavigate();
  const { match, connection } = useMatch();
  const leave = () => {
    game.leave();
    void navigate({ to: '/' });
  };

  if (connection === 'closed') return <Notice text="A conexão com a sala foi encerrada." onLeave={leave} />;
  if (!match) return <Notice text={waiting} />;
  const { phase } = match;
  return (
    <>
      {phase === 'WAITING_FOR_PLAYERS' || phase === 'CHARACTER_SELECTION' ? (
        <Lobby match={match} onLeave={leave} />
      ) : phase === 'MATCH_END' ? (
        <Results match={match} onLeave={leave} />
      ) : (
        <Hud match={match} />
      )}
      {connection === 'reconnecting' && <Notice text="Conexão perdida. Tentando voltar ao duelo…" />}
    </>
  );
}

export function TrainingPage() {
  const game = useGame();
  useEffect(() => {
    game.startTraining();
    // The click that opened this page counts as the gesture browsers require.
    game.lockPointer();
    return () => game.leave();
  }, [game]);
  return <MatchScreen waiting="Preparando o duelo…" />;
}

export function PasswordForm({
  wrong,
  onSubmit,
  onLeave,
}: {
  wrong: boolean;
  onSubmit: (password: string) => void;
  onLeave: () => void;
}) {
  return (
    <div className="absolute inset-0 grid place-items-center overflow-y-auto bg-ink/80 p-6">
      <form
        className="w-full max-w-sm space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(String(new FormData(e.currentTarget).get('password')));
        }}
      >
        <h1 className="font-display text-4xl">Sala privada</h1>
        <label className="block text-lg font-semibold">
          Senha da sala
          <input
            name="password"
            required
            autoFocus
            maxLength={ROOM_PASSWORD_LENGTH}
            autoComplete="off"
            spellCheck={false}
            className="mt-1 block w-full border-b-2 border-bone/50 bg-ink/60 px-2 py-1 text-2xl outline-none focus:border-brass"
          />
        </label>
        {wrong && (
          <p role="alert" className="text-lg font-semibold text-brass">
            Senha incorreta. Confira com quem criou a sala.
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" variant="primary">
            Entrar
          </Button>
          <Button onClick={onLeave}>Voltar</Button>
        </div>
      </form>
    </div>
  );
}

export function DuelPage({ code }: { code: string }) {
  const game = useGame();
  const navigate = useNavigate();
  const [error, setError] = useState<'password' | 'closed' | null>(null);
  /** A new object for each attempt, so that trying the same password again still counts. */
  const [attempt, setAttempt] = useState<{ password?: string }>({});

  useEffect(() => {
    let cancelled = false;
    // Does nothing when this room was just created from the menu.
    game.joinRoom(code, attempt.password).then(
      () => cancelled && game.leave(),
      (e: unknown) => {
        if (cancelled) return;
        const reason = (e as { code?: number }).code;
        if (reason === OTHER_MODE)
          return void navigate({ to: '/outlaw/$code', params: { code }, replace: true });
        const locked = reason === WRONG_PASSWORD;
        if (!locked) console.error(e);
        setError(locked ? 'password' : 'closed');
      },
    );
    return () => {
      cancelled = true;
      game.leave();
    };
  }, [game, code, attempt, navigate]);

  if (error === 'password') {
    return (
      <PasswordForm
        wrong={attempt.password !== undefined}
        onSubmit={(password) => {
          setError(null);
          setAttempt({ password });
        }}
        onLeave={() => void navigate({ to: '/salas' })}
      />
    );
  }
  if (error) {
    return (
      <Notice
        text={`Não foi possível entrar na sala ${code}. Ela pode estar cheia, encerrada ou o código estar errado.`}
        onLeave={() => void navigate({ to: '/' })}
      />
    );
  }
  return <MatchScreen waiting="Entrando na sala…" />;
}
