import { useRef, useState } from 'react'
import { FileDrop, FormField, Input } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { IntentKeys, planning, toPaise } from '@shared/api/planning'
import { NamedSelect, PickerField, bankAccountOptions, displayMoney } from '@shared/planning'
import { bankLines } from './creditApi'

export type Clearance = { evidence_id?: string; bank_transaction_id?: string }

const thisMonth = () => new Date().toISOString().slice(0, 7)

/**
 * The bank's word that money arrived. Clearing needs either a line of a bank statement already in
 * the books, or a scanned bank advice. A suggested match on its own is not clearance.
 */
export default function ClearanceEvidence({
  projectId,
  amount,
  onChange,
}: {
  projectId: string
  /** The receipt's amount: the bank refuses any other line, so only those are offered. */
  amount?: string
  onChange: (c: Clearance) => void
}) {
  const keys = useRef(new IntentKeys())
  const [evidence, setEvidence] = useState('')
  const [fileName, setFileName] = useState('')
  const [account, setAccount] = useState('')
  const [month, setMonth] = useState(thisMonth())
  const [lineId, setLineId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const lines = useAsync(
    `clear-lines:${projectId}:${account}:${month}`,
    () => bankLines(projectId, account, month),
    { enabled: Boolean(account) && /^\d{4}-\d{2}$/.test(month) },
  )
  const credits = (lines.data ?? []).filter(
    (l) =>
      toPaise(l.credit) > 0n &&
      l.state !== 'matched' &&
      (amount === undefined || toPaise(l.credit) === toPaise(amount)),
  )
  const emit = (e: string, l: string) =>
    onChange({ ...(e ? { evidence_id: e } : {}), ...(l ? { bank_transaction_id: l } : {}) })
  const upload = async (f: File) => {
    setError(null)
    setEvidence('')
    emit('', lineId)
    try {
      const doc = await planning.upload(
        projectId,
        keys.current.keyFor('upload', { n: f.name, s: f.size, m: f.lastModified }),
        'settlement_evidence',
        f,
      )
      setEvidence(doc.document_id)
      setFileName(f.name)
      emit(doc.document_id, lineId)
    } catch (e) {
      setError(errorMessage(e))
    }
  }
  return (
    <div className="flex flex-col gap-3">
      <FormField label="Bank advice or statement extract" required>
        <FileDrop
          multiple={false}
          accept="application/pdf,image/png,image/jpeg"
          label="Attach the bank evidence (PDF, PNG or JPEG)"
          onFiles={(fs) => fs[0] && void upload(fs[0])}
        />
      </FormField>
      {evidence && <p className="text-caption text-foreground-muted">{fileName} attached</p>}
      <fieldset className="flex flex-col gap-3 rounded-control border border-line p-3">
        <legend className="px-1 text-caption text-foreground-muted">
          Also link a bank statement line (optional)
        </legend>
        <PickerField
          label="Bank account"
          value={account}
          onChange={(id) => {
            setAccount(id)
            setLineId('')
            emit(evidence, '')
          }}
          load={bankAccountOptions(projectId)}
        />
        <FormField label="Statement month">
          <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </FormField>
        <FormField label="Credit line on the statement">
          <NamedSelect
            options={credits.map((l) => ({
              id: l.id,
              label: `${l.txn_date} · ${l.description} · ${displayMoney(l.credit)}`,
            }))}
            placeholder={
              account
                ? credits.length
                  ? 'Choose the credit'
                  : amount === undefined
                    ? 'No credits that month'
                    : `No unused credit of ${displayMoney(amount)} that month`
                : 'Choose an account first'
            }
            value={lineId}
            onChange={(id) => {
              setLineId(id)
              emit(evidence, id)
            }}
          />
        </FormField>
      </fieldset>
      {error && (
        <p role="alert" className="text-body text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
