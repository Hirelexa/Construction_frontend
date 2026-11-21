import { useCallback, useState } from 'react'
import { UserPlus, X } from 'lucide-react'
import { Badge, Button, Input, useToast } from '@shared/components'
import { useCan } from '@shared/auth/useCan'
import {
  errorMessage,
  listCustomers,
  PERM,
  replaceParties,
  type Keyset,
  type CustomerListItem,
  type Party,
  type PartyRole,
} from './api'
import { useDebounced, useLoad } from './hooks'
import { KYC_LABEL, KYC_TONE, ROLE_LABEL } from './labels'

type Draft = { customer_id: string; full_name: string; role: PartyRole; share: string }

type Props = {
  projectId: string
  bookingId: string
  parties: readonly Party[]
  cancelled: boolean
  onSaved: () => void
}

const NONE: Keyset<CustomerListItem> = { items: [], next_cursor: null }

/** The buyers on a booking: one primary buyer and any co-owners. Saved as a whole set. */
export default function BuyersSection({
  projectId,
  bookingId,
  parties,
  cancelled,
  onSaved,
}: Props) {
  const canEdit = useCan(PERM.edit)
  const [draft, setDraft] = useState<Draft[] | null>(null)

  return (
    <section aria-label="Buyers">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-subheading">Buyers</h3>
        {canEdit && !cancelled && !draft && (
          <Button
            className="h-[30px] px-3"
            onClick={() =>
              setDraft(
                parties.map((p) => ({
                  customer_id: p.customer_id,
                  full_name: p.full_name,
                  role: p.role,
                  share: p.share_percent ?? '',
                })),
              )
            }
          >
            Change buyers
          </Button>
        )}
      </div>
      {draft ? (
        <BuyersEditor
          projectId={projectId}
          bookingId={bookingId}
          draft={draft}
          setDraft={setDraft}
          onDone={() => {
            setDraft(null)
            onSaved()
          }}
        />
      ) : (
        <ul className="mt-2 flex flex-col gap-2">
          {parties.map((p) => (
            <li
              key={p.customer_id}
              className="flex items-center gap-3 rounded-control border border-line px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-body font-semibold">{p.full_name}</div>
                <div className="text-caption text-foreground-muted">
                  {ROLE_LABEL[p.role]}
                  {p.share_percent ? ` · ${Number(p.share_percent)}% share` : ''}
                  {p.phone ? ` · ${p.phone}` : ''}
                  {p.pan_last4 ? ` · PAN ••••${p.pan_last4}` : ''}
                </div>
              </div>
              <Badge tone={KYC_TONE[p.kyc_status]}>{KYC_LABEL[p.kyc_status]}</Badge>
            </li>
          ))}
          {parties.length === 0 && (
            <li className="py-3 text-center text-body text-foreground-muted">
              No buyers recorded yet
            </li>
          )}
        </ul>
      )}
    </section>
  )
}

type EditorProps = {
  projectId: string
  bookingId: string
  draft: Draft[]
  setDraft: (next: Draft[] | null) => void
  onDone: () => void
}

function BuyersEditor({ projectId, bookingId, draft, setDraft, onDone }: EditorProps) {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const found = useLoad(
    useCallback(() => (q.length >= 2 ? listCustomers({ q }, null, 8) : Promise.resolve(NONE)), [q]),
  )
  const results =
    found.state.status === 'ready'
      ? found.state.data.items.filter((c) => !draft.some((d) => d.customer_id === c.id))
      : []

  const update = (id: string, change: Partial<Draft>) =>
    setDraft(
      draft.map((d) =>
        d.customer_id === id
          ? { ...d, ...change }
          : change.role === 'primary'
            ? { ...d, role: 'co_owner' }
            : d,
      ),
    )

  const save = async () => {
    const primaries = draft.filter((d) => d.role === 'primary').length
    if (primaries !== 1) {
      setError('Choose exactly one primary buyer.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await replaceParties(
        projectId,
        bookingId,
        draft.map((d) => ({
          customer_id: d.customer_id,
          role: d.role,
          share_percent: d.share.trim() ? d.share.trim() : null,
        })),
      )
      toast('Buyers saved')
      onDone()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-2 flex flex-col gap-2">
      <ul className="flex flex-col gap-2" aria-label="Buyers to save">
        {draft.map((d) => (
          <li
            key={d.customer_id}
            className="flex flex-wrap items-center gap-3 rounded-control border border-line px-3 py-2"
          >
            <span className="min-w-0 flex-1 truncate text-body font-semibold">{d.full_name}</span>
            <label className="flex items-center gap-1 text-caption">
              <input
                type="radio"
                name="primary-buyer"
                checked={d.role === 'primary'}
                onChange={() => update(d.customer_id, { role: 'primary' })}
                aria-label={`${d.full_name} is the primary buyer`}
              />
              Primary
            </label>
            <Input
              aria-label={`Share of ${d.full_name} (%)`}
              placeholder="Share %"
              inputMode="decimal"
              className="h-[30px] w-[90px]"
              value={d.share}
              onChange={(e) => update(d.customer_id, { share: e.target.value })}
            />
            <button
              type="button"
              aria-label={`Remove ${d.full_name}`}
              title="Remove"
              onClick={() => setDraft(draft.filter((x) => x.customer_id !== d.customer_id))}
              className="text-foreground-muted hover:text-danger"
            >
              <X size={15} />
            </button>
          </li>
        ))}
      </ul>
      <Input
        aria-label="Find an owner to add"
        placeholder="Add a buyer: search by name, phone or email"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {results.length > 0 && (
        <ul className="flex flex-col gap-1">
          {results.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => {
                  setDraft([
                    ...draft,
                    {
                      customer_id: c.id,
                      full_name: c.full_name,
                      role: draft.some((d) => d.role === 'primary') ? 'co_owner' : 'primary',
                      share: '',
                    },
                  ])
                  setSearch('')
                }}
                className="flex w-full items-center justify-between rounded-control border border-line px-3 py-2 text-left text-body hover:bg-hover"
              >
                <span className="flex items-center gap-2">
                  <UserPlus size={14} aria-hidden="true" /> {c.full_name}
                </span>
                <span className="text-caption text-foreground-muted">
                  {c.phone ?? c.email ?? ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-caption text-foreground-muted">
        New people are added from the Owner directory first. Shares are optional and add up to at
        most 100%.
      </p>
      {error && (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button onClick={() => setDraft(null)}>Cancel</Button>
        <Button
          variant="primary"
          disabled={saving || draft.length === 0}
          onClick={() => void save()}
        >
          Save buyers
        </Button>
      </div>
    </div>
  )
}
