import { Button } from '@dead-noon/ui';
import { useNavigate } from '@tanstack/react-router';
import { type ReactNode, useEffect } from 'react';
import { useGame } from '../game/useGame.ts';

/** Scrolling page over the menu scene. */
export function Sheet({ title, children }: { title: string; children: ReactNode }) {
  const game = useGame();
  const navigate = useNavigate();
  useEffect(() => game.showMenu(), [game]);
  return (
    <div className="absolute inset-0 overflow-y-auto bg-ink/80">
      <div className="mx-auto max-w-5xl p-6">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-display text-5xl">{title}</h1>
          <Button onClick={() => navigate({ to: '/' })}>Voltar ao menu</Button>
        </header>
        {children}
      </div>
    </div>
  );
}
