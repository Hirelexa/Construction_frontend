import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, beforeEach, vi } from 'vitest'
import { cleanup, configure } from '@testing-library/react'
import { preloadAllPages } from '../app/pages'
import { forgetProjectsRequest } from '../shared/api/projects'
import { clearAsyncCache } from '../shared/api/useAsync'
import { endSession, startSession } from '../shared/auth/session'
import { setProjects } from '../shared/project/project'

// The coverage run and a busy machine are slower than the default one second to find something on
// screen; a page that really never shows it still fails, only after four seconds.
configure({ asyncUtilTimeout: 4000 })

// The app fetches each page's code when it is first opened; tests have it all up front, so a page
// renders at once instead of showing the loading fallback first.
beforeAll(preloadAllPages)

// Every test starts signed in as the demo admin; auth tests call endSession() themselves.
// The project list comes from the server in the app; tests start with three projects.
beforeEach(() =>
  setProjects([
    { id: 'p1', name: 'Cedar', subtitle: '3 towers · 240 flats' },
    { id: 'p2', name: 'Maple', subtitle: '2 towers · 120 flats' },
    { id: 'p3', name: 'Birch', subtitle: '1 tower · 60 flats' },
  ]),
)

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
  // Every test answers requests with its own mocks: nothing loaded in one may reach the next.
  clearAsyncCache()
  forgetProjectsRequest()
})
