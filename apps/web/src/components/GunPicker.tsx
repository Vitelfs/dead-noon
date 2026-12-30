import { LOADOUT_GUNS } from '@dead-noon/game-core';
import { type GunId, type HeldId, MELEE_IDS, type MeleeId } from '@dead-noon/shared-types';
import { cn } from '@dead-noon/ui';
import { useEffect, useState } from 'react';
import { useGame } from '../game/useGame.ts';
import { GunStats } from './GunStats.tsx';
import { GUN_NAMES } from './labels.ts';

function useGunImage(gun: HeldId): string {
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

function Option({
  gun,
  index,
  chosen,
  onLook,
}: {
  gun: HeldId;
  index: number;
  chosen: boolean;
  onLook: (gun: HeldId | null) => void;
}) {
  const game = useGame();
  const image = useGunImage(gun);
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={() => game.outlaw?.chooseGun(gun)}
      onPointerEnter={() => onLook(gun)}
      onPointerLeave={() => onLook(null)}
      onFocus={() => onLook(gun)}
      onBlur={() => onLook(null)}
      className={cn(
        'pointer-events-auto relative flex w-22 flex-col items-center border-2 bg-ink/70 px-1 pb-1.5 text-bone transition-colors',
        chosen ? 'border-brass' : 'border-bone/25 hover:border-bone/70',
      )}
    >
      <kbd className="absolute top-1 left-1.5 font-sans text-lg leading-none font-bold text-brass">
        {index < 10 ? (index + 1) % 10 : '-'}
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

/**
 * Gun and blade of the next life. The mouse may still be captured, so the number keys work too. The numbers of
 * the gun under the mouse are shown here, unless `onLook` takes them somewhere else.
 */
export function GunPicker({
  value,
  blade,
  className,
  onLook,
}: {
  value: GunId;
  blade: MeleeId;
  className?: string;
  onLook?: (gun: HeldId | null) => void;
}) {
  const groups = [LOADOUT_GUNS, MELEE_IDS] as const;
  const [looked, setLooked] = useState<HeldId | null>(null);
  return (
    <div className={cn('flex flex-col items-center gap-2', className)}>
      {!onLook && <GunStats gun={looked ?? value} className="w-full max-w-xl" />}
      <div
        className="flex flex-wrap justify-center gap-x-5 gap-y-1.5"
        role="group"
        aria-label="Escolher arma"
        data-testid="gun-picker"
      >
        {groups.map((group, g) => (
          <div key={g} className="flex flex-wrap justify-center gap-1.5">
            {group.map((gun, i) => (
              <Option
                key={gun}
                gun={gun}
                index={g * LOADOUT_GUNS.length + i}
                chosen={gun === value || gun === blade}
                onLook={onLook ?? setLooked}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
