import type { ReactNode } from 'react'

export type TimelineGroup = {
  date: string
  items: { id: string; icon: ReactNode; content: ReactNode }[]
}

/** Date-grouped list of activity cards. */
export default function Timeline({
  groups,
  endLabel,
}: {
  groups: readonly TimelineGroup[]
  endLabel?: string
}) {
  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => (
        <section key={g.date}>
          <h4 className="mb-2 text-label text-foreground-muted">{g.date}</h4>
          <ul className="flex flex-col gap-2">
            {g.items.map((it) => (
              <li key={it.id} className="flex gap-3 rounded-card border border-line bg-surface p-3">
                <span className="mt-[2px] text-foreground-muted">{it.icon}</span>
                <div className="min-w-0 flex-1">{it.content}</div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {endLabel && <p className="text-center text-caption text-foreground-muted">{endLabel}</p>}
    </div>
  )
}
