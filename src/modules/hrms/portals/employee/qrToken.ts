/** Extract the raw `qr_token` whether the QR code holds a `/hrms/scan/<token>` URL or a plain token. */
export function extractQrToken(raw: string): string {
  const trimmed = raw.trim()
  const match = /\/hrms\/scan\/([^/?#]+)/i.exec(trimmed)
  if (match?.[1]) {
    try {
      return decodeURIComponent(match[1])
    } catch {
      return match[1]
    }
  }
  return trimmed
}
