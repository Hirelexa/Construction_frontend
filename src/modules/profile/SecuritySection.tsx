import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { AlertCircle } from 'lucide-react'
import { Badge, Button, Card, Pagination, SectionHeading, useToast } from '@shared/components'
import { fmtDayTime } from '@shared/utils/format'
import { toLocalMinute } from '../admin/api'
import PasswordInput from '../auth/PasswordInput'
import {
  changePassword,
  loadSessions,
  passwordChangeError,
  revokeSession,
  type DeviceSession,
} from './security'

/** Change your password and see (and end) the places you are signed in. */
export default function SecuritySection() {
  return (
    <>
      <ChangePasswordCard />
      <SessionsCard />
    </>
  )
}

export function ChangePasswordCard() {
  const toast = useToast()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!current || !next) return setError('Enter your current and your new password.')
    if (next !== confirm) return setError('The new passwords do not match.')
    setError(null)
    setBusy(true)
    try {
      await changePassword(current, next)
      setCurrent('')
      setNext('')
      setConfirm('')
      toast('Password changed. Your other devices were signed out.')
    } catch (err) {
      setError(passwordChangeError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <SectionHeading className="mt-0">Change password</SectionHeading>
      <form onSubmit={onSubmit} noValidate className="mt-3 flex max-w-[360px] flex-col gap-3">
        <PasswordInput
          label="Current password"
          autoComplete="current-password"
          value={current}
          onChange={setCurrent}
        />
        <PasswordInput
          label="New password"
          value={next}
          onChange={setNext}
          hint="At least 12 characters. A few random words work well."
        />
        <PasswordInput label="Confirm new password" value={confirm} onChange={setConfirm} />
        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-control bg-danger-soft px-3 py-[9px] text-body text-danger"
          >
            <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
            {error}
          </div>
        )}
        <div>
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? 'Changing…' : 'Change password'}
          </Button>
        </div>
      </form>
    </Card>
  )
}

export function SessionsCard() {
  const toast = useToast()
  const [sessions, setSessions] = useState<DeviceSession[] | null>(null)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(5)
  const [failed, setFailed] = useState(false)

  const load = useCallback(() => {
    const offset = (page - 1) * rowsPerPage
    loadSessions({ limit: rowsPerPage, offset }).then(
      (res) => {
        if (page > 1 && res.items.length === 0 && res.total > 0) {
          setPage((p) => p - 1)
          return
        }
        setSessions(res.items)
        setTotal(res.total)
        setFailed(false)
      },
      () => setFailed(true),
    )
  }, [page, rowsPerPage])
  useEffect(load, [load])

  async function end(session: DeviceSession) {
    try {
      await revokeSession(session.id)
      toast('Signed out of that device')
    } catch {
      toast('Could not sign out of that device. Try again.')
    }
    load()
  }

  return (
    <Card>
      <SectionHeading className="mt-0">Where you are signed in</SectionHeading>
      {failed && (
        <p role="alert" className="mt-3 text-body text-danger">
          Could not load your sessions. Try again.
        </p>
      )}
      <ul className="mt-3 flex flex-col divide-y divide-line">
        {sessions?.map((s) => (
          <li key={s.id} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-body">
                {s.device}
                {s.current && <Badge tone="success">This device</Badge>}
              </div>
              <div className="text-caption text-foreground-muted">
                {s.ip ? `${s.ip} · ` : ''}Last active {fmtDayTime(toLocalMinute(s.lastUsedAt))}
              </div>
            </div>
            {!s.current && <Button onClick={() => end(s)}>Sign out</Button>}
          </li>
        ))}
      </ul>
      {total > 0 && (
        <div className="mt-3 border-t border-line pt-3">
          <Pagination
            page={page}
            rows={rowsPerPage}
            total={total}
            onPage={setPage}
            onRows={(nextRows) => {
              setRowsPerPage(nextRows)
              setPage(1)
            }}
            rowOptions={[5, 10, 20]}
          />
        </div>
      )}
    </Card>
  )
}
