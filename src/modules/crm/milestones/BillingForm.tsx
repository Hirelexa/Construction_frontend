import { useRef, useState } from 'react'
import { Button, Card, FormField, Select, useToast } from '@shared/components'
import {
  IntentKeys,
  billing,
  type BillingBatch,
  type BillingInput,
  type BillingPreview,
} from '@shared/api/planning'
import { errorMessage } from '@shared/api/client'
import { PickerField, towerOptions, unitOptions, useRc2Query } from '@shared/planning'
import { billableCertificateOptions, certificateFromLink, useCommand } from './billing'
import BillingLines from './BillingLines'
import BillingProblem from './BillingProblem'

const blank = {
  certificate_id: '',
  certificate_version: '1',
  kind: 'project',
  tower_id: '',
  unit_id: '',
}

/**
 * Choose a certificate and preview what it bills, then make a batch of that preview. A certificate
 * named in the URL is chosen on arrival, with its version and scope.
 */
export default function BillingForm({
  projectId,
  certificateId,
  previewHidden,
  onCertificate,
  onPreview,
  onCreated,
}: {
  projectId: string
  /** The certificate the URL names. */
  certificateId: string
  /** A batch is open: its figures show instead of the preview's. */
  previewHidden: boolean
  onCertificate: (id: string) => void
  onPreview: () => void
  onCreated: (batch: BillingBatch) => void
}) {
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const command = useCommand()
  const [f, setF] = useState(blank)
  const [preview, setPreview] = useState<BillingPreview | null>(null)
  const [linkProblem, setLinkProblem] = useState<string | null>(null)
  /** The last certificate of the URL that was dealt with, so later edits are not overwritten. */
  const [handled, setHandled] = useState('')

  const waiting = certificateId !== '' && certificateId !== handled
  const linked = useRc2Query(
    `billing-cert:${projectId}:${certificateId}`,
    () => certificateFromLink(projectId, certificateId),
    waiting,
  )
  if (waiting && linked.status === 'ready') {
    const { certificate, problem } = linked.data
    setHandled(certificateId)
    setLinkProblem(problem)
    setPreview(null)
    setF(
      certificate
        ? {
            certificate_id: certificate.id,
            certificate_version: String(certificate.version),
            kind: certificate.scope.kind,
            tower_id: certificate.scope.tower_id ?? '',
            unit_id: certificate.scope.unit_id ?? '',
          }
        : blank,
    )
  }
  const linkMessage = !waiting
    ? linkProblem
    : linked.status === 'denied'
      ? 'Your role cannot read certificates, so the one in this link could not be opened.'
      : linked.status === 'error'
        ? `The certificate in this link could not be loaded. ${errorMessage(linked.error)}`
        : null

  const set = (k: keyof typeof f, v: string) => {
    setF((c) => ({ ...c, [k]: v }))
    setPreview(null)
  }
  const input: BillingInput | null =
    f.certificate_id &&
    /^[1-9]\d*$/.test(f.certificate_version) &&
    (f.kind !== 'tower' || f.tower_id) &&
    (f.kind !== 'unit' || f.unit_id)
      ? {
          certificate_id: f.certificate_id,
          certificate_version: Number(f.certificate_version),
          scope: {
            kind: f.kind as 'project',
            ...(f.kind === 'tower' ? { tower_id: f.tower_id } : {}),
            ...(f.kind === 'unit' ? { unit_id: f.unit_id } : {}),
          },
        }
      : null

  const runPreview = () => {
    if (!input) return
    onPreview()
    void command.run(async () => {
      setPreview(null)
      setPreview(await billing.preview(projectId, keys.current.keyFor('preview', input), input))
      // The next preview is a new question: what can be billed may have changed meanwhile.
      keys.current.settle('preview')
    })
  }
  const create = () =>
    preview &&
    void command.run(async () => {
      const body = { preview_id: preview.preview_id, source_digest: preview.source_digest }
      const made = await billing.create(projectId, keys.current.keyFor('batch', body), body)
      setPreview(null)
      toast('Billing batch created')
      onCreated(made)
    })

  return (
    <>
      <Card>
        <h2 className="text-subheading">Bill from a certificate</h2>
        {linkMessage && (
          <p role="alert" className="mt-3 rounded-control bg-warning-soft px-3 py-2 text-body">
            {linkMessage}
          </p>
        )}
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <PickerField
            label="Certificate"
            required
            value={f.certificate_id}
            onChange={(id, o) => {
              setF((c) => ({
                ...c,
                certificate_id: id,
                certificate_version: String(o?.meta?.version ?? '1'),
                kind: String(o?.meta?.kind ?? c.kind),
                tower_id: String(o?.meta?.tower_id ?? ''),
                unit_id: String(o?.meta?.unit_id ?? ''),
              }))
              setPreview(null)
              setLinkProblem(null)
              setHandled(id)
              onCertificate(id)
            }}
            load={billableCertificateOptions(projectId)}
            placeholder="Search by reference"
          />
          <FormField label="Scope">
            <Select
              options={['project', 'tower', 'unit']}
              value={f.kind}
              onChange={(e) => set('kind', e.target.value)}
            />
          </FormField>
          {f.kind === 'tower' && (
            <PickerField
              label="Tower"
              required
              value={f.tower_id}
              onChange={(id) => set('tower_id', id)}
              load={towerOptions(projectId)}
            />
          )}
          {f.kind === 'unit' && (
            <PickerField
              label="Unit"
              required
              value={f.unit_id}
              onChange={(id) => set('unit_id', id)}
              load={unitOptions(projectId)}
              placeholder="Search by unit number"
            />
          )}
        </div>
        <div className="mt-3">
          <Button variant="primary" disabled={!input || command.busy} onClick={runPreview}>
            Preview billing
          </Button>
        </div>
      </Card>
      <BillingProblem
        problem={command.problem}
        onStale={<span>Choose the certificate again and run a new preview.</span>}
      />
      {preview && !previewHidden && (
        <>
          <BillingLines projectId={projectId} figures={preview} />
          <div>
            <Button variant="primary" disabled={command.busy} onClick={create}>
              Create batch for review
            </Button>
          </div>
        </>
      )}
    </>
  )
}
