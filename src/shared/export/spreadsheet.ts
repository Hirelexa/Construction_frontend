import { readSheet } from 'read-excel-file/browser'
import writeXlsxFile from 'write-excel-file/browser'

function save(blob: Blob, name: string) {
  if (typeof URL.createObjectURL !== 'function') return
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

/**
 * A cell that starts with = + - @ is run as a formula when the file is opened in Excel, so it gets
 * a leading quote. Plain numbers, such as a negative amount, are left alone.
 */
const FORMULA_START = /^[=+\-@\t\r]/
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/
export const safeCell = (value: string): string =>
  FORMULA_START.test(value) && !PLAIN_NUMBER.test(value) ? `'${value}` : value

export function downloadCsv(name: string, header: string[], lines: string[][]): void {
  const esc = (s: string) => `"${safeCell(s).replace(/"/g, '""')}"`
  // The byte order mark makes Excel read accented and rupee characters correctly.
  const csv = '\uFEFF' + [header, ...lines].map((l) => l.map(esc).join(',')).join('\r\n')
  save(new Blob([csv], { type: 'text/csv;charset=utf-8' }), name)
}

export async function downloadXlsx(
  name: string,
  header: string[],
  lines: string[][],
): Promise<void> {
  const data = [header, ...lines].map((row, i) =>
    row.map((value) => ({ value, ...(i === 0 ? { fontWeight: 'bold' as const } : {}) })),
  )
  await writeXlsxFile(data).toFile(name)
}

/** Parse an uploaded CSV or XLSX file into rows of strings (first row = header). */
export async function readRows(file: File): Promise<string[][]> {
  if (file.name.toLowerCase().endsWith('.xlsx')) {
    const rows = await readSheet(file)
    return rows.map((r) => r.map((c) => (c === null || c === undefined ? '' : String(c))))
  }
  return (await file.text())
    .trim()
    .split(/\r?\n/)
    .map((l) => l.split(',').map((s) => s.trim()))
}
