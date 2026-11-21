/** Trigger a browser download for a file the app already holds (built here or fetched). */
export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

/** Trigger a browser download for in-memory text. */
export function downloadText(filename: string, content: string, type = 'text/plain'): void {
  downloadBlob(filename, new Blob([content], { type }))
}

const cell = (v: unknown): string => {
  const s = v === undefined || v === null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function downloadCsv(
  filename: string,
  header: readonly string[],
  rows: readonly (readonly unknown[])[],
): void {
  const body = [header, ...rows].map((r) => r.map(cell).join(',')).join('\n')
  downloadText(filename, body, 'text/csv')
}
