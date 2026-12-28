import { WEAPONS } from '@dead-noon/game-core';
import { CHARACTER_IDS, type CharacterId, WEAPON_IDS, type WeaponId } from '@dead-noon/shared-types';
import { cn } from '@dead-noon/ui';
import { type ReactNode, useEffect, useState } from 'react';
import type { Portrait } from '../game/core/Portraits.ts';
import { useGame } from '../game/useGame.ts';
import { CHARACTER_NAMES, weaponTraits } from './labels.ts';

/** One option with its thumbnail. */
export function Tile({
  portrait,
  name,
  note,
  selected,
  disabled,
  compact,
  onClick,
}: {
  portrait: Portrait;
  name: string;
  note?: ReactNode;
  selected: boolean;
  disabled?: boolean | undefined;
  compact?: boolean | undefined;
  onClick: () => void;
}) {
  const game = useGame();
  const [image, setImage] = useState('');
  // The description, not the object, tells whether the picture changed.
  const wanted = JSON.stringify(portrait);
  useEffect(() => {
    let current = true;
    void game.portrait(JSON.parse(wanted) as Portrait).then((src) => current && setImage(src));
    return () => void (current = false);
  }, [game, wanted]);
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={compact ? name : undefined}
      title={compact ? name : undefined}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'group relative flex flex-col border-2 border-transparent bg-ink/60 text-center text-bone/80 outline-none transition-colors hover:bg-ink/85 hover:text-bone focus-visible:border-bone aria-pressed:border-brass aria-pressed:bg-ink/85 aria-pressed:text-bone disabled:pointer-events-none',
        !compact && 'pb-1.5',
      )}
    >
      <span className="block aspect-square w-full overflow-hidden">
        {image && <img src={image} alt="" draggable={false} className="size-full" />}
      </span>
      {!compact && <span className="px-1 text-base leading-tight font-semibold">{name}</span>}
      {note}
    </button>
  );
}

interface PickerProps<T> {
  value: T;
  disabled?: boolean;
  /** Pictures only, for the lobby. */
  compact?: boolean;
  onChange: (id: T) => void;
}
export const TILES = 'grid grid-cols-4 gap-2 sm:grid-cols-6';

export function CharacterPicker({ value, disabled, compact, onChange }: PickerProps<CharacterId>) {
  return (
    <div
      className={compact ? 'grid grid-cols-6 gap-1.5 sm:grid-cols-12' : TILES}
      role="group"
      aria-label="Personagem"
    >
      {CHARACTER_IDS.map((id) => (
        <Tile
          key={id}
          portrait={{ kind: 'bust', look: { character: id, weapon: 'classic' } }}
          name={CHARACTER_NAMES[id]}
          selected={id === value}
          disabled={disabled}
          compact={compact}
          onClick={() => onChange(id)}
        />
      ))}
    </div>
  );
}

export function WeaponPicker({
  value,
  disabled,
  compact,
  finish = 'default',
  onChange,
}: PickerProps<WeaponId> & { finish?: string }) {
  return (
    <div className={compact ? 'grid grid-cols-6 gap-1.5' : TILES} role="group" aria-label="Arma">
      {WEAPON_IDS.map((id) => (
        <Tile
          key={id}
          portrait={{ kind: 'gun', weapon: id, finish }}
          name={WEAPONS[id].name}
          selected={id === value}
          disabled={disabled}
          compact={compact}
          onClick={() => onChange(id)}
        />
      ))}
    </div>
  );
}

export function WeaponDetails({ id }: { id: WeaponId }) {
  const weapon = WEAPONS[id];
  return (
    <div className="on-scene">
      <p className="text-lg leading-snug">
        <b>{weapon.name}.</b> {weapon.tagline}
      </p>
      <dl className="mt-1.5 grid max-w-xs grid-cols-[auto_1fr] items-center gap-x-4 text-base leading-snug">
        {weaponTraits(weapon).map(([label, level]) => (
          <div key={label} className="contents">
            <dt>{label}</dt>
            <dd className="h-1 bg-ink/60" aria-label={`${Math.round(level * 5)} de 5`}>
              <div
                className="h-full bg-brass transition-[width] duration-300"
                style={{ width: `${level * 100}%` }}
              />
            </dd>
          </div>
        ))}
        <dt>Tambor</dt>
        <dd>{weapon.magazineCapacity} balas</dd>
      </dl>
    </div>
  );
}
