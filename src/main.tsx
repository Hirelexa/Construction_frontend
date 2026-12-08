import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './app/App'
import AppProviders from './app/AppProviders'
import { preloadPageFor } from './app/pages'
import { restoreSession } from './shared/auth/session'
import { applyStoredPalette } from './shared/theme/palette'

// Put the saved colour theme on the page before the first paint (Terracotta until one is chosen).
applyStoredPalette()

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('Root element #root was not found.')
}

// Pick a signed-in session up again from the refresh cookie. Until this settles, the app waits
// (showing nothing) instead of bouncing a returning user to the sign-in page.
void restoreSession()
// Fetch the code of the page being opened at the same time, so it is ready when the check is done.
preloadPageFor(window.location.pathname)

createRoot(rootElement).render(
  <StrictMode>
    <AppProviders>
      <App />
    </AppProviders>
  </StrictMode>,
)
