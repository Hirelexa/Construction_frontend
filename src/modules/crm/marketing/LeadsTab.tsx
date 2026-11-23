import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { FileSpreadsheet, PenLine, PlugZap, Upload } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  Chip,
  FormField,
  Input,
  Pagination,
  Select,
  Tabs,
  Textarea,
  useToast,
} from '@shared/components'
import type { BadgeTone } from '@shared/components'
import { useDataset } from '@shared/data/store'
import { BulkImportDrawer, LEADS_TEMPLATE } from '../sales/components/LeadFormDrawers'
import { CURRENT_USER_ID } from '../sales/constants'
import { fmtDateTime } from '../sales/format'
import { useLiveLeads } from '../sales/liveLeads'
import { createLead, listLeadRows } from '../sales/services/leadService'
import { useDb } from '../sales/store'
import type { LeadStatus } from '../sales/types'
import type { Row } from './api'
import { channelOfLead, GROUPS, sourceChoices, type GroupKind, type SourceChoices } from './groups'

const STATUS_TONE: Partial<Record<LeadStatus, BadgeTone>> = {
  Active: 'info',
  Interested: 'success',
  'Requested Callback': 'success',
  'Converted to Opportunity': 'dark',
  'Junk/Invalid': 'danger',
  Lost: 'danger',
}

const STATE_TONE_BY_STATE: Record<string, BadgeTone> = {
  Connected: 'success',
  'Built in': 'info',
  Manual: 'neutral',
  'Not connected': 'outline',
}

function downloadTemplate() {
  if (typeof URL.createObjectURL !== 'function') return
  const url = URL.createObjectURL(new Blob([LEADS_TEMPLATE], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'leads-template.csv'
  a.click()
  URL.revokeObjectURL(url)
}

type FormState = {
  type: GroupKind | ''
  source: string
  campaign: string
  name: string
  phone: string
  notes: string
}
const EMPTY: FormState = { type: '', source: '', campaign: '', name: '', phone: '', notes: '' }

function errors(f: FormState): Partial<Record<keyof FormState, string>> {
  const digits = f.phone.replace(/\D/g, '')
  return {
    ...(f.type ? {} : { type: 'Source type is required' }),
    // Channel partners have no list of sources to choose from.
    ...(f.type === 'partners' || f.source || !f.type ? {} : { source: 'Source is required' }),
    ...(f.name.trim() ? {} : { name: 'Enter the lead name' }),
    ...(!f.phone.trim()
      ? { phone: 'Enter a phone number' }
      : digits.length !== 10
        ? { phone: 'Enter a 10-digit phone number' }
        : {}),
  }
}

/** Add a lead by hand: first the type of source, then the source itself. Exported for its tests. */
export function ManualLeadForm({ choices }: { choices: SourceChoices }) {
  const toast = useToast()
  const [f, setF] = useState<FormState>(EMPTY)
  const [touched, setTouched] = useState(false)
  const err = touched ? errors(f) : {}
  const set = (k: keyof FormState, v: string) => setF((cur) => ({ ...cur, [k]: v }))
  const typeLabel = (t: GroupKind | '') => GROUPS.find((g) => g.kind === t)?.label ?? ''
  const options =
    f.type === 'digital' ? choices.digital : f.type === 'offline' ? choices.offline : []

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (Object.keys(errors(f)).length > 0) return
    const [first, ...rest] = f.name.trim().split(/\s+/)
    createLead(CURRENT_USER_ID, {
      firstName: first,
      lastName: rest.join(' '),
      mobile: f.phone.replace(/\D/g, ''),
      // The source is the real one (Google Ads, Hoardings, Channel partners...), so the lead is
      // counted under it in Marketing.
      source: f.type === 'partners' ? choices.partner : f.source,
      subSource: '',
      campaign: f.campaign.trim() || undefined,
      description: f.notes.trim(),
    })
    toast('Lead added')
    setF(EMPTY)
    setTouched(false)
  }

  return (
    <form
      className="grid flex-1 gap-3 sm:grid-cols-2 sm:grid-rows-[auto_auto_auto_1fr_auto]"
      onSubmit={submit}
      noValidate
    >
      <FormField label="Source type" required error={err.type}>
        <Select
          aria-label="Source type"
          placeholder="Choose a source type"
          options={GROUPS.map((g) => g.label)}
          value={typeLabel(f.type)}
          onChange={(e) => {
            const kind = GROUPS.find((g) => g.label === e.target.value)?.kind ?? ''
            setF((cur) => ({ ...cur, type: kind, source: '' }))
          }}
        />
      </FormField>
      {f.type === 'partners' ? (
        <p className="self-end pb-2 text-caption text-foreground-muted" aria-live="polite">
          Recorded under {choices.partner}. There is nothing more to choose.
        </p>
      ) : (
        <FormField label="Source" required error={err.source}>
          <Select
            aria-label="Source"
            placeholder={f.type ? 'Choose a source' : 'Choose a source type first'}
            options={options}
            value={f.source}
            disabled={!f.type}
            onChange={(e) => set('source', e.target.value)}
          />
        </FormField>
      )}
      <FormField label="Lead name" required error={err.name}>
        <Input
          aria-label="Lead name"
          placeholder="Full name"
          value={f.name}
          onChange={(e) => set('name', e.target.value)}
        />
      </FormField>
      <FormField label="Phone" required error={err.phone}>
        <Input
          aria-label="Phone"
          type="tel"
          inputMode="numeric"
          placeholder="10-digit mobile number"
          value={f.phone}
          onChange={(e) => set('phone', e.target.value)}
        />
      </FormField>
      <div className="sm:col-span-2">
        <FormField label="Campaign">
          <Input
            aria-label="Campaign"
            placeholder="e.g. Diwali hoarding"
            value={f.campaign}
            onChange={(e) => set('campaign', e.target.value)}
          />
        </FormField>
      </div>
      <div className="flex flex-col sm:col-span-2 [&>label]:flex-1">
        <FormField label="Notes">
          <Textarea
            aria-label="Notes"
            className="flex-1"
            placeholder="Anything the sales team should know"
            value={f.notes}
            onChange={(e) => set('notes', e.target.value)}
          />
        </FormField>
      </div>
      <div className="flex justify-end sm:col-span-2">
        <Button variant="primary" type="submit">
          Add lead
        </Button>
      </div>
    </form>
  )
}
/** All leads in one place, plus how leads from channels without an API are brought in. UI only. */
export default function LeadsTab({ summaryRows }: { summaryRows?: Row[] }) {
  const d = useDataset()
  const [channelFilter, setChannelFilter] = useState<string>('all')
  const [bulkOpen, setBulkOpen] = useState(false)
  const [group, setGroup] = useState<GroupKind | 'all'>('all')
  const [page, setPage] = useState(1)
  const [pageRows, setPageRows] = useState(20)
  useLiveLeads() // loads this project's real leads into the Sales store
  const db = useDb()

  const choices = sourceChoices(summaryRows, d.channels)
  const channelRows = summaryRows ?? []

  const allLeads = useMemo(
    () =>
      listLeadRows(db)
        .map((l) => ({ ...l, channel: channelOfLead(l, d.channels) }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [db, d.channels],
  )
  const inGroup = useMemo(
    () => allLeads.filter((l) => group === 'all' || l.channel.group === group),
    [allLeads, group],
  )
  const channelCounts = useMemo(() => {
    const m = new Map<string, number>()
    inGroup.forEach((l) => m.set(l.channel.name, (m.get(l.channel.name) ?? 0) + 1))
    return [...m.entries()].sort((x, y) => y[1] - x[1])
  }, [inGroup])
  const filtered = inGroup.filter(
    (l) => channelFilter === 'all' || l.channel.name === channelFilter,
  )
  const pages = Math.max(1, Math.ceil(filtered.length / pageRows))
  const current = Math.min(page, pages)
  const leadRows = filtered.slice((current - 1) * pageRows, current * pageRows)
  const duplicates = allLeads.filter((l) => l.duplicateCount > 0)

  const pickGroup = (g: GroupKind | 'all') => {
    setGroup(g)
    setChannelFilter('all')
    setPage(1)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-control bg-brand text-white">
              <PlugZap size={15} />
            </span>
            <div>
              <div className="text-eyebrow uppercase text-foreground-muted">Sources</div>
              <h2 className="text-heading">Leads by source</h2>
              <p className="text-caption text-foreground-muted">
                Every source and how many leads it has brought in. Connected and built-in sources
                send leads on their own; the rest are added by hand or by file.
              </p>
            </div>
          </div>
          {channelRows.length > 0 ? (
            <div>
              <div className="flex items-center gap-3 border-b border-line px-0 pb-2 text-label uppercase text-foreground-muted">
                <span className="flex-1">Source</span>
                <span>Leads</span>
              </div>
              <ul className="flex flex-col divide-y divide-line" aria-label="Leads by source">
                {channelRows.map((r) => (
                  <li key={r.key ?? r.label} className="flex items-center gap-3 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="text-subheading">{r.label}</span>{' '}
                      {r.state && (
                        <Badge tone={STATE_TONE_BY_STATE[r.state] ?? 'neutral'}>{r.state}</Badge>
                      )}
                    </span>
                    <span className="text-right">
                      <span className="text-subheading">{r.leads}</span>{' '}
                      <span className="text-caption text-foreground-muted">leads</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {d.channels.map((c) => (
                <li key={c.id}>
                  <Badge tone={STATE_TONE_BY_STATE[c.state] ?? 'neutral'}>{c.name}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="flex flex-col gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-control bg-navy text-white">
              <PenLine size={15} />
            </span>
            <div>
              <div className="text-eyebrow uppercase text-foreground-muted">Manual entry</div>
              <h2 className="text-heading">Add a lead by hand</h2>
              <p className="text-caption text-foreground-muted">
                Choose where the lead came from, then add their details.
              </p>
            </div>
          </div>
          <ManualLeadForm choices={choices} />
          <div className="flex flex-wrap items-center gap-2 rounded-card border border-line bg-pale px-3 py-3">
            <FileSpreadsheet size={16} className="text-brand" />
            <div className="min-w-0 flex-1">
              <div className="text-subheading">Lead sheet template (.csv)</div>
              <div className="text-caption text-foreground-muted">
                Keep your sheet in the same columns so the API can read it.
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={downloadTemplate}>Download template</Button>
              <Button variant="primary" onClick={() => setBulkOpen(true)}>
                <Upload size={14} className="mr-2" /> Bulk upload
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-eyebrow uppercase text-foreground-muted">Leads</div>
            <h2 className="text-heading">All leads and where they came from</h2>
            <p className="text-caption text-foreground-muted">
              The same leads you see in Sales, grouped by where they came from.
            </p>
          </div>
          <Link to="/sales/leads">
            <Button>Open in Sales</Button>
          </Link>
        </div>

        <div className="mt-3">
          <Tabs
            label="Marketing group"
            active={group}
            onChange={(id) => pickGroup(id as GroupKind | 'all')}
            items={[
              { id: 'all', label: 'All marketing', count: allLeads.length },
              ...GROUPS.map((g) => ({
                id: g.kind,
                label: g.label,
                count: allLeads.filter((l) => l.channel.group === g.kind).length,
              })),
            ]}
          />
        </div>
        <div className="mt-3 flex flex-wrap gap-1" role="group" aria-label="Source">
          <Chip
            active={channelFilter === 'all'}
            onClick={() => {
              setChannelFilter('all')
              setPage(1)
            }}
          >
            All sources
          </Chip>
          {channelCounts.map(([name, n]) => (
            <Chip
              key={name}
              active={channelFilter === name}
              onClick={() => {
                setChannelFilter(name)
                setPage(1)
              }}
            >
              {name} · {n}
            </Chip>
          ))}
        </div>

        <div className="thin-scroll mt-3 overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-body">
            <thead>
              <tr className="text-label uppercase text-foreground-muted">
                {['Lead', 'Source', 'Campaign', 'Arrived', 'Status'].map((h) => (
                  <th key={h} className="border-b border-line px-2 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {leadRows.map((l) => (
                <tr key={l.id} className="border-b border-line">
                  <td className="px-2 py-[10px] font-semibold">
                    {l.name}
                    <div className="text-caption font-normal text-foreground-muted">
                      {l.countryCode} {l.mobile}
                    </div>
                  </td>
                  <td className="px-2 py-[10px]">
                    <Badge tone="outline">{l.channel.name}</Badge>
                  </td>
                  <td className="px-2 py-[10px] text-foreground-muted">{l.campaign || '—'}</td>
                  <td className="px-2 py-[10px] text-foreground-muted">
                    {fmtDateTime(l.createdAt)}
                  </td>
                  <td className="px-2 py-[10px]">
                    <Badge tone={STATUS_TONE[l.status] ?? 'neutral'}>{l.status}</Badge>
                  </td>
                </tr>
              ))}
              {leadRows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-2 py-4 text-foreground-muted">
                    No leads for this selection.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="mt-3">
          <Pagination
            page={current}
            rows={pageRows}
            total={filtered.length}
            onPage={setPage}
            onRows={(n) => {
              setPageRows(n)
              setPage(1)
            }}
          />
        </div>
        <p className="mt-3 text-caption text-foreground-muted">
          {duplicates.length} leads arrived more than once and were merged into the original instead
          of being stored twice.
        </p>
      </Card>
      <BulkImportDrawer open={bulkOpen} onClose={() => setBulkOpen(false)} />
    </div>
  )
}
