import { useEffect, useState } from 'react'

/** The current time in milliseconds, refreshed every `everyMs`, so expiry is judged without impure calls in render. */
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(t)
  }, [everyMs])
  return now
}
