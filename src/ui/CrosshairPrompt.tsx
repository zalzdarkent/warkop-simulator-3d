interface CrosshairPromptProps {
  promptText: string | null;
  holdProgress01: number | null;
}

export function CrosshairPrompt({ promptText, holdProgress01 }: CrosshairPromptProps) {
  const active = Boolean(promptText);
  const clamped = holdProgress01 !== null ? Math.max(0, Math.min(1, holdProgress01)) : null;
  const radius = 15;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = clamped !== null ? circumference * (1 - clamped) : circumference;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center"
      aria-hidden="true"
    >
      <div className="relative flex items-center justify-center">
        {clamped !== null && (
          <svg className="h-9 w-9 -rotate-90" viewBox="0 0 36 36">
            <circle
              cx="18"
              cy="18"
              r={radius}
              fill="none"
              stroke="rgba(240,232,216,0.22)"
              strokeWidth="2.5"
            />
            <circle
              cx="18"
              cy="18"
              r={radius}
              fill="none"
              stroke="var(--color-amber-lamp)"
              strokeWidth="2.5"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              strokeLinecap="square"
            />
          </svg>
        )}

        <span
          className={`absolute rounded-full transition-all duration-100 ${
            active
              ? 'h-2.5 w-2.5 border border-amber-lamp bg-transparent'
              : 'h-1 w-1 bg-enamel/80'
          }`}
        />

        {promptText && (
          <div className="absolute top-6 whitespace-nowrap rounded-sm border border-rule bg-chalkboard/90 px-2 py-0.5 text-[11px] font-medium tracking-wide text-enamel">
            {promptText}
          </div>
        )}
      </div>
    </div>
  );
}

