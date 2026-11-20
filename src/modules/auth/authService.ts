import type { SessionUser } from '@shared/auth/session'

/**
 * PROTOTYPE ONLY. Credentials are checked in the browser against one demo account.
 * When the backend has auth, replace the body of `authenticate` with an API call; the sign-in page
 * and session store do not change. Never ship real passwords in client code.
 */
export const DEMO_CREDENTIALS = { email: 'praveena@example.com', password: 'Password123!' } as const

const DEMO_USER: SessionUser = {
  id: 'u1',
  name: 'Praveena K',
  email: DEMO_CREDENTIALS.email,
  roleLabel: 'Administrator',
  projects: 'All projects',
}

/** Simulated network time so the loading state is visible. */
const LATENCY_MS = 400

export class AuthError extends Error {}

export async function authenticate(email: string, password: string): Promise<SessionUser> {
  await new Promise((resolve) => setTimeout(resolve, LATENCY_MS))
  const ok =
    email.trim().toLowerCase() === DEMO_CREDENTIALS.email && password === DEMO_CREDENTIALS.password
  // One message for both cases so the form never reveals which emails exist.
  if (!ok) throw new AuthError('Incorrect email or password.')
  return DEMO_USER
}
