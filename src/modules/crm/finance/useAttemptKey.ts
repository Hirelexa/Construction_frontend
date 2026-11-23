import { useRef } from 'react'
import { newKey } from './api'

/**
 * The Idempotency-Key for a save. Sending the same body again (a retry after a dropped connection,
 * a double click) reuses the key, so the server records it once; a changed body gets a new key.
 */
export function useAttemptKey(): (body: unknown) => string {
  const last = useRef<{ body: string; key: string } | null>(null)
  return (body) => {
    const text = JSON.stringify(body)
    if (last.current?.body !== text) last.current = { body: text, key: newKey() }
    return last.current.key
  }
}
