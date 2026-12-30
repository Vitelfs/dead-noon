import { Outlet, useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { SettingsDialog } from '../components/SettingsDialog.tsx';
import type { GameClient } from '../game/core/GameClient.ts';
import { GameContext } from '../game/useGame.ts';
import { useMatch } from '../stores/match.ts';
import { useOutlaw } from '../stores/outlaw.ts';

/** Keeps one canvas alive behind every route, so navigating never rebuilds the scene. */
export function Shell() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [game, setGame] = useState<GameClient | null>(null);
  const [failed, setFailed] = useState<'webgl' | 'other' | null>(null);
  const inDuel = useMatch((s) => s.match !== null);
  const inTown = useOutlaw((s) => s.ui !== null);
  const inMatch = inDuel || inTown;
  const navigate = useNavigate();

  useEffect(() => {
    let client: GameClient | null = null;
    let cancelled = false;
    void (async () => {
      try {
        // The 3D engine is loaded apart from the interface shell.
        const { GameClient } = await import('../game/core/GameClient.ts');
        if (cancelled) return;
        client = new GameClient(canvas.current!);
        await client.start();
        if (!cancelled) setGame(client);
      } catch (error) {
        console.error(error);
        // Any other mistake would send people looking for a problem that their browser does not have.
        setFailed(document.createElement('canvas').getContext('webgl2') ? 'other' : 'webgl');
      }
    })();
    return () => {
      cancelled = true;
      client?.dispose();
    };
  }, []);

  return (
    <main className="relative h-full overflow-hidden">
      <canvas ref={canvas} className="block h-full w-full" aria-label="Cena do duelo em Dustfall" />
      {game ? (
        <GameContext value={game}>
          <Outlet />
          <SettingsDialog
            onQuit={
              inMatch
                ? () => {
                    game.leave();
                    void navigate({ to: '/' });
                  }
                : null
            }
          />
        </GameContext>
      ) : (
        <div className="absolute inset-0 grid place-items-center bg-ink p-6 text-center" role="status">
          {failed ? (
            <p className="max-w-md text-xl">
              {failed === 'webgl'
                ? 'Não foi possível iniciar o jogo. Ele precisa de WebGL 2: atualize o navegador ou ative a aceleração gráfica.'
                : 'O jogo não carregou por inteiro. Recarregue a página para tentar de novo.'}
            </p>
          ) : (
            <p className="font-display text-3xl">Chegando em Dustfall…</p>
          )}
        </div>
      )}
    </main>
  );
}
