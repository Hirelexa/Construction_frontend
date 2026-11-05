type ProgressRingProps = { value: number; label: string; size?: number }

/** Circular percentage indicator (0-100). */
export default function ProgressRing({ value, label, size = 96 }: ProgressRingProps) {
  const pct = Math.max(0, Math.min(100, value))
  const r = (size - 12) / 2
  const c = 2 * Math.PI * r
  return (
    <div
      role="img"
      aria-label={`${label} ${pct}%`}
      className="relative"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={8}
          className="stroke-neutral-soft"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={8}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          className="stroke-brand"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-subheading text-foreground-ink">
        {pct}%
      </span>
    </div>
  )
}
