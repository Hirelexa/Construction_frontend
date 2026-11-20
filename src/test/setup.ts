import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach } from 'vitest'
import { cleanup } from '@testing-library/react'
import { forgetSignedInBefore } from '../shared/auth/returning'
import { endSession, startSession } from '../shared/auth/session'

// Every test starts signed in as the demo admin; auth tests call endSession() themselves.
beforeEach(() =>
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      projects: 'All projects',
    },
    false,
  ),
)

afterEach(() => {
  cleanup()
  endSession()
  forgetSignedInBefore()
})
