/** Where a file's leads go when the file does not say their channel. It is not a channel itself. */
export const IMPORT_SOURCE = 'Bulk Data Upload'

export const isImportSource = (source: string): boolean =>
  source.trim().toLowerCase() === IMPORT_SOURCE.toLowerCase()
