import { OUTLAW_MAP_IDS, type OutlawMapId } from '@dead-noon/shared-types';
import { cn } from '@dead-noon/ui';
import { OUTLAW_MAPS } from './labels.ts';

/** Photograph of a town, taken by `pnpm maps:preview`. */
export function MapPicture({ map, className }: { map: OutlawMapId; className?: string }) {
  return (
    <img
      src={`/maps/${map}.webp`}
      alt=""
      width={640}
      height={360}
      className={cn('aspect-video w-full bg-ink object-cover', className)}
      data-testid={`map-${map}`}
    />
  );
}

/** Every town at the same time, as large as there is room for. */
export function MapPicker({ value, onChange }: { value: OutlawMapId; onChange: (map: OutlawMapId) => void }) {
  return (
    <div role="group" aria-label="Mapa" className="grid min-h-[26rem] flex-1 grid-cols-2 grid-rows-2 gap-3">
      {OUTLAW_MAP_IDS.map((map) => (
        <button
          key={map}
          type="button"
          aria-pressed={map === value}
          onClick={() => onChange(map)}
          className={cn(
            'group relative overflow-hidden border-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-brass',
            map === value ? 'border-brass' : 'border-bone/25 hover:border-bone/70',
          )}
        >
          <MapPicture
            map={map}
            className={cn(
              'absolute inset-0 aspect-auto h-full transition-opacity',
              map !== value && 'opacity-60 group-hover:opacity-100',
            )}
          />
          <span
            className={cn(
              'absolute inset-x-0 bottom-0 px-3 py-1.5 leading-tight',
              map === value ? 'bg-brass text-ink' : 'bg-ink/85 text-bone/85',
            )}
          >
            <span className="block text-xl font-bold">{OUTLAW_MAPS[map].name}</span>
            <span className="block text-base">{OUTLAW_MAPS[map].hint}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
