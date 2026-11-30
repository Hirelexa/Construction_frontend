import { useRef, useState } from 'react'
import { Eye, FileText, Printer } from 'lucide-react'
import { Badge, Button, FilePreviewDialog, Modal, useToast } from '@shared/components'
import { ApiError } from '@shared/api/client'
import { useCan } from '@shared/auth/useCan'
import { downloadBlob } from '@shared/utils/download'
import { fmtDayTime, toLocalMinute } from '@shared/utils/format'
import {
  attachSignedCopy,
  contractPdf,
  downloadDocument,
  errorMessage,
  generateContract,
  getContract,
  PERM,
  uploadErrorMessage,
  type Contract,
  type ContractDetail,
} from './api'

type Props = {
  projectId: string
  bookingId: string
  bookingLabel: string
  contracts: readonly Contract[]
  /** Contracts cannot be generated for a cancelled booking or one without a primary buyer. */
  blockedReason: string | null
  onChanged: () => void
}

/** A booking's generated contracts: generate, read, print two copies and attach the signed scan. */
export default function ContractsSection({
  projectId,
  bookingId,
  bookingLabel,
  contracts,
  blockedReason,
  onChanged,
}: Props) {
  const toast = useToast()
  const canGenerate = useCan(PERM.contracts)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<ContractDetail | null>(null)
  const latest = contracts.reduce<Contract | null>(
    (best, c) => (!best || c.generation > best.generation ? c : best),
    null,
  )

  const generate = async () => {
    setBusy(true)
    try {
      const contract = await generateContract(projectId, bookingId)
      setOpen(contract)
      onChanged()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const view = async (id: string) => {
    try {
      setOpen(await getContract(id))
    } catch (error) {
      toast(errorMessage(error))
    }
  }

  return (
    <section aria-label="Contracts">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-subheading">Agreement</h3>
        {canGenerate && (
          <Button
            disabled={busy || blockedReason !== null}
            title={blockedReason ?? undefined}
            onClick={() => void generate()}
          >
            <FileText size={13} className="mr-2" />
            {latest ? 'Generate again' : 'Generate contract'}
          </Button>
        )}
      </div>
      {blockedReason && canGenerate && (
        <p className="mt-1 text-caption text-foreground-muted">{blockedReason}</p>
      )}
      <ul className="mt-2 flex flex-col gap-2">
        {[...contracts]
          .sort((a, b) => b.generation - a.generation)
          .map((c) => (
            <li
              key={c.id}
              className="flex items-center gap-3 rounded-control border border-line px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <div className="text-body">
                  Generation {c.generation} · {c.template_name} v{c.template_version}
                </div>
                <div className="text-caption text-foreground-muted">
                  {fmtDayTime(toLocalMinute(c.generated_at))}
                </div>
              </div>
              <Badge tone={c.signed ? 'success' : 'outline'}>
                {c.signed ? 'Signed copy attached' : 'Not signed yet'}
              </Badge>
              <Button className="h-[30px] px-3" onClick={() => void view(c.id)}>
                Open
              </Button>
            </li>
          ))}
        {contracts.length === 0 && (
          <li className="py-3 text-center text-body text-foreground-muted">
            No contract generated yet
          </li>
        )}
      </ul>

      {open && (
        <ContractModal
          contract={open}
          bookingLabel={bookingLabel}
          isLatest={latest === null || latest.id === open.id || open.generation > latest.generation}
          onClose={() => setOpen(null)}
          onSigned={(doc) => {
            setOpen({ ...open, signed: true, signed_document_id: doc })
            onChanged()
          }}
        />
      )}
    </section>
  )
}

type ModalProps = {
  contract: ContractDetail
  bookingLabel: string
  isLatest: boolean
  onClose: () => void
  onSigned: (documentId: string) => void
}

function ContractModal({ contract, bookingLabel, isLatest, onClose, onSigned }: ModalProps) {
  const toast = useToast()
  const canAttach = useCan(PERM.contracts)
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)
  const [previewing, setPreviewing] = useState<'agreement' | 'signed' | null>(null)

  const print = async () => {
    setBusy(true)
    try {
      const pdf = await contractPdf(contract.id, 2)
      downloadBlob(`agreement-${bookingLabel.replace('#', '')}-g${contract.generation}.pdf`, pdf)
      toast('Two copies downloaded: company and customer')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const attach = async (file: File) => {
    if (file.size > 10 * 1024 * 1024) {
      setRefused(uploadErrorMessage(new ApiError(413, 'payload_too_large', ''), file.name))
      return
    }
    setBusy(true)
    setRefused(null)
    try {
      const doc = await attachSignedCopy(contract.id, file)
      toast('Signed copy attached. Checking for viruses…')
      onSigned(doc.id)
    } catch (error) {
      setRefused(uploadErrorMessage(error, file.name))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Agreement · booking ${bookingLabel}`}
      subtitle={`Generation ${contract.generation} from ${contract.template_name} v${contract.template_version}. Print two copies, sign on paper, then attach the scan.`}
      className="max-w-[720px]"
      footer={
        <>
          <Button onClick={onClose}>Close</Button>
          <Button onClick={() => setPreviewing('agreement')}>
            <Eye size={13} className="mr-2" /> Preview
          </Button>
          {contract.signed && contract.signed_document_id && (
            <Button onClick={() => setPreviewing('signed')}>
              <Eye size={13} className="mr-2" /> Preview signed copy
            </Button>
          )}
          {canAttach && isLatest && !contract.signed && (
            <Button disabled={busy} onClick={() => input.current?.click()}>
              Attach signed copy
            </Button>
          )}
          <Button variant="primary" disabled={busy} onClick={() => void print()}>
            <Printer size={13} className="mr-2" /> Download 2 copies (PDF)
          </Button>
        </>
      }
    >
      <pre className="max-h-[360px] overflow-y-auto whitespace-pre-wrap rounded-control border border-line bg-canvas p-4 font-sans text-body">
        {contract.rendered_body}
      </pre>
      {contract.signed && (
        <p className="mt-2 text-caption text-success">The signed copy is attached.</p>
      )}
      {refused && (
        <p role="alert" className="mt-2 text-caption text-danger">
          {refused}
        </p>
      )}
      {previewing === 'agreement' && (
        <FilePreviewDialog
          title={`Agreement ${bookingLabel} (version ${contract.generation})`}
          cacheKey={`contract-pdf:${contract.id}`}
          load={() => contractPdf(contract.id, 1)}
          onClose={() => setPreviewing(null)}
        />
      )}
      {previewing === 'signed' && contract.signed_document_id && (
        <FilePreviewDialog
          title={`Signed copy of ${bookingLabel}`}
          cacheKey={`contract-signed:${contract.signed_document_id}`}
          load={() => downloadDocument(contract.signed_document_id!)}
          onClose={() => setPreviewing(null)}
        />
      )}
      <input
        ref={input}
        type="file"
        hidden
        accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
        data-testid="signed-copy-input"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void attach(file)
        }}
      />
    </Modal>
  )
}
