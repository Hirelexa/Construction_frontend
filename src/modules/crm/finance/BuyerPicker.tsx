import { useEffect, useState } from 'react'
import { FormField, Input } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { inr } from '@shared/utils/format'
import { findBookings, type BookingPick } from './api'

const WAIT_MS = 250

/** Wait until the person stops typing before asking the server. */
function useSettled(value: string): string {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), WAIT_MS)
    return () => clearTimeout(timer)
  }, [value])
  return settled
}

type Props = {
  projectId: string
  picked: BookingPick | null
  onPick: (booking: BookingPick | null) => void
}

/** Find a booking by the buyer's name, phone or email, the flat or the booking number. */
export default function BuyerPicker({ projectId, picked, onPick }: Props) {
  const [text, setText] = useState('')
  const q = useSettled(text.trim())
  const found = useAsync(`buyers:${projectId}:${q}`, () =>
    q.length >= 2 ? findBookings(projectId, q) : Promise.resolve([]),
  )

  if (picked) {
    return (
      <div className="flex items-start justify-between gap-3 rounded-control border border-line px-3 py-2">
        <div>
          <div className="text-subheading">{picked.buyer}</div>
          <div className="text-caption text-foreground-muted">
            Flat {picked.unit} · booking {picked.number} · agreement {inr(picked.agreementValue)}
          </div>
        </div>
        <button
          type="button"
          className="text-caption text-brand"
          onClick={() => {
            onPick(null)
            setText('')
          }}
        >
          Change
        </button>
      </div>
    )
  }

  const results = found.data ?? []
  return (
    <div>
      <FormField label="Buyer" required>
        <Input
          aria-label="Search buyer"
          placeholder="Name, phone, email, flat or booking number"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </FormField>
      {found.error ? (
        <p role="alert" className="mt-2 text-caption text-danger">
          {errorMessage(found.error)}
        </p>
      ) : q.length >= 2 && !found.loading && results.length === 0 ? (
        <p className="mt-2 text-caption text-foreground-muted">No booking matches “{q}”.</p>
      ) : null}
      {results.length > 0 && (
        <ul className="mt-2 rounded-control border border-line" aria-label="Matching bookings">
          {results.map((b) => (
            <li key={b.id}>
              <button
                type="button"
                onClick={() => onPick(b)}
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-body hover:bg-hover"
              >
                <span>{b.buyer}</span>
                <span className="text-caption text-foreground-muted">
                  Flat {b.unit} · #{b.number}
                  {b.status === 'cancelled' ? ' · cancelled' : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
