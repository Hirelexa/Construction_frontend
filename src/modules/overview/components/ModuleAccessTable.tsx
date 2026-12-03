import { Link } from 'react-router-dom'
import { Card, Text } from '@shared/components'
import { accessColumns, accessColumnWidths, type AccessRow } from '../data'

const NAME_W = 148
const DETAIL_W = 86
const tableWidth = NAME_W + DETAIL_W + accessColumnWidths.reduce((a, b) => a + b, 0)

type ModuleAccessTableProps = {
  rows: readonly AccessRow[]
  heading?: string
  firstColumnLabel?: string
  secondColumnLabel?: string
  canEditRoles?: boolean
}

export default function ModuleAccessTable({
  rows,
  heading = 'Module access by role',
  firstColumnLabel = 'Role',
  secondColumnLabel = 'Members',
  canEditRoles = false,
}: ModuleAccessTableProps) {
  return (
    <Card padded={false} className="thin-scroll min-w-0 max-w-full overflow-x-auto">
      <div className="p-card pb-[14px] w-max min-w-full">
        <div className="mb-[8px] flex items-center justify-between gap-4">
          <Text as="h3" variant="subheading" className="leading-[21px]">
            {heading}
          </Text>
          {canEditRoles && (
            <Link
              to="/admin/site-configuration"
              className="text-caption font-medium text-brand hover:underline"
            >
              Manage roles
            </Link>
          )}
        </div>
        {rows.length === 0 ? (
          <Text variant="body" tone="muted" className="py-4">
            Sign in with role or workspace access to view live module permissions.
          </Text>
        ) : (
          <table className="table-fixed border-collapse text-body" style={{ width: tableWidth }}>
            <colgroup>
              <col style={{ width: NAME_W }} />
              <col style={{ width: DETAIL_W }} />
              {accessColumnWidths.map((w, i) => (
                <col key={i} style={{ width: w }} />
              ))}
            </colgroup>
            <thead>
              <tr className="text-label text-foreground-muted text-left">
                <th className="font-normal h-[33px] align-middle">{firstColumnLabel}</th>
                <th className="font-normal align-middle">{secondColumnLabel}</th>
                {accessColumns.map((c) => (
                  <th key={c} className="font-normal align-middle">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([name, detail, flags]) => (
                <tr key={name} className="border-t border-line h-[40px]">
                  <td className="text-foreground-ink whitespace-nowrap pr-2">{name}</td>
                  <td className="text-foreground-body whitespace-nowrap pr-2">{detail}</td>
                  {flags.map((on, i) => (
                    <td key={i} className={on ? 'text-brand font-semibold' : 'text-foreground-off'}>
                      {on ? 'On' : 'Off'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Card>
  )
}
