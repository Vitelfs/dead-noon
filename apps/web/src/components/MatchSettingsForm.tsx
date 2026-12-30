import { OUTLAW_MODE_RULES, sizesFor } from '@dead-noon/game-core';
import {
  MAP_SIZES,
  OUTLAW_LIMITS,
  OUTLAW_MODES,
  type OutlawMatchSettings,
  ROOM_SIZES,
} from '@dead-noon/shared-types';
import { cn, Slider } from '@dead-noon/ui';
import type { ReactNode } from 'react';
import { Choice } from './Choice.tsx';
import { MapPicker } from './MapPicture.tsx';
import { MAP_SIZE_NAMES, OUTLAW_MODE_NAMES, plural } from './labels.ts';

/**
 * What is played in a town: chosen when the room is created, and by its host afterwards. Towns on the
 * left, and everything else on the right, where `children` go too.
 */
export function MatchSettingsForm({
  value,
  onChange,
  people = 1,
  children,
}: {
  value: OutlawMatchSettings;
  onChange: (value: OutlawMatchSettings) => void;
  /** Already in the room. Its places cannot be fewer. */
  people?: number;
  children?: ReactNode;
}) {
  const suited = sizesFor(value.players);
  const sizes = suited.map((s) => MAP_SIZE_NAMES[s].toLowerCase()).join(' ou ');
  const amount = (key: keyof typeof OUTLAW_LIMITS, label: string, text: string) => (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 text-lg">
      <span className="font-semibold">{label}</span>
      <span className="tabular-nums" data-testid={`match-${key}`}>
        {text}
      </span>
      <div className="col-span-2">
        <Slider
          aria-label={label}
          value={[value[key]]}
          {...OUTLAW_LIMITS[key]}
          onValueChange={([v]) => onChange({ ...value, [key]: v! })}
        />
      </div>
    </div>
  );
  return (
    <div
      className="grid flex-1 grid-cols-[minmax(0,1.7fr)_minmax(20rem,1fr)] gap-8"
      data-testid="match-settings"
    >
      <div className="flex flex-col">
        <MapPicker value={value.map} onChange={(map) => onChange({ ...value, map })} />
      </div>
      <div className="flex flex-col gap-3">
        <Choice
          label="Modo de jogo"
          value={value.mode}
          options={OUTLAW_MODES.map((m) => [m, OUTLAW_MODE_NAMES[m].name] as const)}
          onChange={(mode) => onChange({ ...value, mode, ...OUTLAW_MODE_RULES[mode].defaults })}
        />
        <p className="text-lg leading-snug text-bone/85">{OUTLAW_MODE_NAMES[value.mode].hint}</p>
        <div className="text-lg">
          <p className="mb-1 font-semibold">Jogadores, com os bots</p>
          <Choice
            label="Jogadores"
            value={String(value.players)}
            options={ROOM_SIZES.map((n) => [String(n), String(n)] as const)}
            disabled={(n) => Number(n) < people}
            onChange={(n) => {
              const players = ROOM_SIZES.find((s) => s === Number(n))!;
              const fits = sizesFor(players);
              onChange({ ...value, players, size: fits.includes(value.size) ? value.size : fits[0]! });
            }}
          />
        </div>
        <div className="text-lg">
          <p className="mb-1 font-semibold">Tamanho do mapa</p>
          <Choice
            label="Tamanho do mapa"
            value={value.size}
            options={MAP_SIZES.map((s) => [s, MAP_SIZE_NAMES[s]] as const)}
            onChange={(size) => onChange({ ...value, size })}
          />
          <p
            className={cn('mt-1 text-base', suited.includes(value.size) ? 'text-bone/75' : 'text-brass')}
            data-testid="map-advice"
          >
            Recomendado para {value.players}: {sizes}.
          </p>
        </div>
        {amount('rounds', 'Rounds', value.rounds === 1 ? 'Único' : `Melhor de ${value.rounds}`)}
        {amount('pointLimit', 'Pontos por round', String(value.pointLimit))}
        {amount('minutes', 'Tempo do round', plural(value.minutes, 'minuto', 'minutos'))}
        {children}
      </div>
    </div>
  );
}
