import { Button, Fit } from '@dead-noon/ui';
import { useNavigate } from '@tanstack/react-router';
import { type ReactNode, useEffect } from 'react';
import { useGame } from '../game/useGame.ts';

/** Page over the menu scene. It fills the window and never scrolls. */
export function Sheet({
  title,
  back = { to: '/', label: 'Voltar ao menu' },
  children,
}: {
  title: string;
  back?: { to: '/' | '/salas' | '/outlaw'; label: string };
  children: ReactNode;
}) {
  const game = useGame();
  const navigate = useNavigate();
  useEffect(() => game.showMenu(), [game]);
  return (
    <Fit className="bg-ink/80" inner="flex flex-col">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col p-6">
        <header className="mb-4 flex items-center justify-between gap-4">
          <h1 className="font-display text-5xl">{title}</h1>
          <Button onClick={() => navigate({ to: back.to })}>{back.label}</Button>
        </header>
        {children}
      </div>
    </Fit>
  );
}
