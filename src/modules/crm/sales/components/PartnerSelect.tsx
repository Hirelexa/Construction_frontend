import { FormField, Select } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { walkPages } from '@shared/api/pagination'
import { useAsync } from '@shared/api/useAsync'
import { listPartners, type PartnerFilter } from '../../marketing/partners/api'
import { isLive } from '../liveLeads'

const ANY: PartnerFilter = {
  q: '',
  // A terminated partner can no longer bring leads; a pending one is still being approved.
  status: ['active', 'pending', 'suspended'],
  label: [],
  manager: [],
  locality: [],
  pincode: [],
}

export type PickedPartner = { id: string; name: string } | null

/**
 * Who brought the lead: one of the organization's channel partners, chosen by name and code. The
 * partner on the lead now stays on offer even if it can no longer bring leads, so opening the form
 * and saving does not take it off. Nothing is shown without a server, where there are no partners.
 */
export default function PartnerSelect({
  value,
  currentName,
  onChange,
}: {
  value: string
  /** The name of the partner on the lead now, for the case it is not in the list. */
  currentName?: string
  onChange: (partner: PickedPartner) => void
}) {
  const live = isLive()
  const loaded = useAsync(`lead-partners:${live}`, () =>
    live
      ? walkPages((limit, offset) => listPartners(ANY, offset / limit + 1, limit))
      : Promise.resolve(null),
  )
  if (!live) return null

  const label = (p: { name: string; code?: string }) => (p.code ? `${p.name} · ${p.code}` : p.name)
  const found = loaded.data?.items ?? []
  const options = found.map((p) => ({ id: p.id, label: label(p) }))
  if (value && !options.some((o) => o.id === value)) {
    options.unshift({ id: value, label: currentName ?? 'Partner on this lead' })
  }

  return (
    <FormField
      label="Channel partner"
      error={
        loaded.error ? `Could not load the partners: ${errorMessage(loaded.error)}` : undefined
      }
    >
      <Select
        aria-label="Channel partner"
        options={options.map((o) => o.label)}
        placeholder={loaded.loading ? 'Loading partners…' : 'No channel partner'}
        value={options.find((o) => o.id === value)?.label ?? ''}
        disabled={loaded.loading || Boolean(loaded.error)}
        onChange={(e) => {
          const chosen = options.find((o) => o.label === e.target.value)
          const real = found.find((p) => p.id === chosen?.id)
          onChange(
            chosen ? { id: chosen.id, name: real?.name ?? currentName ?? chosen.label } : null,
          )
        }}
      />
    </FormField>
  )
}
