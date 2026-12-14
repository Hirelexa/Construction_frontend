import { useState } from 'react'
import { Button, Checkbox, Drawer, FormField, Input, Select, useToast } from '@shared/components'
import { parseRupees } from '@shared/utils/format'
import {
  FIELD_MAX,
  countryCodeError,
  emailError,
  optionalTextError,
  phoneError,
  requiredTextError,
  sanitizeCountryCodeInput,
  sanitizePhoneInput,
} from '@shared/utils/validators'
import { statusLabel, statusValue } from '@shared/utils/leadStatus'
import { MAX_CITY } from '@shared/utils/leadPreferences'
import { CURRENT_USER_ID, LEAD_STATUSES, QUALIFICATIONS } from '../constants'
import { updateLead } from '../services/leadService'
import { useDb } from '../store'
import type { LeadStatus, QualificationStatus } from '../types'
import { isPartnerSource } from '../partnerSource'
import PartnerSelect, { type PickedPartner } from './PartnerSelect'

/**
 * Change what is recorded about a lead. Moving its status moves its stage on the way to a booking
 * (see stage.ts), and the server writes the change to the lead's history.
 */
export default function EditLeadDrawer({
  leadId,
  onClose,
}: {
  leadId: string | null
  onClose: () => void
}) {
  return leadId ? <EditLeadForm key={leadId} leadId={leadId} onClose={onClose} /> : null
}

function EditLeadForm({ leadId, onClose }: { leadId: string; onClose: () => void }) {
  const db = useDb()
  const toast = useToast()
  const lead = db.leads.find((l) => l.id === leadId)
  const [f, setF] = useState({
    firstName: lead?.firstName ?? '',
    lastName: lead?.lastName ?? '',
    countryCode: lead?.countryCode || '+91',
    mobile: sanitizePhoneInput(lead?.mobile ?? ''),
    email: lead?.email ?? '',
    campaign: lead?.campaign ?? '',
    budget: lead?.budget ? String(lead.budget) : '',
    city: lead?.city ?? '',
    status: lead?.status ?? 'Not Contacted',
    qualification: lead?.qualificationStatus ?? 'Qualification Pending',
    owner: db.users.find((u) => u.id === lead?.leadOwnerId)?.name ?? '',
  })
  const [nri, setNri] = useState(lead?.nri ?? false)
  const [touched, setTouched] = useState(false)
  // Who brought the lead: the partner on it now, until another is chosen (or none).
  const [partner, setPartner] = useState<PickedPartner>(
    lead?.partnerId ? { id: lead.partnerId, name: lead.partnerName ?? '' } : null,
  )
  if (!lead) return null

  const set = (k: keyof typeof f, v: string) => setF({ ...f, [k]: v })
  const budget = parseRupees(f.budget)
  const budgetBad = Number.isNaN(budget)
  const firstNameErr = requiredTextError(f.firstName, touched, FIELD_MAX.name, 'First name')
  const lastNameErr = optionalTextError(f.lastName, FIELD_MAX.name, 'Last name')
  const codeErr = countryCodeError(f.countryCode, { required: true, tried: touched })
  const mobileErr = phoneError(f.mobile, { required: true, tried: touched })
  const emailErr = emailError(f.email)
  const campaignErr = optionalTextError(f.campaign, FIELD_MAX.campaign, 'Campaign')
  const cityErr = optionalTextError(f.city, MAX_CITY, 'City')
  const valid =
    !firstNameErr &&
    !lastNameErr &&
    !codeErr &&
    !mobileErr &&
    !emailErr &&
    !campaignErr &&
    !cityErr &&
    f.firstName.trim() !== '' &&
    f.countryCode.trim() !== '' &&
    f.mobile.trim() !== '' &&
    !budgetBad
  const ownerId = db.users.find((u) => u.name === f.owner)?.id

  function save() {
    setTouched(true)
    if (!lead || !valid) return
    updateLead(CURRENT_USER_ID, lead.id, {
      firstName: f.firstName.trim(),
      lastName: f.lastName.trim(),
      countryCode: f.countryCode.trim(),
      mobile: f.mobile.trim(),
      email: f.email.trim(),
      campaign: f.campaign.trim(),
      budget: budget ?? undefined,
      city: f.city.trim() || undefined,
      nri,
      qualificationStatus: f.qualification as QualificationStatus,
      // Only what changed is sent, so an untouched status or owner is not written to the history.
      ...(f.status !== lead.status ? { status: f.status as LeadStatus } : {}),
      ...(ownerId !== lead.leadOwnerId ? { leadOwnerId: ownerId } : {}),
      ...((partner?.id ?? undefined) !== lead.partnerId
        ? { partnerId: partner?.id, partnerName: partner?.name }
        : {}),
    })
    toast('Lead updated')
    onClose()
  }

  return (
    <Drawer
      open
      title="Edit lead"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="First name" required error={firstNameErr}>
          <Input
            maxLength={FIELD_MAX.name}
            value={f.firstName}
            onChange={(e) => set('firstName', e.target.value)}
          />
        </FormField>
        <FormField label="Last name" error={lastNameErr}>
          <Input
            maxLength={FIELD_MAX.name}
            value={f.lastName}
            onChange={(e) => set('lastName', e.target.value)}
          />
        </FormField>
        <div className="grid grid-cols-[110px_1fr] gap-2">
          <FormField label="Code" required error={codeErr}>
            <Input
              aria-label="Country code"
              maxLength={4}
              placeholder="+91"
              value={f.countryCode}
              onChange={(e) => set('countryCode', sanitizeCountryCodeInput(e.target.value))}
            />
          </FormField>
          <FormField label="Mobile" required error={mobileErr}>
            <Input
              inputMode="numeric"
              maxLength={10}
              placeholder="10-digit number"
              value={f.mobile}
              onChange={(e) => set('mobile', sanitizePhoneInput(e.target.value))}
            />
          </FormField>
        </div>
        <FormField label="Email" error={emailErr}>
          <Input
            type="email"
            maxLength={FIELD_MAX.email}
            value={f.email}
            onChange={(e) => set('email', e.target.value)}
          />
        </FormField>
        <FormField label="Status">
          <Select
            options={LEAD_STATUSES.map(statusLabel)}
            value={statusLabel(f.status)}
            onChange={(e) => set('status', statusValue(e.target.value))}
          />
        </FormField>
        <FormField label="Qualification status">
          <Select
            options={QUALIFICATIONS}
            value={f.qualification}
            onChange={(e) => set('qualification', e.target.value)}
          />
        </FormField>
        <FormField label="Lead owner">
          <Select
            options={db.users.map((u) => u.name)}
            placeholder="Select owner"
            value={f.owner}
            onChange={(e) => set('owner', e.target.value)}
          />
        </FormField>
        {(isPartnerSource(lead.source) || lead.partnerId) && (
          <PartnerSelect
            value={partner?.id ?? ''}
            currentName={lead.partnerName}
            onChange={setPartner}
          />
        )}
        <FormField label="Campaign" error={campaignErr}>
          <Input
            maxLength={FIELD_MAX.campaign}
            value={f.campaign}
            onChange={(e) => set('campaign', e.target.value)}
          />
        </FormField>
        <FormField
          label="Budget"
          error={budgetBad ? 'Write it like 95 L, 1.4 Cr or 9500000' : undefined}
        >
          <Input
            aria-label="Budget"
            placeholder="95 L or 1.4 Cr"
            value={f.budget}
            aria-invalid={budgetBad || undefined}
            onChange={(e) => set('budget', e.target.value)}
          />
        </FormField>
        <FormField label="City they live in" error={cityErr}>
          <Input
            maxLength={MAX_CITY}
            value={f.city}
            onChange={(e) => set('city', e.target.value)}
          />
        </FormField>
        <Checkbox
          label="NRI (lives outside India)"
          checked={nri}
          onChange={(e) => setNri(e.target.checked)}
        />
      </div>
    </Drawer>
  )
}
