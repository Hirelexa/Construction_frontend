import QRCode from 'qrcode'
import type { BadgeTone } from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import { gatePassUrl, type GatePass, type GatePassStatus } from './clearanceApi'

export const PASS_TONE: Record<GatePassStatus, BadgeTone> = {
  active: 'success',
  suspended: 'warning',
  expired: 'neutral',
  revoked: 'danger',
}

export const qrOptions = (width: number) => ({
  width,
  margin: 2,
  color: { dark: '#111827', light: '#FFFFFF' },
})

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** Open a print-ready page with the pass, sized for an ID card holder. */
export async function printGatePass(pass: GatePass): Promise<void> {
  const qr = await QRCode.toDataURL(gatePassUrl(pass.qr_token), qrOptions(600))
  const win = window.open('', '_blank', 'width=480,height=640')
  if (!win) return
  const line = (text: string | null | undefined) =>
    text ? `<div class="line">${escapeHtml(text)}</div>` : ''
  win.document.write(`<!doctype html><html><head><meta charset="utf-8">
<title>${escapeHtml(pass.pass_number)}</title>
<style>
  body{font-family:system-ui,sans-serif;margin:24px;color:#111827}
  .card{border:2px solid #111827;border-radius:12px;padding:16px;width:300px;text-align:center}
  .no{font-size:20px;font-weight:700;letter-spacing:1px}
  .name{font-size:18px;font-weight:600;margin-top:8px}
  .line{font-size:13px;color:#374151;margin-top:2px}
  img{width:220px;height:220px;margin:8px auto;display:block}
  .valid{margin-top:8px;font-size:13px;font-weight:600}
</style></head><body><div class="card">
  <div class="no">GATE PASS · ${escapeHtml(pass.pass_number)}</div>
  <img src="${qr}" alt="QR">
  <div class="name">${escapeHtml(pass.worker_name)}</div>
  ${line(pass.worker_code)}
  ${line([pass.trade_name, pass.contractor_name].filter(Boolean).join(' · '))}
  ${line([pass.project_name, pass.work_site_name].filter(Boolean).join(' · '))}
  <div class="valid">Valid ${escapeHtml(fmtDayYear(pass.valid_from))} – ${escapeHtml(fmtDayYear(pass.valid_to))}</div>
</div><script>window.onload=()=>window.print()</script></body></html>`)
  win.document.close()
}
