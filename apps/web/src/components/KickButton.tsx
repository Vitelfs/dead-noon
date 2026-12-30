import { cn } from '@dead-noon/ui';
import { useEffect, useState } from 'react';
import { useGame } from '../game/useGame.ts';
import type { OutlawRow } from '../stores/outlaw.ts';

/** People only leave on the second click, so that nobody is sent away by accident. */
export function KickButton({ player: { id, name, bot } }: { player: OutlawRow }) {
  const game = useGame();
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const timer = setTimeout(() => setSure(false), 3000);
    return () => clearTimeout(timer);
  }, [sure]);
  return (
    <button
      type="button"
      aria-label={`${sure ? 'Confirmar: expulsar' : bot ? 'Tirar' : 'Expulsar'} ${name}`}
      className={cn(
        'border px-2 text-base leading-snug font-semibold whitespace-nowrap hover:border-ember hover:text-ember',
        sure ? 'border-ember text-ember' : 'border-bone/40 text-bone/85',
      )}
      onClick={() => (bot || sure ? game.outlaw?.kick(id) : setSure(true))}
    >
      {bot ? 'Tirar' : sure ? 'Confirmar?' : 'Expulsar'}
    </button>
  );
}
