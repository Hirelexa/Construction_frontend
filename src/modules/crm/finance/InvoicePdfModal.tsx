import { useState } from 'react'
import { Download } from 'lucide-react'
import { Button, Modal, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useSession } from '@shared/auth/session'
import { useOrganizationLogo } from '@shared/branding/useOrganizationLogo'
import { imageUrlToEmbeddedLogo } from '@shared/branding/logoDataUrl'
import { escapeHtml, withSignature } from '@shared/branding/signature'
import SignatureToggle from '@shared/branding/SignatureToggle'
import { downloadBlob } from '@shared/utils/download'
import { downloadHtmlAsPdf } from '@shared/utils/htmlPdf'
import logo from '../../../assets/bonsai-logo.png'
import { loadInvoice, loadSignature } from './api'
import { invoiceHtml } from './invoiceHtml'
import { withPdfStyle, withPrintStyle, withWordStyle } from './printStyle'
import { useFinance } from './useFinance'

type Props = { invoiceId: string; onClose: () => void }

/** The formatted invoice to look at, then save as PDF or Word. Works like the demand letter's. */
export default function InvoicePdfModal({ invoiceId, onClose }: Props) {
  const { projectId, name } = useFinance()
  const organization = useSession()?.organization ?? ''
  const { url: logoUrl, loading: logoLoading } = useOrganizationLogo()
  const [signed, setSigned] = useState(true)
  const [saving, setSaving] = useState(false)
  const toast = useToast()
  const found = useAsync(
    `invoice-pdf:${projectId}:${invoiceId}:${logoUrl ?? ''}`,
    async () => {
      const [invoice, image, signature] = await Promise.all([
        loadInvoice(projectId, invoiceId),
        imageUrlToEmbeddedLogo(logoUrl ?? logo),
        loadSignature(projectId),
      ])
      const logoTag = image
        ? `<img src="${image.dataUrl}" width="${image.width}" height="${image.height}" alt="${escapeHtml(organization || 'Company logo')}" style="width:${image.width}px;height:${image.height}px;display:block;" />`
        : ''
      return {
        html: invoiceHtml(invoice, { project: name, company: organization, logoTag }),
        signature,
        filename: `Invoice-${invoice.number.replace(/\//g, '-')}`,
      }
    },
    { enabled: !logoLoading },
  )
  // Only the answer to this request: an earlier one may miss a payment recorded since.
  const doc = found.loading ? undefined : found.data
  const html = doc && withSignature(doc.html, signed ? doc.signature : null)

  const downloadWord = () => {
    if (!doc || !html) return
    downloadBlob(
      `${doc.filename}.doc`,
      new Blob(['\ufeff', withWordStyle(html)], { type: 'application/msword;charset=utf-8' }),
    )
  }
  const downloadPdf = async () => {
    if (!doc || !html) return
    setSaving(true)
    try {
      await downloadHtmlAsPdf(withPdfStyle(html), doc.filename, 'auto')
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Demand invoice"
      subtitle="Preview this formatted invoice, then download it as Word or PDF."
      className="max-w-[820px]"
      footer={
        <>
          {doc && (
            <div className="mr-auto flex items-center">
              <SignatureToggle signature={doc.signature} checked={signed} onChange={setSigned} />
            </div>
          )}
          <Button disabled={!doc} onClick={downloadWord}>
            <Download size={13} className="mr-1.5" /> Word
          </Button>
          <Button disabled={!doc || saving} onClick={() => void downloadPdf()}>
            <Download size={13} className="mr-1.5" /> {saving ? 'Preparing PDF…' : 'PDF'}
          </Button>
          <Button onClick={onClose}>Close</Button>
        </>
      }
    >
      {doc ? (
        <iframe
          title="Invoice preview"
          srcDoc={withPrintStyle(html ?? '')}
          className="h-[520px] w-full rounded-control border border-line bg-white"
        />
      ) : found.error ? (
        <p role="alert" className="py-16 text-center text-body text-danger">
          {errorMessage(found.error)}
        </p>
      ) : (
        <p role="status" className="py-16 text-center text-body text-foreground-muted">
          Preparing invoice…
        </p>
      )}
    </Modal>
  )
}
