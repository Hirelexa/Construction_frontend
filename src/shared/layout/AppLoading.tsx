import BrandMark from './BrandMark'

/** Shown for the moment it takes to find out whether a refresh cookie is still good. */
export default function AppLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas font-sans"
    >
      <BrandMark size="lg" />
      <span
        aria-hidden="true"
        className="h-[22px] w-[22px] rounded-full border-2 border-line border-t-brand motion-safe:animate-spin"
      />
      <span className="sr-only">Loading…</span>
    </div>
  )
}
