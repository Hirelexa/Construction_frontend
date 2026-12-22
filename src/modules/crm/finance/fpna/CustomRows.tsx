import { Plus, Trash2 } from 'lucide-react'
import { Button, FormField, Input } from '@shared/components'
import { Money } from './ui'
import { blankRow, toInstalments, type CustomRow } from './customSchedule'

/**
 * Editor for a lender's reviewed repayment rows: due date, principal, interest, fees and interest
 * added to the principal (a moratorium row has principal 0). Opening, closing and total due are
 * worked out from the previous row and shown, not typed, so a row cannot disagree with its
 * neighbours. A prepayment is a larger principal on its row; a partial disbursement is a draw.
 */
export function CustomRows({
  rows,
  onChange,
  opening,
}: {
  rows: CustomRow[]
  onChange: (rows: CustomRow[]) => void
  /** The amount the first row starts from (the amount drawn). */
  opening: string
}) {
  const built = toInstalments(rows, opening)
  const set = (i: number, k: keyof CustomRow, v: string) =>
    onChange(rows.map((r, n) => (n === i ? { ...r, [k]: v.trim() } : r)))
  return (
    <fieldset className="mt-3 flex flex-col gap-2 rounded-card border border-line p-3">
      <legend className="px-1 text-caption font-medium">Instalments from the lender</legend>
      <p className="text-caption text-foreground-muted">
        Enter the reviewed rows. Each row starts from the previous closing principal; the schedule
        must end at zero. The server checks it again before anything is saved.
      </p>
      {rows.map((r, i) => (
        <div
          key={i}
          className="grid items-end gap-2 sm:grid-cols-3 lg:grid-cols-[repeat(5,1fr)_auto_auto]"
        >
          <FormField label={`Row ${i + 1} due date`}>
            <Input
              type="date"
              value={r.due_on}
              onChange={(e) => set(i, 'due_on', e.target.value)}
            />
          </FormField>
          <FormField label="Principal (₹)">
            <Input
              inputMode="decimal"
              value={r.principal}
              onChange={(e) => set(i, 'principal', e.target.value)}
            />
          </FormField>
          <FormField label="Interest (₹)">
            <Input
              inputMode="decimal"
              value={r.interest}
              onChange={(e) => set(i, 'interest', e.target.value)}
            />
          </FormField>
          <FormField label="Processing fees (₹)">
            <Input
              inputMode="decimal"
              value={r.fees}
              onChange={(e) => set(i, 'fees', e.target.value)}
            />
          </FormField>
          <FormField label="Capitalized interest (₹)">
            <Input
              inputMode="decimal"
              value={r.capitalized}
              onChange={(e) => set(i, 'capitalized', e.target.value)}
            />
          </FormField>
          <div className="pb-2 text-caption tabular-nums" aria-label={`Row ${i + 1} totals`}>
            <div>
              Opening <Money value={built?.[i]?.opening ?? null} />
            </div>
            <div>
              Closing <Money value={built?.[i]?.closing ?? null} />
            </div>
            <div>
              Total <Money value={built?.[i]?.due ?? null} strong />
            </div>
          </div>
          <Button
            size="sm"
            aria-label={`Remove row ${i + 1}`}
            onClick={() => onChange(rows.filter((_, n) => n !== i))}
          >
            <Trash2 size={14} aria-hidden="true" />
          </Button>
        </div>
      ))}
      <div>
        <Button size="sm" onClick={() => onChange([...rows, blankRow()])}>
          <Plus size={14} aria-hidden="true" /> Add an instalment
        </Button>
      </div>
    </fieldset>
  )
}
