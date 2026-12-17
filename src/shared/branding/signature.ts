/** The authorised signatory's signature, as the server sends it (`null` when there is none). */
export type Signature = {
  data_url: string
  width: number
  height: number
  name: string
  title: string | null
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** The room to sign by hand. The same text as `SIGNATURE_GAP` in the backend's finance/demand.py. */
export const SIGNATURE_GAP =
  '<!--SIGNATURE--><div style="line-height:34px;">&nbsp;</div><!--/SIGNATURE-->'

const MAX_WIDTH = 200
const MAX_HEIGHT = 64

/** The document with the signature in the gap, or as it was when there is none to add. */
export function withSignature(html: string, signature: Signature | null): string {
  if (!signature) return html
  // Word needs the size in numbers, or it shows the picture at its full size.
  const scale = Math.min(1, MAX_WIDTH / signature.width, MAX_HEIGHT / signature.height)
  const width = Math.max(1, Math.round(signature.width * scale))
  const height = Math.max(1, Math.round(signature.height * scale))
  const name = escapeHtml(signature.name)
  const block =
    `<div style="margin-top:10px;"><img src="${escapeHtml(signature.data_url)}" width="${width}" height="${height}" alt="Signature of ${name}" style="width:${width}px;height:${height}px;display:block;" /></div>` +
    `<div style="font-size:13px;">${name}${signature.title ? `, ${escapeHtml(signature.title)}` : ''}</div>`
  return html.replace(SIGNATURE_GAP, () => block)
}
