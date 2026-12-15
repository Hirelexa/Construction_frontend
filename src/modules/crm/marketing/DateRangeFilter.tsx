import { useState } from 'react'
import { Calendar } from 'lucide-react'
import { Button, FormField, Input, Modal } from '@shared/components'
import { addDays } from '@shared/utils/format'
import { periodLabel, type MarketingDateRange, type RangeKey } from './api'

type Props = {
  value: MarketingDateRange
  onApply: (range: MarketingDateRange) => void
  onPreset: (range: RangeKey) => void
}

export default function DateRangeFilter({ value, onApply, onPreset }: Props) {
  const [open, setOpen] = useState(false)
  const [from, setFrom] = useState(value.from)
  const [through, setThrough] = useState(addDays(value.to, -1))
  const canApply = Boolean(from && through && from <= through)
  const lastDay = addDays(value.to, -1)

  const show = () => {
    setFrom(value.from)
    setThrough(lastDay)
    setOpen(true)
  }

  const apply = () => {
    if (!canApply) return
    onApply({ from, to: addDays(through, 1) })
    setOpen(false)
  }

  const choosePreset = (preset: RangeKey) => {
    onPreset(preset)
    setOpen(false)
  }

  return (
    <>
      <Button
        variant="outline"
        aria-label="Choose date range"
        title="Choose date range"
        className="rounded-full border-brand bg-pale px-3 py-[7px] text-caption font-medium text-brand"
        onClick={show}
      >
        <Calendar size={13} className="mr-2" />
        {periodLabel(value)}
      </Button>
      <Modal
        open={open}
        title="Filter by date"
        subtitle="Choose a preset period or set a custom date range."
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={apply} disabled={!canApply}>
              Apply dates
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => choosePreset('month')}>This month</Button>
            <Button onClick={() => choosePreset('quarter')}>Quarter to date</Button>
            <Button onClick={() => choosePreset('year')}>Last 12 months</Button>
          </div>
          <FormField label="From" required>
            <Input
              type="date"
              value={from}
              max={through || undefined}
              onChange={(event) => setFrom(event.target.value)}
            />
          </FormField>
          <FormField label="Through" required>
            <Input
              type="date"
              value={through}
              min={from || undefined}
              onChange={(event) => setThrough(event.target.value)}
            />
          </FormField>
          {!canApply && (
            <p role="alert" className="text-caption text-danger">
              Choose a valid start date and an end date on or after it.
            </p>
          )}
        </div>
      </Modal>
    </>
  )
}
