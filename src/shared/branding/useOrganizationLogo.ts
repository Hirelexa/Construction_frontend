import { useEffect, useState } from 'react'
import { authedFetch } from '../auth/authedFetch'
import { getSessionUser, subscribeSession, useSession } from '../auth/session'

/**
 * The organization's logo as an object URL. `GET /organization/logo` needs the Authorization header,
 * so an `<img src>` cannot load it directly: it is fetched as a blob once per logo version, and every
 * component that shows the logo shares that one request and one URL.
 */
type Entry = {
  version: number
  /** `undefined` while loading, `null` when the logo could not be loaded. */
  url: string | null | undefined
  promise: Promise<string | null>
}

let entry: Entry | null = null

function dropLogo(): void {
  if (entry?.url) URL.revokeObjectURL(entry.url)
  entry = null
}

function loadLogo(version: number): Promise<string | null> {
  if (entry?.version === version) return entry.promise
  dropLogo() // a new version: the old image is no longer shown, so its URL can go
  const next: Entry = { version, url: undefined, promise: Promise.resolve(null) }
  next.promise = authedFetch<Blob>(`/organization/logo?v=${version}`, { responseAs: 'blob' })
    .then((blob) => URL.createObjectURL(blob))
    .catch(() => null) // 404, network or anything else: the UI falls back to the product mark
    .then((url) => {
      if (entry === next) {
        next.url = url
        return url
      }
      if (url) URL.revokeObjectURL(url) // the version changed or the person signed out meanwhile
      return null
    })
  entry = next
  return next.promise
}

// Forget the image when the person signs out or the organization no longer has the version we hold.
subscribeSession(() => {
  if (entry && getSessionUser()?.logoVersion !== entry.version) dropLogo()
})

/**
 * `url` is the logo to show, or `null` when there is none (no logo, still loading or failed to load).
 * `loading` is true while a logo is known to exist but its image has not arrived yet, so the header
 * can keep its space reserved. Never throws.
 */
export function useOrganizationLogo(): { url: string | null; loading: boolean } {
  const version = useSession()?.logoVersion ?? null
  const [, rerender] = useState(0)
  useEffect(() => {
    if (version === null) return
    let live = true
    void loadLogo(version).then(() => live && rerender((n) => n + 1))
    return () => {
      live = false
    }
  }, [version])

  if (version === null) return { url: null, loading: false }
  const known = entry?.version === version ? entry.url : undefined
  return { url: known ?? null, loading: known === undefined }
}
