import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { startSession, signOutEverywhere } from '../auth/session'
import { mockApi } from '../../test/mockApi'
import { DEFAULT_PALETTE, PALETTES, setPalette } from './palette'
import ThemePicker from './ThemePicker'

const KEY = 'ui:palette:v3'
const root = document.documentElement

beforeEach(() => {
  window.localStorage.clear()
  setPalette(DEFAULT_PALETTE)
  window.localStorage.clear()
})

function signIn(permissions: string[]) {
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions,
    },
    'test-access-token',
    900,
  )
}

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

describe('the colour theme', () => {
  it('starts on BuildAxis, which is the default', async () => {
    vi.resetModules()
    const fresh = await import('./palette')
    fresh.applyStoredPalette()
    expect(fresh.DEFAULT_PALETTE).toBe('buildaxis')
    expect(root.dataset.palette).toBe('buildaxis')
    expect(root.dataset.tone).toBe('light')
  })

  it('puts the saved theme on the page when the app starts', async () => {
    window.localStorage.setItem(KEY, 'buildaxis-dark')
    vi.resetModules()
    const fresh = await import('./palette')
    fresh.applyStoredPalette()
    expect(root.dataset.palette).toBe('buildaxis-dark')
    expect(root.dataset.tone).toBe('dark')
  })

  it('resets legacy custom palettes like terracotta back to BuildAxis default', async () => {
    window.localStorage.setItem(KEY, 'terracotta')
    vi.resetModules()
    const fresh = await import('./palette')
    fresh.applyStoredPalette()
    expect(root.dataset.palette).toBe('buildaxis')
    expect(root.dataset.tone).toBe('light')
    expect(window.localStorage.getItem(KEY)).toBeNull()
  })

  it('clears localStorage and resets theme to BuildAxis on logout', async () => {
    mockApi({ '/auth/logout': { status: 204 } })
    window.localStorage.setItem('sidebar.collapsed', '1')
    setPalette('buildaxis-dark')
    expect(root.dataset.palette).toBe('buildaxis-dark')

    await signOutEverywhere()
    expect(window.localStorage.length).toBe(0)
    expect(root.dataset.palette).toBe('buildaxis')
    expect(root.dataset.tone).toBe('light')
  })

  it('ignores a saved theme that no longer exists', async () => {
    window.localStorage.setItem(KEY, 'gone-theme')
    vi.resetModules()
    const fresh = await import('./palette')
    fresh.applyStoredPalette()
    expect(root.dataset.palette).toBe('buildaxis')
  })

  it('applies a chosen theme at once and remembers it on this device', () => {
    setPalette('charcoal-emerald')
    expect(root.dataset.palette).toBe('charcoal-emerald')
    expect(root.dataset.tone).toBe('light')
    expect(root.dataset.seeded).toBeDefined() // seeded themes derive the rest of their colours
    expect(window.localStorage.getItem(KEY)).toBe('charcoal-emerald')
    setPalette('buildaxis')
    expect(root.dataset.seeded).toBeUndefined()
  })
})

describe('Appearance removal', () => {
  it('removes Appearance from the Admin navigation and hides it on Profile', async () => {
    signIn(['roles:manage'])
    mockApi({ '/auth/sessions': { body: [] }, '/admin/roles': { body: [] } })
    renderAt('/admin')
    expect(await screen.findByRole('navigation', { name: 'Admin sections' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Appearance/ })).toBeNull()

    renderAt('/profile')
    expect(await screen.findByText('Where you are signed in')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Appearance' })).toBeNull()
  })

  it('keeps ThemePicker working cleanly in isolation', () => {
    render(<ThemePicker />)
    const group = screen.getByRole('radiogroup', { name: 'Colour theme' })
    expect(within(group).getAllByRole('radio')).toHaveLength(PALETTES.length)
    expect(within(group).getByRole('radio', { name: /^BuildAxis(?! Dark)/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    fireEvent.click(within(group).getByRole('radio', { name: /Bone & Ink/ }))
    expect(root.dataset.palette).toBe('bone-ink')
    expect(window.localStorage.getItem(KEY)).toBe('bone-ink')
  })
})
