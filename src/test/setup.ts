import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'
import { endSession, startSession } from '../shared/auth/session'

// Every test starts signed in as the demo admin; auth tests call endSession() themselves.
beforeEach(() =>
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions: ['dashboard:view'],
    },
    'test-access-token',
    900,
  ),
)

afterEach(() => {
  cleanup()
  endSession()
  vi.unstubAllGlobals()
})
