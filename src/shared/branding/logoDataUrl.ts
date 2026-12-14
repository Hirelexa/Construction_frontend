export type EmbeddedLogo = {
  dataUrl: string
  width: number
  height: number
}

/**
 * Convert a blob/object/asset image URL to a base64 data URL with explicit proportional
 * dimensions (max height 42px) so Microsoft Word and HTML emails never blow it up full-page.
 */
export async function imageUrlToEmbeddedLogo(
  src: string,
  maxHeight = 42,
): Promise<EmbeddedLogo | null> {
  try {
    const res = await fetch(src)
    if (!res.ok) return null
    const blob = await res.blob()
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null)
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(blob)
    })
    if (!dataUrl) return null
    const size = await new Promise<{ width: number; height: number }>((resolve) => {
      const img = new Image()
      img.onload = () => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          const h = Math.min(maxHeight, img.naturalHeight)
          const w = Math.max(1, Math.round((h * img.naturalWidth) / img.naturalHeight))
          resolve({ width: w, height: h })
        } else {
          resolve({ width: maxHeight, height: maxHeight })
        }
      }
      img.onerror = () => resolve({ width: maxHeight, height: maxHeight })
      img.src = dataUrl
    })
    return { dataUrl, ...size }
  } catch {
    return null
  }
}
