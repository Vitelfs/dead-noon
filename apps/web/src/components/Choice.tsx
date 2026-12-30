import { cn } from '@dead-noon/ui';

/** One of a few options, all in sight. */
export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  columns = options.length,
  disabled = () => false,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
  columns?: number;
  disabled?: (option: T) => boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="grid gap-px bg-bone/30 p-px"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {options.map(([id, text]) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === value}
          disabled={disabled(id)}
          onClick={() => onChange(id)}
          className={cn(
            'px-2 py-1.5 text-lg font-semibold outline-none focus-visible:ring-2 focus-visible:ring-brass disabled:text-bone/35',
            id === value ? 'bg-brass text-ink' : 'bg-ink/85 text-bone/80 hover:text-bone',
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
