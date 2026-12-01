import { useEffect, useMemo } from 'react'

const isImage = (type: string): boolean => type.startsWith('image/')

/** Whether the browser can show this kind of file here (images and PDFs). */
export const canPreview = (type: string): boolean => isImage(type) || type === 'application/pdf'

/**
 * An address for a file the page holds (chosen in a form, or fetched from the server). It is freed
 * when the file changes or the component goes away, so a long session does not pile them up.
 */
export function useObjectUrl(file: Blob | null | undefined): string | null {
  const url = useMemo(
    () => (file && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null),
    [file],
  )
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )
  return url
}
