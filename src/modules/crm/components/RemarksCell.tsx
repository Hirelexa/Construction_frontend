import { Input } from '@shared/components'
import { CURRENT_USER_ID } from '../constants'
import { updateOpportunity, type OppRow } from '../services/opportunityService'

/** Inline-editable remarks; saved on blur. */
export default function RemarksCell({ row }: { row: OppRow }) {
  return (
    <Input
      aria-label={`Remarks for ${row.name}`}
      placeholder="Enter remarks"
      defaultValue={row.remarks}
      onBlur={(e) =>
        e.target.value !== row.remarks &&
        updateOpportunity(CURRENT_USER_ID, row.id, { remarks: e.target.value })
      }
    />
  )
}
