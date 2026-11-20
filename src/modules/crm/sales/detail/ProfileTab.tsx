import { useState } from 'react'
import { Button, Card, EmptyState, FormField, Input, Select, useToast } from '@shared/components'
import { CURRENT_USER_ID } from '../constants'
import { fmtDate } from '../format'
import { updateLead } from '../services/leadService'
import type { Lead, Profile } from '../types'

const RELATIONS = ['Self', 'Spouse', 'Father', 'Mother', 'Other']

function Row({ k, v }: { k: string; v?: string }) {
  return (
    <div>
      <dt className="text-label text-foreground-muted">{k}</dt>
      <dd className="text-body">{v || '—'}</dd>
    </div>
  )
}

export default function ProfileTab({ lead }: { lead: Lead }) {
  const [editing, setEditing] = useState(false)
  return editing ? (
    <ProfileEdit lead={lead} onDone={() => setEditing(false)} />
  ) : (
    <ProfileView lead={lead} onEdit={() => setEditing(true)} />
  )
}

function ProfileView({ lead, onEdit }: { lead: Lead; onEdit: () => void }) {
  const p = lead.profile
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h3 className="text-heading">Profile</h3>
        <Button onClick={onEdit}>Edit</Button>
      </div>
      <Card>
        <h4 className="mb-3 text-subheading">Basic Details</h4>
        <dl className="grid gap-4 sm:grid-cols-3">
          <Row k="Profile Photo" />
          <Row k="First Name" v={lead.firstName} />
          <Row k="Last Name" v={lead.lastName} />
          <Row k="Date of Birth" v={p.dob ? fmtDate(p.dob) : ''} />
          <Row k="Relation" v={p.relation} />
          <Row k="Gender" v={p.gender} />
        </dl>
      </Card>
      <Card>
        <h4 className="mb-3 text-subheading">Contact Details</h4>
        <dl className="grid gap-4 sm:grid-cols-3">
          <Row k="Mobile Number" v={`${lead.countryCode} ${lead.mobile}`} />
          <Row k="Email Address" v={lead.email} />
          <Row k="Address" v={p.address} />
          <Row k="Social Media" v={p.socialMedia} />
        </dl>
      </Card>
      <Card>
        <h4 className="mb-3 text-subheading">Professional Details</h4>
        {p.professional ? (
          <p className="text-body">{p.professional}</p>
        ) : (
          <EmptyState
            title="No professional details found"
            description="Click on edit to add professional details"
          />
        )}
      </Card>
      <Card>
        <h4 className="mb-3 text-subheading">Educational Details</h4>
        {p.educational ? (
          <p className="text-body">{p.educational}</p>
        ) : (
          <EmptyState
            title="No educational details found"
            description="Click on edit to add educational details"
          />
        )}
      </Card>
    </div>
  )
}

function ProfileEdit({ lead, onDone }: { lead: Lead; onDone: () => void }) {
  const toast = useToast()
  const [first, setFirst] = useState(lead.firstName)
  const [last, setLast] = useState(lead.lastName)
  const [email, setEmail] = useState(lead.email)
  const [mobile, setMobile] = useState(lead.mobile)
  const [p, setP] = useState<Profile>(lead.profile)
  const set = (patch: Partial<Profile>) => setP({ ...p, ...patch })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h3 className="text-heading">Profile</h3>
        <div className="flex gap-2">
          <Button onClick={onDone}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!first.trim()}
            onClick={() => {
              updateLead(CURRENT_USER_ID, lead.id, {
                firstName: first.trim(),
                lastName: last,
                email,
                mobile,
                profile: p,
              })
              toast('Profile saved')
              onDone()
            }}
          >
            Save
          </Button>
        </div>
      </div>
      <Card className="grid gap-4 sm:grid-cols-2">
        <FormField label="Profile Photo">
          <input type="file" accept=".jpeg,.png,.jpg,.gif" aria-label="Profile photo" />
          <span className="text-caption text-foreground-muted">
            JPEG, PNG, JPG, GIF · up to 5 MB
          </span>
        </FormField>
        <FormField label="First Name" required error={first.trim() ? undefined : 'Required'}>
          <Input value={first} onChange={(e) => setFirst(e.target.value)} />
        </FormField>
        <FormField label="Last Name">
          <Input value={last} onChange={(e) => setLast(e.target.value)} />
        </FormField>
        <FormField label="Date of Birth">
          <Input type="date" value={p.dob ?? ''} onChange={(e) => set({ dob: e.target.value })} />
        </FormField>
        <FormField label="Relation">
          <Select
            options={RELATIONS}
            placeholder="Select"
            value={p.relation ?? ''}
            onChange={(e) => set({ relation: e.target.value })}
          />
        </FormField>
        <fieldset className="flex items-center gap-4 text-body">
          <legend className="text-label text-foreground-muted">Gender</legend>
          {(['Male', 'Female'] as const).map((g) => (
            <label key={g} className="flex items-center gap-1">
              <input
                type="radio"
                name="gender"
                className="accent-brand"
                checked={p.gender === g}
                onChange={() => set({ gender: g })}
              />{' '}
              {g}
            </label>
          ))}
        </fieldset>
        <FormField label="Mobile Number">
          <Input value={mobile} onChange={(e) => setMobile(e.target.value)} />
        </FormField>
        <FormField label="Email Address">
          <Input value={email} onChange={(e) => setEmail(e.target.value)} />
        </FormField>
        <FormField label="Address">
          <Input value={p.address ?? ''} onChange={(e) => set({ address: e.target.value })} />
        </FormField>
        <FormField label="Social Media">
          <Input
            value={p.socialMedia ?? ''}
            onChange={(e) => set({ socialMedia: e.target.value })}
          />
        </FormField>
        <FormField label="Professional Details">
          <Input
            value={p.professional ?? ''}
            onChange={(e) => set({ professional: e.target.value })}
          />
        </FormField>
        <FormField label="Educational Details">
          <Input
            value={p.educational ?? ''}
            onChange={(e) => set({ educational: e.target.value })}
          />
        </FormField>
      </Card>
    </div>
  )
}
