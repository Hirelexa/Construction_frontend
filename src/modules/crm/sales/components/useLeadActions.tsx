import { useMemo, useState, type ReactNode } from 'react'
import { Button, Modal, useToast } from '@shared/components'
import type { Ctx } from '../pages/leadConfig'
import { deactivateLeads, leadFullName } from '../services/leadService'
import { useDb } from '../store'
import EditLeadDrawer from './EditLeadDrawer'

/**
 * What the row menu of a lead table needs: the Edit and Deactivate actions and the dialogs they
 * open. Put `menu` into the columns' context and render `dialogs` once on the page.
 */
export function useLeadActions(): {
  menu: Pick<Ctx, 'onEdit' | 'onDeactivate'>
  dialogs: ReactNode
} {
  const db = useDb()
  const toast = useToast()
  const [editId, setEditId] = useState<string | null>(null)
  const [deactivateId, setDeactivateId] = useState<string | null>(null)
  const target = db.leads.find((l) => l.id === deactivateId)

  // The setters never change, so the columns that get this are not rebuilt on every render.
  const menu = useMemo(() => ({ onEdit: setEditId, onDeactivate: setDeactivateId }), [])

  return {
    menu,
    dialogs: (
      <>
        <EditLeadDrawer leadId={editId} onClose={() => setEditId(null)} />
        {target && (
          <Modal
            closeOnBackdrop={false}
            open
            title="Deactivate lead"
            onClose={() => setDeactivateId(null)}
            footer={
              <>
                <Button onClick={() => setDeactivateId(null)}>Cancel</Button>
                <Button
                  variant="primary"
                  className="bg-danger border-danger"
                  onClick={() => {
                    deactivateLeads([target.id])
                    setDeactivateId(null)
                    toast('Lead deactivated')
                  }}
                >
                  Deactivate
                </Button>
              </>
            }
          >
            <p className="text-body">
              Deactivate {leadFullName(target)}? The lead leaves the lists and its history is kept.
              You can reactivate it from Deactivated leads.
            </p>
          </Modal>
        )}
      </>
    ),
  }
}
