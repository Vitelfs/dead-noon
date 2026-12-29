import { GUN_IDS, type GunId } from '@dead-noon/shared-types';
import { cn } from '@dead-noon/ui';
import { useEffect, useState } from 'react';
import { useGame } from '../game/useGame.ts';
import { GUN_NAMES } from './labels.ts';

function useGunImage(gun: GunId): string {
  const game = useGame();
  const [image, setImage] = useState('');
  useEffect(() => {
    let current = true;
    void game.portrait({ kind: 'arm', gun }).then((src) => current && setImage(src));
    return () => {
      current = false;
    };
  }, [game, gun]);
  return image;
}

function Option({ gun, index, chosen }: { gun: GunId; index: number; chosen: boolean }) {
  const game = useGame();
  const image = useGunImage(gun);
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={() => game.outlaw?.chooseGun(gun)}
      className={cn(
        'pointer-events-auto relative flex w-24 flex-col items-center border-2 bg-ink/70 px-1 pb-1.5 text-bone transition-colors',
        chosen ? 'border-brass' : 'border-bone/25 hover:border-bone/70',
      )}
    >
      <kbd className="absolute top-1 left-1.5 font-sans text-lg leading-none font-bold text-brass">
        {index + 1}
      </kbd>
      <span className="h-14 w-full overflow-hidden" aria-hidden>
        {image && <img src={image} alt="" className="-mt-4 size-22 max-w-none" draggable={false} />}
      </span>
      <span className={cn('text-sm leading-tight font-semibold', chosen && 'text-brass')}>
        {GUN_NAMES[gun]}
      </span>
    </button>
  );
}

/** Gun of the next life. The mouse may still be captured, so the number keys work too. */
export function GunPicker({ value, className }: { value: GunId; className?: string }) {
  return (
    <div
      className={cn('flex flex-wrap justify-center gap-2', className)}
      role="group"
      aria-label="Escolher arma"
      data-testid="gun-picker"
    >
      {GUN_IDS.map((gun, i) => (
        <Option key={gun} gun={gun} index={i} chosen={gun === value} />
      ))}
    </div>
  );
}
