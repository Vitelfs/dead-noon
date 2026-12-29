import { OUTLAW_MODE_RULES } from '@dead-noon/game-core';
import {
  OUTLAW_LIMITS,
  OUTLAW_MAP_IDS,
  OUTLAW_MODES,
  type OutlawMatchSettings,
} from '@dead-noon/shared-types';
import { Slider } from '@dead-noon/ui';
import { Choice } from './Choice.tsx';
import { OUTLAW_MAPS, OUTLAW_MODE_NAMES, plural } from './labels.ts';

/** What is played in a town: chosen when the room is created, and by its host afterwards. */
export function MatchSettingsForm({
  value,
  onChange,
}: {
  value: OutlawMatchSettings;
  onChange: (value: OutlawMatchSettings) => void;
}) {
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
    <div className="space-y-3" data-testid="match-settings">
      <Choice
        label="Modo de jogo"
        value={value.mode}
        options={OUTLAW_MODES.map((m) => [m, OUTLAW_MODE_NAMES[m].name] as const)}
        onChange={(mode) => onChange({ ...value, mode, ...OUTLAW_MODE_RULES[mode].defaults })}
      />
      <p className="text-lg leading-snug text-bone/85">{OUTLAW_MODE_NAMES[value.mode].hint}</p>
      <Choice
        label="Mapa"
        columns={2}
        value={value.map}
        options={OUTLAW_MAP_IDS.map((m) => [m, OUTLAW_MAPS[m].name] as const)}
        onChange={(map) => onChange({ ...value, map })}
      />
      <p className="text-lg leading-snug text-bone/85">{OUTLAW_MAPS[value.map].hint}</p>
      {amount('rounds', 'Rounds', value.rounds === 1 ? 'Único' : `Melhor de ${value.rounds}`)}
      {amount('killLimit', 'Eliminações por round', String(value.killLimit))}
      {amount('minutes', 'Tempo do round', plural(value.minutes, 'minuto', 'minutos'))}
    </div>
  );
}
