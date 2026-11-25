import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './app/App'
import AppProviders from './app/AppProviders'
import { restoreSession } from './shared/auth/session'
import { applyStoredPalette } from './shared/theme/palette'

// Put the saved colour theme on the page before the first paint (Terracotta until one is chosen).
applyStoredPalette()

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('Root element #root was not found.')
}

// Pick a signed-in session up again from the refresh cookie. Until this settles, the app shows a
// loading screen instead of bouncing a returning user to the sign-in page.
void restoreSession()

createRoot(rootElement).render(
  <StrictMode>
    <AppProviders>
      <App />
    </AppProviders>
  </StrictMode>,
)
