/** Small figure card with a coloured top edge: label, big value, one-line note. */
export default function StatTile({
  label,
  value,
  note,
  color = 'var(--color-brand)',
}: {
  label: string
  value: string
  note?: string
  /** top edge colour (CSS colour or var) */
  color?: string
}) {
  return (
    <div
      className="rounded-card border border-line/80 bg-surface px-card py-4 shadow-[0_1px_2px_rgb(30_60_140/0.05),0_12px_30px_-16px_rgb(30_60_140/0.22)]"
      style={{ borderTop: `3px solid ${color}` }}
    >
      <div className="text-caption font-medium text-foreground-muted">{label}</div>
      <div className="mt-1 text-stat tabular-nums text-foreground-ink">{value}</div>
      {note && <div className="mt-[2px] text-caption text-foreground-muted">{note}</div>}
    </div>
  )
}
