/** The first O of NOON is a clock with both hands at twelve. */
export function Logo() {
  return (
    <h1 className="on-scene font-display text-[clamp(3rem,min(9.5vw,13dvh),8.5rem)] leading-[0.86] text-bone">
      <span className="sr-only">Dead Noon</span>
      <span aria-hidden className="block">
        Dead
      </span>
      <span aria-hidden className="flex items-center text-brass">
        N
        <svg viewBox="0 0 100 100" className="mx-[0.03em] h-[0.72em] drop-shadow-[0_2px_3px_#1b120d]">
          <circle
            cx="50"
            cy="50"
            r="42"
            fill="#1b120d"
            fillOpacity="0.75"
            stroke="currentColor"
            strokeWidth="11"
          />
          {Array.from({ length: 12 }, (_, i) => (
            <path
              key={i}
              d="M50 15v6"
              stroke="#f0e2c2"
              strokeWidth={i % 3 ? 2 : 4}
              transform={`rotate(${i * 30} 50 50)`}
            />
          ))}
          <path d="M50 54V19" stroke="#c23a20" strokeWidth="6" />
          <circle cx="50" cy="50" r="5" fill="#f0e2c2" />
        </svg>
        on
      </span>
    </h1>
  );
}
