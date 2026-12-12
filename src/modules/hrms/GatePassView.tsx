import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Button, Card, PageHeader, Text } from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import { localDate } from './portals/site/today'
import { gatePassUrl, scanGatePass, warningLabel, type GatePass } from './clearanceApi'
import { PASS_TONE, qrOptions } from './gatePassPrint'

export function GatePassQr({ token, size = 160 }: { token: string; size?: number }) {
  const [src, setSrc] = useState<string>()
  useEffect(() => {
    let live = true
    void QRCode.toDataURL(gatePassUrl(token), qrOptions(size * 2)).then(
      (url) => live && setSrc(url),
    )
    return () => {
      live = false
    }
  }, [token, size])
  return src ? (
    <img
      src={src}
      alt="Gate pass QR code"
      width={size}
      height={size}
      className="rounded-control border border-line bg-white"
    />
  ) : (
    <div style={{ width: size, height: size }} className="rounded-control bg-neutral-soft" />
  )
}

/** The pass as the worker carries it: who they are, where and until when, and the QR to scan. */
export function GatePassCard({ pass }: { pass: GatePass }) {
  return (
    <div className="flex flex-wrap items-start gap-4">
      <GatePassQr token={pass.qr_token} />
      <div className="flex min-w-[200px] flex-1 flex-col gap-1">
        <div className="flex items-center gap-2">
          <Text as="h3" variant="subheading">
            {pass.pass_number}
          </Text>
          <Badge tone={PASS_TONE[pass.status]}>{pass.status}</Badge>
        </div>
        <div className="font-medium">
          {pass.worker_name} · {pass.worker_code}
        </div>
        <Text variant="caption" tone="muted">
          {[pass.trade_name, pass.contractor_name].filter(Boolean).join(' · ')}
        </Text>
        <Text variant="caption" tone="muted">
          {pass.project_name}
          {pass.work_site_name ? ` · ${pass.work_site_name}` : ''}
        </Text>
        <Text variant="caption">
          Valid {fmtDayYear(pass.valid_from)} to {fmtDayYear(pass.valid_to)}
        </Text>
        {pass.warnings.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {pass.warnings.map((w) => (
              <Badge key={w} tone="warning">
                {warningLabel(w)}
              </Badge>
            ))}
          </div>
        )}
        {pass.revoke_reason && (
          <Text variant="caption" tone="danger">
            Revoked: {pass.revoke_reason}
          </Text>
        )}
      </div>
    </div>
  )
}

function EntryVerdict({ pass }: { pass: GatePass }) {
  const notYet = pass.status === 'active' && pass.valid_from > localDate()
  const allowed = pass.status === 'active' && !notYet
  const message = allowed
    ? 'Valid pass: allow entry'
    : notYet
      ? `Not valid until ${fmtDayYear(pass.valid_from)}`
      : `Do not allow entry: pass ${pass.status}`
  return (
    <div
      className={`mb-3 rounded-control px-3 py-2 text-body font-semibold ${
        allowed ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'
      }`}
    >
      {message}
    </div>
  )
}

/**
 * Back to where the person came from. A scanned QR code or "Open gate check" opens this page in a
 * fresh tab with nothing to go back to, so there it goes to the person's HRMS home instead.
 */
function BackButton() {
  const navigate = useNavigate()
  // React Router numbers the entries it adds to this tab's history; 0 is the first.
  const canGoBack = ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0
  return canGoBack ? (
    <Button onClick={() => navigate(-1)}>Back</Button>
  ) : (
    <Button onClick={() => navigate('/hrms')}>Go to HRMS</Button>
  )
}

/** What opens when a gate pass QR code is scanned: is this person allowed in today? */
export function GatePassCheckPage() {
  const { token = '' } = useParams()
  const pass = useAsync(`hrms:gate-pass:${token}`, () => scanGatePass(token))
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <PageHeader eyebrow="Site gate" title="Gate pass check" />
      {pass.error !== undefined ? (
        <Card role="alert" className="border-danger/40 bg-danger-soft/40">
          <Text variant="body" tone="danger">
            {errorMessage(pass.error)}
          </Text>
        </Card>
      ) : !pass.data ? (
        <Text tone="muted">Checking the pass…</Text>
      ) : (
        <Card>
          <EntryVerdict pass={pass.data} />
          <GatePassCard pass={pass.data} />
        </Card>
      )}
      <BackButton />
    </div>
  )
}
