import { useState } from 'react'
import { Button, FormField, Input, Modal, Select, Textarea, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { FIELD_MAX, optionalTextError } from '@shared/utils/validators'
import { BUDGETS, CONFIGURATIONS, CURRENT_USER_ID, STAGES } from '../constants'
import { isServerId } from '../leadsApi'
import { isLive, liveProjectId, reloadLive } from '../liveLeads'
import { convertLeadApi } from '../salesApi'
import { convertLead } from '../services/leadService'
import { useDb } from '../store'
import type { OpportunityStage } from '../types'

type Props = { leadId: string | null; onClose: () => void; onConverted?: (oppId: string) => void }

/** TODO(design): not in reference — convert lead to opportunity. */
export default function ConvertModal({ leadId, onClose, onConverted }: Props) {
  return leadId ? (
    <Form key={leadId} leadId={leadId} onClose={onClose} onConverted={onConverted} />
  ) : null
}

function Form({ leadId, onClose, onConverted }: Props & { leadId: string }) {
  const db = useDb()
  const toast = useToast()
  const lead = db.leads.find((l) => l.id === leadId)
  const [owner, setOwner] = useState(
    db.users.find((u) => u.id === lead?.leadOwnerId)?.name ?? db.users[0].name,
  )
  const [stage, setStage] = useState<string>('Follow Up')
  const [budget, setBudget] = useState<string>(BUDGETS[0])
  const [config, setConfig] = useState<string>(CONFIGURATIONS[0])
  const [location, setLocation] = useState('')
  const [remarks, setRemarks] = useState('')
  const [busy, setBusy] = useState(false)
  const locationErr = optionalTextError(location, FIELD_MAX.city, 'Preferred Location')
  const remarksErr = optionalTextError(remarks, FIELD_MAX.notes, 'Remarks')

  return (
    <Modal
      open
      title="Convert to opportunity"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={busy || Boolean(locationErr || remarksErr)}
            onClick={async () => {
              const ownerId = db.users.find((u) => u.name === owner)?.id
              const projectId = liveProjectId()
              if (isLive() && isServerId(leadId) && projectId) {
                setBusy(true)
                try {
                  const created = await convertLeadApi(projectId, leadId, { ownerId, budget })
                  await reloadLive()
                  toast('Lead converted to opportunity')
                  onClose()
                  onConverted?.(created.id)
                } catch (err) {
                  toast(errorMessage(err))
                } finally {
                  setBusy(false)
                }
                return
              }
              const opp = convertLead(CURRENT_USER_ID, leadId, {
                ownerId: ownerId!,
                stage: stage as OpportunityStage,
                preferredBudget: budget,
                configuration: config,
                preferredLocation: location || undefined,
                remarks,
              })
              toast('Lead converted to opportunity')
              onClose()
              onConverted?.(opp.id)
            }}
          >
            {busy ? 'Converting…' : 'Convert'}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Opportunity owner">
          <Select
            options={db.users.map((u) => u.name)}
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
          />
        </FormField>
        <FormField label="Stage">
          <Select options={STAGES} value={stage} onChange={(e) => setStage(e.target.value)} />
        </FormField>
        <FormField label="Preferred Budget">
          <Select options={BUDGETS} value={budget} onChange={(e) => setBudget(e.target.value)} />
        </FormField>
        <FormField label="Configuration">
          <Select
            options={CONFIGURATIONS}
            value={config}
            onChange={(e) => setConfig(e.target.value)}
          />
        </FormField>
        <div className="sm:col-span-2">
          <FormField label="Preferred Location" error={locationErr}>
            <Input
              maxLength={FIELD_MAX.city}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </FormField>
        </div>
        <div className="sm:col-span-2">
          <FormField label="Remarks" error={remarksErr}>
            <Textarea
              maxLength={FIELD_MAX.notes}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
            />
          </FormField>
        </div>
      </div>
    </Modal>
  )
}
