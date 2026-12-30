import { GUNS, gunTraits, MELEES, meleeTraits } from '@dead-noon/game-core';
import type { GunId, HeldId, MeleeId } from '@dead-noon/shared-types';
import { cn } from '@dead-noon/ui';
import { GUN_NAMES, plural } from './labels.ts';

const TRAITS = [
  ['damage', 'Dano'],
  ['range', 'Alcance'],
  ['rate', 'Cadência'],
  ['accuracy', 'Precisão'],
  ['piercing', 'Perfuração'],
] as const;
const BLADE_TRAITS = [
  ['damage', 'Dano'],
  ['range', 'Alcance'],
  ['rate', 'Rapidez'],
  ['objects', 'Arrombar'],
] as const;
type Sheet = { bars: [label: string, level: number][]; facts: [label: string, value: string][] };
const decimal = (v: number) => v.toLocaleString('pt-BR');

function gunSheet(id: GunId): Sheet {
  const config = GUNS[id];
  const traits = gunTraits(config);
  return {
    bars: TRAITS.map(([key, label]) => [label, traits[key]]),
    facts: [
      ['Dano por tiro', config.pellets > 1 ? `${config.pellets} × ${config.damage}` : String(config.damage)],
      ['Pente', `${plural(config.capacity, 'bala', 'balas')}, ${config.magazines} de reserva`],
      ['Recarga', `${decimal(config.reloadTime)} s`],
      ['Cabeça mata com 1 tiro', `até ${config.headKill} m`],
    ],
  };
}

function bladeSheet(id: MeleeId): Sheet {
  const config = MELEES[id];
  const traits = meleeTraits(config);
  return {
    bars: BLADE_TRAITS.map(([key, label]) => [label, traits[key]]),
    facts: [
      ['Dano por golpe', String(config.damage)],
      ['Pelas costas', 'mata na hora'],
      ['Entre golpes', `${decimal(config.cooldown)} s`],
      ['Velocidade ao andar', `${config.mobility > 1 ? '+' : ''}${Math.round((config.mobility - 1) * 100)}%`],
    ],
  };
}

/** Everything here comes from the numbers that the server uses, so it never goes out of date. */
export function GunStats({
  gun,
  compact,
  stacked,
  className,
}: {
  gun: HeldId;
  /** Only the bars. */
  compact?: boolean;
  /** One column. */
  stacked?: boolean;
  className?: string;
}) {
  const { bars, facts } = gun in MELEES ? bladeSheet(gun as MeleeId) : gunSheet(gun as GunId);
  return (
    <div
      className={cn(
        'grid gap-x-6 bg-ink/70 px-3 py-2 text-left',
        !compact && !stacked && 'sm:grid-cols-2',
        className,
      )}
      data-testid="gun-stats"
      data-gun={gun}
    >
      {!compact && (
        <p className="text-lg leading-tight font-bold text-brass sm:col-span-full">{GUN_NAMES[gun]}</p>
      )}
      <dl>
        {bars.map(([label, level]) => (
          <div key={label} className="grid grid-cols-[5.5rem_1fr] items-center gap-2 text-base leading-snug">
            <dt>{label}</dt>
            <dd className="h-1.5 min-w-20 bg-bone/20" aria-label={`${Math.round(level * 10)} de 10`}>
              <i className="block h-full bg-brass" style={{ width: `${level * 100}%` }} />
            </dd>
          </div>
        ))}
      </dl>
      {!compact && (
        <dl>
          {facts.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3 text-base leading-snug">
              <dt className="text-bone/80">{label}</dt>
              <dd className="font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
