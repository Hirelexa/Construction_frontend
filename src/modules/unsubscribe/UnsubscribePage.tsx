import { useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { MailX } from 'lucide-react'
import { ApiError, errorMessage } from '@shared/api/client'
import { checkUnsubscribe, confirmUnsubscribe, type Unsubscribe } from '@shared/api/outreach'
import { useAsync } from '@shared/api/useAsync'
import { Button, Card } from '@shared/components'

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10 font-sans">
      <Card padded={false} className="w-full max-w-[440px] p-7 sm:p-8">
        <MailX size={28} aria-hidden="true" className="text-foreground-muted" />
        <h1 className="mt-4 text-title text-foreground-ink">{title}</h1>
        {children}
      </Card>
    </div>
  )
}

/**
 * The link at the bottom of a campaign email. Public: no sign-in. It shows whose emails stop (the
 * project's name, nothing about the person) and records the opt-out when confirmed.
 */
export default function UnsubscribePage() {
  const { token = '' } = useParams()
  const loaded = useAsync(`unsubscribe:${token}`, () => checkUnsubscribe(token))
  const [done, setDone] = useState<Unsubscribe | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const state = done ?? loaded.data

  const confirm = async () => {
    setBusy(true)
    setError('')
    try {
      setDone(await confirmUnsubscribe(token))
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  if (loaded.error && !state) {
    const invalid =
      loaded.error instanceof ApiError &&
      (loaded.error.status === 404 || loaded.error.status === 422)
    return (
      <Frame title={invalid ? 'This link does not work' : 'Something went wrong'}>
        <p className="mt-2 text-body text-foreground-muted">
          {invalid
            ? 'It may have been copied only in part. Open it again from the email.'
            : errorMessage(loaded.error)}
        </p>
      </Frame>
    )
  }
  if (!state) {
    return (
      <Frame title="Unsubscribe">
        <p role="status" className="mt-2 text-body text-foreground-muted">
          Loading…
        </p>
      </Frame>
    )
  }
  if (state.unsubscribed) {
    return (
      <Frame title="You are unsubscribed">
        <p role="status" className="mt-2 text-body text-foreground-muted">
          You will not get more emails about {state.projectName}. You can close this page.
        </p>
      </Frame>
    )
  }
  return (
    <Frame title={`Stop emails about ${state.projectName}?`}>
      <p className="mt-2 text-body text-foreground-muted">
        You will no longer get emails about {state.projectName} from its sales team.
      </p>
      {error && (
        <p role="alert" className="mt-4 text-body text-danger">
          {error}
        </p>
      )}
      <Button
        variant="primary"
        size="xl"
        className="mt-6 w-full"
        disabled={busy}
        onClick={() => void confirm()}
      >
        {busy ? 'Saving…' : 'Unsubscribe'}
      </Button>
    </Frame>
  )
}
