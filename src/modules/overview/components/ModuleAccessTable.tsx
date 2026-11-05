import { Card, Text } from '@shared/components'
import { accessColumns, accessColumnWidths, accessRows } from '../data'

const COMPANY_W = 116
const PLAN_W = 73
const tableWidth = COMPANY_W + PLAN_W + accessColumnWidths.reduce((a, b) => a + b, 0)

export default function ModuleAccessTable() {
  return (
    <Card padded={false} className="thin-scroll min-w-0 max-w-full overflow-x-auto">
      <div className="p-card pb-[14px] w-max min-w-full">
        <Text as="h3" variant="subheading" className="leading-[21px] mb-[8px]">
          Module access by company
        </Text>
        <table className="table-fixed border-collapse text-body" style={{ width: tableWidth }}>
          <colgroup>
            <col style={{ width: COMPANY_W }} />
            <col style={{ width: PLAN_W }} />
            {accessColumnWidths.map((w, i) => (
              <col key={i} style={{ width: w }} />
            ))}
          </colgroup>
          <thead>
            <tr className="text-label text-foreground-muted text-left">
              <th className="font-normal h-[33px] align-middle">Company</th>
              <th className="font-normal align-middle">Plan</th>
              {accessColumns.map((c) => (
                <th key={c} className="font-normal align-middle">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {accessRows.map(([company, plan, flags]) => (
              <tr key={company} className="border-t border-line h-[40px]">
                <td className="text-foreground-ink whitespace-nowrap">{company}</td>
                <td className="text-foreground-body">{plan}</td>
                {flags.map((on, i) => (
                  <td key={i} className={on ? 'text-brand font-semibold' : 'text-foreground-off'}>
                    {on ? 'On' : 'Off'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
