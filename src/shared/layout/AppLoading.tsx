/**
 * Shown for the moment it takes to find out whether a refresh cookie is still good, and while a
 * page's code arrives. Deliberately blank: a logo and spinner flashing before every page made
 * refreshes feel slower. Screen readers still hear that the page is loading.
 */
export default function AppLoading() {
  return (
    <div role="status" aria-live="polite" className="min-h-screen bg-canvas">
      <span className="sr-only">Loading…</span>
    </div>
  )
}
