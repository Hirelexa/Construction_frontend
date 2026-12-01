import { useState } from 'react'
import {
  Button,
  ChosenFile,
  Drawer,
  FileDrop,
  FormField,
  Input,
  Modal,
  Textarea,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { fmtDay, inr } from '@shared/utils/format'
import { attachFile, createSpend, fileProblem, newKey, voidSpend, type SpendItem } from './api'

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Up to 10 digits and 2 decimals, matching the server's limit of 1,000,000,000.00.
const AMOUNT = /^\d{1,10}(\.\d{1,2})?$/

type AddProps = {
  open: boolean
  onClose: () => void
  projectId: string
  /** The organization's active channels. */
  channels: { id: string; name: string }[]
  /** The channel to start on (a channel's own page); empty to choose. */
  defaultSourceId?: string
  onSaved: () => void
}

/** Log marketing spend against a channel (feeds cost per lead and the P&L). */
export function AddSpendDrawer({
  open,
  onClose,
  projectId,
  channels,
  defaultSourceId = '',
  onSaved,
}: AddProps) {
  const toast = useToast()
  const [sourceId, setSourceId] = useState(defaultSourceId)
  const [date, setDate] = useState(today)
  const [campaign, setCampaign] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // One key per attempt: pressing Add twice, or retrying after a dropped connection, is one entry.
  const [key, setKey] = useState(newKey)
  const valid = sourceId && AMOUNT.test(amount.trim()) && Number(amount) > 0 && date

  const reset = () => {
    setSourceId(defaultSourceId)
    setCampaign('')
    setAmount('')
    setNote('')
    setFile(null)
    setProblem(null)
    setKey(newKey())
  }

  const save = async () => {
    setBusy(true)
    setProblem(null)
    try {
      const entry = await createSpend(projectId, { sourceId, date, amount, campaign, note }, key)
      let warning = ''
      if (file) {
        try {
          await attachFile(projectId, entry.id, file)
        } catch (error) {
          warning = `, but the file was not attached (${errorMessage(error)})`
        }
      }
      toast(`${inr(Number(amount))} added${warning}`)
      reset()
      onSaved()
      onClose()
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer
      closeOnBackdrop={!busy}
      open={open}
      onClose={onClose}
      title="Add spend"
      subtitle="Money paid out on a channel."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid || busy} onClick={() => void save()}>
            Add spend
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Channel" required>
          <select
            aria-label="Channel"
            value={sourceId}
            onChange={(e) => setSourceId(e.target.value)}
            className="h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input"
          >
            <option value="">Select channel</option>
            {channels.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Date" required>
          <Input type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
        </FormField>
        <FormField label="Campaign">
          <Input
            value={campaign}
            onChange={(e) => setCampaign(e.target.value)}
            placeholder="e.g. Search · Cedar 3 BHK"
          />
        </FormField>
        <FormField label="Amount (₹)" required>
          <Input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="e.g. 25000 or 25000.50"
          />
        </FormField>
        <FormField label="Note">
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
        </FormField>
        <FileDrop
          multiple={false}
          accept="application/pdf,image/png,image/jpeg"
          label="Attach invoice or receipt"
          hint="PDF, PNG or JPEG, up to 10 MB"
          onFiles={([picked]) => {
            const why = fileProblem(picked)
            setFileError(why)
            setFile(why ? null : picked)
          }}
        />
        {file && (
          <ul aria-label="Chosen file">
            <ChosenFile
              file={file}
              onRemove={() => {
                setFile(null)
                setFileError(null)
              }}
            />
          </ul>
        )}
        {fileError && (
          <p role="alert" className="text-caption text-danger">
            {fileError}
          </p>
        )}
        {problem && (
          <p role="alert" className="text-body text-danger">
            {problem}
          </p>
        )}
      </div>
    </Drawer>
  )
}

type VoidProps = {
  entry: SpendItem | null
  projectId: string
  onClose: () => void
  onDone: () => void
}

/** Spend is a record: a wrong entry is voided with a reason (and entered again), never edited. */
export function VoidSpendModal({ entry, projectId, onClose, onDone }: VoidProps) {
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async () => {
    if (!entry) return
    setBusy(true)
    try {
      await voidSpend(projectId, entry.id, reason)
      toast(`${inr(entry.amount)} on ${entry.source} voided`)
      setReason('')
      setProblem(null)
      onDone()
      onClose()
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      closeOnBackdrop={false}
      open={entry !== null}
      onClose={onClose}
      title="Void this spend entry"
      subtitle={
        entry
          ? `${inr(entry.amount)} on ${entry.source}, ${fmtDay(entry.date)}. It stays in the log, marked voided, and is left out of every total.`
          : undefined
      }
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={reason.trim().length < 3 || busy}
            onClick={() => void run()}
          >
            Void entry
          </Button>
        </>
      }
    >
      <FormField label="Reason" required>
        <Input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Typed the wrong amount"
        />
      </FormField>
      {problem && (
        <p role="alert" className="mt-2 text-body text-danger">
          {problem}
        </p>
      )}
    </Modal>
  )
}
