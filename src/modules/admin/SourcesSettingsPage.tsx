import { useState } from 'react'
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Plus,
  QrCode,
  Trash2,
  Unplug,
} from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { listLeadSources, type LeadSource } from '@shared/api/leadSources'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  useToast,
} from '@shared/components'
import { loadAllProjects } from '@shared/projects/projectsApi'
import {
  captureFormUrl,
  createIntakeKey,
  loadCaptureForms,
  loadIntakeKeys,
  revokeIntakeKey,
  type CaptureForm,
  type IntakeKeyCreated,
  type IntakeKeyStatus,
} from '@modules/crm/marketing/api'
import CaptureFormModal from '@modules/crm/marketing/CaptureFormModal'

const KIND_LABEL: Record<LeadSource['kind'], string> = {
  digital: 'Digital',
  offline: 'Physical',
  built_in: 'Built in',
}

export default function SourcesSettingsPage() {
  const toast = useToast()
  const canManageSources = useCan('sales:sources')
  const canConnectMarketing = useCan('marketing:connect')
  const canConnect = canManageSources || canConnectMarketing
  const [rev, setRev] = useState(0)
  const refresh = () => setRev((r) => r + 1)

  const projectsAsync = useAsync('admin-sources:projects', loadAllProjects)
  const sourcesAsync = useAsync('admin-sources:sources', listLeadSources)
  const projects = projectsAsync.data ?? []
  const sources = (sourcesAsync.data ?? []).filter((s) => s.isActive)

  const [selectedProjectId, setProjectId] = useState('')
  const defaultProject = (projects.find((p) => p.status !== 'archived') ?? projects[0])?.id ?? ''
  const projectId = selectedProjectId || defaultProject

  const keysAsync = useAsync(
    projectId ? `admin-sources:keys:${projectId}:${rev}` : 'admin-sources:keys:none',
    () => (projectId ? loadIntakeKeys(projectId) : Promise.resolve([] as IntakeKeyStatus[])),
  )
  const formsAsync = useAsync(
    projectId ? `admin-sources:forms:${projectId}:${rev}` : 'admin-sources:forms:none',
    () => (projectId ? loadCaptureForms(projectId) : Promise.resolve([] as CaptureForm[])),
  )

  const [keyModalSource, setKeyModalSource] = useState<LeadSource | null>(null)
  const [keyName, setKeyName] = useState('')
  const [createdKey, setCreatedKey] = useState<IntakeKeyCreated | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const [formModal, setFormModal] = useState<{
    source: LeadSource
    form: CaptureForm | null
  } | null>(null)

  const keys = (keysAsync.data ?? []).filter((k) => !k.revokedAt)
  const forms = formsAsync.data ?? []

  const openCreateKey = (source: LeadSource) => {
    setKeyModalSource(source)
    setKeyName(`${source.name} API key`)
    setCreatedKey(null)
  }

  const handleCreateKey = async () => {
    if (!projectId || !keyModalSource || !keyName.trim()) return
    setBusyId(keyModalSource.id)
    try {
      const created = await createIntakeKey(projectId, keyModalSource.id, keyName)
      setCreatedKey(created)
      refresh()
      toast(`API intake key created for ${keyModalSource.name}.`)
    } catch (cause) {
      toast(errorMessage(cause))
    } finally {
      setBusyId(null)
    }
  }

  const handleRevokeKey = async (k: IntakeKeyStatus) => {
    if (!projectId) return
    setBusyId(k.id)
    try {
      await revokeIntakeKey(projectId, k.sourceId, k.id)
      refresh()
      toast('Intake key revoked.')
    } catch (cause) {
      toast(errorMessage(cause))
    } finally {
      setBusyId(null)
    }
  }

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value)
      toast(`${label} copied.`)
    } catch (cause) {
      toast(errorMessage(cause))
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Settings"
        title="Lead sources, API keys & QR forms"
        subtitle="Manage per-source intake API keys for external webhooks and generate QR codes or capture forms for websites, newspapers, and hoardings."
        actions={
          projects.length > 0 ? (
            <div className="min-w-[220px]">
              <select
                aria-label="Project"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="h-[38px] w-full rounded-control border border-line-input bg-surface px-[12px] text-input text-foreground-ink shadow-xs outline-none hover:border-brand-light focus:border-brand focus:ring-3 focus:ring-brand/15"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          ) : undefined
        }
      />

      {projectsAsync.error || sourcesAsync.error ? (
        <EmptyState
          title="Could not load sources configuration"
          description={errorMessage(projectsAsync.error ?? sourcesAsync.error)}
        />
      ) : projects.length === 0 && !projectsAsync.loading ? (
        <EmptyState
          title="No projects yet"
          description="Create a project first to generate intake API keys and QR lead capture forms."
        />
      ) : sources.length === 0 && !sourcesAsync.loading ? (
        <EmptyState
          title="No active lead sources"
          description="Enable at least one lead source before creating API keys or QR forms."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {sources.map((source) => {
            const sourceKeys = keys.filter((k) => k.sourceId === source.id)
            const sourceForms = forms.filter((f) => f.sourceId === source.id)
            return (
              <Card key={source.id} className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <h2 className="text-heading">{source.name}</h2>
                    <Badge tone="neutral">{KIND_LABEL[source.kind]}</Badge>
                    {(sourceKeys.length > 0 || sourceForms.some((f) => f.isActive)) && (
                      <Badge tone="success">
                        <CheckCircle2 size={11} className="mr-1" /> Connected
                      </Badge>
                    )}
                  </div>
                  {canConnect && (
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={() => openCreateKey(source)}>
                        <KeyRound size={14} className="mr-1.5" /> New API key
                      </Button>
                      <Button
                        variant="primary"
                        onClick={() => setFormModal({ source, form: null })}
                      >
                        <QrCode size={14} className="mr-1.5" /> Create QR / Form
                      </Button>
                    </div>
                  )}
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="rounded-card border border-line bg-canvas p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-label uppercase text-foreground-muted">
                        API Intake Keys
                      </span>
                      <span className="text-caption text-foreground-muted">
                        {sourceKeys.length} active
                      </span>
                    </div>
                    {sourceKeys.length === 0 ? (
                      <p className="mt-2 text-caption text-foreground-muted">
                        No API key yet. Create one to accept JSON webhooks at{' '}
                        <code>/api/v1/intake/leads</code>.
                      </p>
                    ) : (
                      <ul className="mt-2 flex flex-col gap-2">
                        {sourceKeys.map((k) => (
                          <li
                            key={k.id}
                            className="flex items-center justify-between gap-2 rounded-control border border-line bg-surface px-3 py-2 text-caption"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-medium text-foreground-ink">
                                {k.name}
                              </div>
                              <div className="text-foreground-muted">
                                Prefix: <code>{k.keyPrefix}…</code>
                                {k.lastUsedAt
                                  ? ` · Last used ${new Date(k.lastUsedAt).toLocaleDateString()}`
                                  : ' · Never used'}
                              </div>
                            </div>
                            {canConnect && (
                              <Button
                                variant="danger"
                                className="h-7 px-2 text-[11px]"
                                disabled={busyId === k.id}
                                onClick={() => void handleRevokeKey(k)}
                              >
                                <Trash2 size={12} className="mr-1" /> Revoke
                              </Button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-card border border-line bg-canvas p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-label uppercase text-foreground-muted">
                        QR Codes & Capture Forms
                      </span>
                      <span className="text-caption text-foreground-muted">
                        {sourceForms.length} created
                      </span>
                    </div>
                    {sourceForms.length === 0 ? (
                      <p className="mt-2 text-caption text-foreground-muted">
                        No QR code or web form yet. Generate one for hoardings, newspapers, or
                        website embeds.
                      </p>
                    ) : (
                      <ul className="mt-2 flex flex-col gap-2">
                        {sourceForms.map((f) => {
                          const url = captureFormUrl(f.token)
                          return (
                            <li
                              key={f.id}
                              className="flex items-center justify-between gap-2 rounded-control border border-line bg-surface px-3 py-2 text-caption"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate font-medium text-foreground-ink">
                                    {f.name}
                                  </span>
                                  <Badge tone={f.isActive ? 'success' : 'neutral'}>
                                    {f.isActive ? 'Active' : 'Paused'}
                                  </Badge>
                                </div>
                                <div className="truncate text-foreground-muted">
                                  {f.submissionsCount} leads · {url}
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-1">
                                <Button
                                  className="h-7 px-2 text-[11px]"
                                  onClick={() => setFormModal({ source, form: f })}
                                >
                                  <QrCode size={12} className="mr-1" /> QR
                                </Button>
                                <a
                                  href={url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Open live form"
                                  className="inline-flex h-7 items-center justify-center rounded-control border border-line px-2 text-[11px] text-foreground-body hover:border-brand hover:text-brand"
                                >
                                  <ExternalLink size={12} />
                                </a>
                              </div>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <Modal
        open={Boolean(keyModalSource)}
        onClose={() => !busyId && setKeyModalSource(null)}
        closeOnBackdrop={!createdKey && !busyId}
        title={
          createdKey
            ? `API Key for ${keyModalSource?.name ?? ''}`
            : `Create API Intake Key · ${keyModalSource?.name ?? ''}`
        }
        subtitle="Use this key in X-Intake-Key header when sending leads from external websites, Meta forms, or custom scripts."
        footer={
          createdKey ? (
            <Button onClick={() => setKeyModalSource(null)}>Done</Button>
          ) : (
            <>
              <Button onClick={() => setKeyModalSource(null)} disabled={Boolean(busyId)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={Boolean(busyId) || !keyName.trim()}
                onClick={() => void handleCreateKey()}
              >
                <Plus size={14} className="mr-1.5" />
                {busyId ? 'Creating…' : 'Create API key'}
              </Button>
            </>
          )
        }
      >
        {!createdKey ? (
          <FormField label="Key name" required>
            <Input
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              maxLength={80}
              autoFocus
            />
          </FormField>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-caption text-danger">
              Copy this API key now. For security, it will not be shown again once you close this
              dialog.
            </p>
            <code className="block overflow-x-auto rounded-control border border-line bg-canvas px-3 py-2 text-caption text-foreground-ink">
              {createdKey.key}
            </code>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void copyText(createdKey.key, 'API key')}>
                <Copy size={14} className="mr-1.5" /> Copy API key
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  if (!projectId || !keyModalSource) return
                  void revokeIntakeKey(projectId, keyModalSource.id, createdKey.id).then(() => {
                    refresh()
                    setKeyModalSource(null)
                    toast('API key revoked.')
                  })
                }}
              >
                <Unplug size={14} className="mr-1.5" /> Revoke
              </Button>
            </div>
            <div className="rounded-card border border-line bg-canvas p-3 text-caption text-foreground-muted">
              <div>
                <strong>Endpoint:</strong> <code>POST /api/v1/intake/leads</code>
              </div>
              <div className="mt-1">
                <strong>Header:</strong> <code>X-Intake-Key: {createdKey.key}</code>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {formModal && projectId && (
        <CaptureFormModal
          open={Boolean(formModal)}
          projectId={projectId}
          sourceId={formModal.source.id}
          sourceName={formModal.source.name}
          initialForm={formModal.form}
          canManage={canConnect}
          onClose={() => setFormModal(null)}
          onChanged={refresh}
        />
      )}
    </div>
  )
}
