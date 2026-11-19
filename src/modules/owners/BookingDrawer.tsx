import { useMemo, useState } from 'react'
import { FileText } from 'lucide-react'
import { Badge, Button, Drawer, Modal, useToast } from '@shared/components'
import { useDataset } from '@shared/data/store'
import { bookingViews } from '@shared/data/selectors'
import { canSeeExtendedFields, useRole } from '@shared/permissions/role'
import { inr } from '@shared/utils/format'
import { BOOKING_COLUMNS, STATUS_TONE } from './columns'
import { downloadContractCopies, fillContract, useContractTemplate } from './contract'
import OwnerDocuments from './OwnerDocuments'

type Props = { bookingId?: string; onClose: () => void }

/** Booking detail: base facts, role-gated extended fields, documents and contract generation. */
export default function BookingDrawer({ bookingId, onClose }: Props) {
  const d = useDataset()
  const role = useRole()
  const toast = useToast()
  const template = useContractTemplate()
  const [preview, setPreview] = useState(false)
  const b = useMemo(() => bookingViews(d).find((x) => x.id === bookingId), [d, bookingId])
  const extended = canSeeExtendedFields(role)

  if (!b) return null
  const fields = BOOKING_COLUMNS.filter((c) => c.group === 'extended')
  const filled = fillContract(template, b)

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title={`${b.id} · ${b.owner?.name ?? ''}`}
        subtitle={`${b.unitId} · ${b.unit?.type} · Tower ${b.unit?.tower}`}
        className="max-w-[520px]"
      >
        <div className="flex items-center justify-between">
          <Badge tone={STATUS_TONE[b.status]}>{b.status}</Badge>
          <span className="text-caption text-foreground-muted">Booked on {b.bookedOn}</span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-3 rounded-card border border-line bg-canvas p-3 text-body">
          <div>
            <div className="text-caption text-foreground-muted">Agreement value</div>
            <div className="text-subheading">{inr(b.agreementValue)}</div>
          </div>
          <div>
            <div className="text-caption text-foreground-muted">Received</div>
            <div className="text-subheading text-success">{inr(b.received)}</div>
          </div>
          <div>
            <div className="text-caption text-foreground-muted">Balance</div>
            <div className="text-subheading">{inr(b.balance)}</div>
          </div>
        </div>

        <h3 className="mt-5 text-subheading">Agreement and loan details</h3>
        {extended ? (
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-3 text-body">
            {fields.map((f) => (
              <div key={f.id}>
                <dt className="text-caption text-foreground-muted">{f.label}</dt>
                <dd>{f.render(b)}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-2 rounded-control border border-dashed border-line-input p-3 text-body text-foreground-muted">
            These fields need project admin access.
          </p>
        )}

        <h3 className="mt-5 text-subheading">Agreement</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button onClick={() => setPreview(true)}>
            <FileText size={13} className="mr-2" /> Generate contract
          </Button>
        </div>
        <div className="mt-4">
          <OwnerDocuments ownerId={b.ownerId} bookingId={b.id} />
        </div>
      </Drawer>

      <Modal
        open={preview}
        onClose={() => setPreview(false)}
        title={`Agreement · ${b.id}`}
        subtitle="Placeholders are filled from the booking. Print two copies, sign on paper, then upload the scan."
        className="max-w-[720px]"
        footer={
          <>
            <Button onClick={() => setPreview(false)}>Close</Button>
            <Button
              variant="primary"
              onClick={() => {
                downloadContractCopies(b, filled)
                toast('Two copies downloaded')
              }}
            >
              Download 2 copies
            </Button>
          </>
        }
      >
        <pre className="max-h-[360px] overflow-y-auto whitespace-pre-wrap rounded-control border border-line bg-canvas p-4 font-sans text-body">
          {filled}
        </pre>
      </Modal>
    </>
  )
}
