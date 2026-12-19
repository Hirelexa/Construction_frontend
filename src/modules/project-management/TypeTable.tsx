import type { ReactNode } from 'react'
import { Card, EmptyState } from '@shared/components'

type TypeTableProps = {
  head: readonly string[]
  rows: readonly (readonly ReactNode[])[]
  empty: string
}

/** A small read-only table of figures worked out from the project, with no records behind it. */
export default function TypeTable({ head, rows, empty }: TypeTableProps) {
  if (rows.length === 0) return <EmptyState title="Nothing to show yet" description={empty} />
  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full text-left text-body">
        <thead className="text-caption text-foreground-muted">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-4 py-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, i) => (
            <tr key={i} className="border-t border-line">
              {cells.map((c, j) => (
                <td key={j} className={j === 0 ? 'px-4 py-2 font-medium' : 'px-4 py-2'}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}
