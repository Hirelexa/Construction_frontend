/** A CSV cell: quoted, with quotes doubled. */
const cell = (text: string): string => `"${text.replaceAll('"', '""')}"`

/** Downloads rows as a CSV file, the way every register's "Export CSV" does. */
export function downloadCsv(
  name: string,
  head: readonly string[],
  rows: readonly (readonly string[])[],
): void {
  const content = [head, ...rows].map((row) => row.map(cell).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
