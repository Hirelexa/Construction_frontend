/**
 * One figure: a coloured dot with the label, the big value, one-line note. Tiles placed side by
 * side in a grid are drawn as a single divided panel (see `.stat-tile` in theme.css), not as
 * separate cards.
 */
export default function StatTile({
  label,
  value,
  note,
  color = 'var(--color-brand)',
  dot = true,
}: {
  label: string
  value: string
  note?: string
  /** colour of the dot beside the label (CSS colour or var) */
  color?: string
  /** show the dot beside the label (default); pass false for a plain label */
  dot?: boolean
}) {
  return (
    <div className="stat-tile">
      <div className="flex items-center gap-2 text-caption font-medium text-foreground-muted">
        {dot && (
          <span
            aria-hidden="true"
            className="h-[8px] w-[8px] shrink-0 rounded-full"
            style={{
              background: color,
              boxShadow: `0 0 0 3px color-mix(in srgb, ${color} 18%, transparent)`,
            }}
          />
        )}
        {label}
      </div>
      <div className="mt-1 text-stat tabular-nums text-foreground-ink">{value}</div>
      {note && <div className="mt-[2px] text-caption text-foreground-muted">{note}</div>}
    </div>
  )
}
