import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '@shared/api/client'
import { Badge, Button } from '@shared/components'
import { fmtDateTime } from '../format'
import { getAiCallApi, listAiCallsApi, type AiCall, type AiCallDetail } from '../leadsApi'

const isActive = (call: AiCall) =>
  call.status === 'queued' || call.status === 'ringing' || call.status === 'unknown'

const statusLabel = (call: AiCall) =>
  call.status === 'unknown' ? 'Awaiting provider confirmation' : call.status

export default function AiCallHistory({
  projectId,
  leadId,
  refreshKey,
}: {
  projectId: string
  leadId: string
  refreshKey: number
}) {
  const [calls, setCalls] = useState<AiCall[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [details, setDetails] = useState<Record<string, AiCallDetail>>({})
  const [detailLoading, setDetailLoading] = useState<string | null>(null)
  const [detailError, setDetailError] = useState<string | null>(null)
  const hasActiveCall = useRef(false)

  const refresh = useCallback(
    async (background = false) => {
      if (!background) setLoading(true)
      try {
        const fresh = await listAiCallsApi(projectId, leadId)
        hasActiveCall.current = fresh.some(isActive)
        setCalls(fresh)
        setError(null)
      } catch (reason) {
        setError(
          reason instanceof ApiError ? reason.message : 'AI call history could not be loaded.',
        )
      } finally {
        if (!background) setLoading(false)
      }
    },
    [leadId, projectId],
  )

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void refresh(true), 0)
    const timer = window.setInterval(() => {
      if (hasActiveCall.current) void refresh(true)
    }, 15_000)
    return () => {
      window.clearTimeout(initialLoad)
      window.clearInterval(timer)
    }
  }, [refresh, refreshKey])

  const toggleTranscript = async (callId: string) => {
    if (expandedId === callId) {
      setExpandedId(null)
      return
    }
    setExpandedId(callId)
    setDetailError(null)
    if (details[callId]) return
    setDetailLoading(callId)
    try {
      const detail = await getAiCallApi(projectId, leadId, callId)
      setDetails((existing) => ({ ...existing, [callId]: detail }))
    } catch (reason) {
      setDetailError(
        reason instanceof ApiError ? reason.message : 'The AI call details could not be loaded.',
      )
    } finally {
      setDetailLoading(null)
    }
  }

  return (
    <section className="rounded-card border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-heading text-foreground-ink">AI call history</h2>
        <Button onClick={() => void refresh()} disabled={loading}>
          Refresh
        </Button>
      </div>
      {loading && <p className="mt-3 text-caption text-foreground-muted">Loading AI calls...</p>}
      {error && (
        <p role="alert" className="mt-3 text-caption text-danger">
          {error}
        </p>
      )}
      {!loading && !error && calls.length === 0 && (
        <p className="mt-3 text-caption text-foreground-muted">No AI calls yet.</p>
      )}
      <ul className="mt-3 flex flex-col gap-3">
        {calls.map((call) => (
          <li key={call.id} className="rounded-control border border-line p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge>{statusLabel(call)}</Badge>
                <span className="text-caption text-foreground-muted">
                  {fmtDateTime(call.created_at)}
                </span>
              </div>
              <span className="text-caption text-foreground-muted">
                {call.duration_seconds === null ? '' : `${call.duration_seconds}s`}
              </span>
            </div>
            {call.summary && <p className="mt-2 text-body">{call.summary}</p>}
            {call.disposition && (
              <p className="mt-1 text-caption text-foreground-muted">
                Lead disposition: {call.disposition.replaceAll('_', ' ')}
              </p>
            )}
            {call.callback_at && (
              <p className="mt-1 text-caption text-foreground-muted">
                Callback requested: {fmtDateTime(call.callback_at)}
              </p>
            )}
            {call.site_visit_at && (
              <p className="mt-1 text-caption text-foreground-muted">
                Site visit time requested: {fmtDateTime(call.site_visit_at)}
              </p>
            )}
            {call.status === 'completed' && (
              <Button className="mt-2" onClick={() => void toggleTranscript(call.id)}>
                {expandedId === call.id ? 'Hide transcript' : 'View transcript'}
              </Button>
            )}
            {expandedId === call.id && (
              <div className="mt-3 border-t border-line pt-3">
                {detailLoading === call.id && (
                  <p className="text-caption text-foreground-muted">Loading transcript...</p>
                )}
                {detailError && (
                  <p role="alert" className="text-caption text-danger">
                    {detailError}
                  </p>
                )}
                {details[call.id]?.transcript ? (
                  <pre className="max-h-80 overflow-auto whitespace-pre-wrap text-caption text-foreground-ink">
                    {details[call.id].transcript}
                  </pre>
                ) : (
                  details[call.id] && (
                    <p className="text-caption text-foreground-muted">
                      No transcript was provided for this call.
                    </p>
                  )
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
