type ProgressRingProps = { value: number; label: string; size?: number }

/** Circular percentage indicator (0-100). */
export default function ProgressRing({ value, label, size = 40 }: ProgressRingProps) {
  const pct = Math.max(0, Math.min(100, value))
  const r = (size - 4) / 2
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
          strokeWidth={4}
          className="stroke-[#E5E7EB]"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={4}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          className="stroke-[#A3E635]"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[11px] font-semibold text-foreground-ink">
        {pct}%
      </span>
    </div>
  )
}
