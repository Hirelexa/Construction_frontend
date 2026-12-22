import { ApiError } from '@shared/api/client'

/** The server refuses to read an upload until its virus scan finishes (409). */
export const isScanPending = (e: unknown): boolean =>
  e instanceof ApiError && e.status === 409 && /scan/i.test(e.message)

/**
 * Runs `attempt`, and while the server says the file is still being scanned, tries again every few
 * seconds (up to `tries` times). `onWait` is told about each wait so the screen can say so.
 */
export async function untilScanned<T>(
  attempt: () => Promise<T>,
  onWait: (n: number) => void,
  { tries = 20, delayMs = 3000 }: { tries?: number; delayMs?: number } = {},
): Promise<T> {
  for (let n = 1; ; n += 1) {
    try {
      return await attempt()
    } catch (e) {
      if (!isScanPending(e) || n >= tries) throw e
      onWait(n)
      await new Promise((r) => setTimeout(r, delayMs))
    }
  }
}
