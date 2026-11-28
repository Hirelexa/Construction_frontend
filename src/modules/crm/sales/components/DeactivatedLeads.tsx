import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Button, Modal, useToast } from '@shared/components'
import { loadDeactivatedLeads } from '../leadsApi'
import { liveProjectId, pushRestore, reloadLive } from '../liveLeads'
import { leadFullName } from '../services/leadService'

/** Opens the project's deactivated leads, each with a Reactivate button. Live server only. */
export default function DeactivatedLeadsButton() {
  const [open, setOpen] = useState(false)
  const projectId = liveProjectId()
  if (!projectId) return null
  return (
    <>
      <Button onClick={() => setOpen(true)}>Deactivated leads</Button>
      {open && <DeactivatedLeadsModal projectId={projectId} onClose={() => setOpen(false)} />}
    </>
  )
}

function DeactivatedLeadsModal({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const toast = useToast()
  const [rev, setRev] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)
  const list = useAsync(`deactivated-leads:${projectId}:${rev}`, () =>
    loadDeactivatedLeads(projectId),
  )

  async function reactivate(id: string) {
    setBusy(id)
    try {
      await pushRestore([id])
      await reloadLive()
      setRev((n) => n + 1)
      toast('Lead reactivated')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal
      open
      title="Deactivated leads"
      onClose={onClose}
      footer={<Button onClick={onClose}>Close</Button>}
    >
      {list.error ? (
        <p role="alert" className="text-caption text-danger">
          Could not load deactivated leads: {errorMessage(list.error)}
        </p>
      ) : !list.data ? (
        <p role="status" className="text-body text-foreground-muted">
          Loading…
        </p>
      ) : list.data.length === 0 ? (
        <p role="status" className="text-body text-foreground-muted">
          No data available
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {list.data.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0">
                <span className="block truncate text-body font-medium">{leadFullName(l)}</span>
                <span className="block text-caption text-foreground-muted">
                  {l.leadId} · {l.status}
                </span>
              </span>
              <Button disabled={busy === l.id} onClick={() => void reactivate(l.id)}>
                <RotateCcw size={14} className="mr-2" /> Reactivate
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}
