import InfoTip from './InfoTip'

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
  noteAsTip = false,
}: {
  label: string
  value: string
  note?: string
  /** colour of the dot beside the label (CSS colour or var) */
  color?: string
  /** Draw the coloured dot beside the label (the default). */
  dot?: boolean
  /** Show the note behind an "i" beside the label instead of as a line under the value. */
  noteAsTip?: boolean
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
        <span>
          {label}
          {noteAsTip && note && (
            <span className="ml-1 inline-flex align-[-2px]">
              <InfoTip text={note} label={`About ${label}`} size={13} />
            </span>
          )}
        </span>
      </div>
      <div className="mt-1 text-stat tabular-nums text-foreground-ink [overflow-wrap:anywhere]">
        {value}
      </div>
      {note && !noteAsTip && (
        <div className="mt-[2px] text-caption text-foreground-muted">{note}</div>
      )}
    </div>
  )
}
