import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { BillingBatch } from '@shared/api/planning'
import BillingBatchList from './BillingBatchList'
import BillingBatchPanel from './BillingBatchPanel'
import BillingForm from './BillingForm'

/**
 * Billing from a certified milestone. Preview first (included and excluded rows, what was already
 * billed, the new amount); creating a batch pins the preview's digest, and issuing needs the batch
 * to be approved and the digest to still match. Never uses the legacy "complete stage" shortcut,
 * which can invoice as a side effect.
 *
 * The open batch and the chosen certificate are in the URL (`batch`, `focus`: the name the server's links use), so the person
 * who approves can be sent a link and a refresh keeps the page.
 */
export default function BillingTab({ projectId }: { projectId: string }) {
  const [search, setSearch] = useSearchParams()
  const batchId = search.get('batch') ?? ''
  const [created, setCreated] = useState<BillingBatch | null>(null)
  const [revision, setRevision] = useState(0)
  const refreshList = () => setRevision((n) => n + 1)
  // A batch created after the person left this tab must not pull them back to it.
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const show = (what: { batch?: string; certificate?: string }, replace = false) =>
    setSearch(
      (current) => {
        const next = new URLSearchParams(current)
        next.set('tab', 'billing')
        next.delete('batch')
        next.delete('focus')
        if (what.batch) next.set('batch', what.batch)
        if (what.certificate) next.set('focus', what.certificate)
        return next
      },
      { replace },
    )
  const open = (id: string) => {
    setCreated(null)
    show({ batch: id })
  }

  return (
    <div className="flex flex-col gap-4">
      <BillingForm
        projectId={projectId}
        certificateId={search.get('focus') ?? ''}
        previewHidden={batchId !== ''}
        onCertificate={(id) => show({ certificate: id }, true)}
        onPreview={() => batchId && show({})}
        onCreated={(batch) => {
          if (!mounted.current) return
          setCreated(batch)
          show({ batch: batch.id })
          refreshList()
        }}
      />
      {batchId && (
        <BillingBatchPanel
          key={batchId}
          projectId={projectId}
          batchId={batchId}
          initial={created?.id === batchId ? created : null}
          onChanged={refreshList}
          onClose={() => show({})}
        />
      )}
      <BillingBatchList projectId={projectId} revision={revision} openId={batchId} onOpen={open} />
    </div>
  )
}
