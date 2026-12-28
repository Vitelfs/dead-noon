export function Padlock({ label }: { label: string }) {
  return (
    <svg viewBox="0 0 12 14" className="h-3.5 shrink-0 fill-current" role="img" aria-label={label}>
      <path d="M2 6V4a4 4 0 0 1 8 0v2h1v8H1V6zm2 0h4V4a2 2 0 0 0-4 0z" />
    </svg>
  );
}
