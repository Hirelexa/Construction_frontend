import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { startSession } from '../auth/session'
import { mockApi } from '../../test/mockApi'
import { DEFAULT_PALETTE, PALETTES, setPalette } from './palette'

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
    window.localStorage.setItem(KEY, 'slate-copper')
    vi.resetModules()
    const fresh = await import('./palette')
    fresh.applyStoredPalette()
    expect(root.dataset.palette).toBe('slate-copper')
    expect(root.dataset.tone).toBe('dark')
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

describe('Settings > Appearance', () => {
  it('is in the Settings menu and lists every theme, with the default marked', async () => {
    signIn(['roles:manage'])
    mockApi({})
    renderAt('/admin/appearance')
    expect(await screen.findByRole('heading', { level: 1, name: 'Appearance' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Appearance/ })).toBeInTheDocument()
    const group = screen.getByRole('radiogroup', { name: 'Colour theme' })
    expect(within(group).getAllByRole('radio')).toHaveLength(PALETTES.length)
    expect(within(group).getByRole('radio', { name: /^BuildAxis(?! Dark)/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    expect(within(group).getByText('Default')).toBeInTheDocument()
    expect(screen.getByText(/Saved in this browser only/)).toBeInTheDocument()
  })

  it('changes the theme when one is picked, and the choice survives a reload', async () => {
    signIn(['roles:manage'])
    mockApi({})
    renderAt('/admin/appearance')
    const dark = await screen.findByRole('radio', { name: /Slate & Copper/ })
    fireEvent.click(dark)
    expect(dark).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: /^BuildAxis(?! Dark)/ })).toHaveAttribute(
      'aria-checked',
      'false',
    )
    expect(root.dataset.palette).toBe('slate-copper')
    expect(root.dataset.tone).toBe('dark')
    expect(window.localStorage.getItem(KEY)).toBe('slate-copper')
  })

  it('groups the themes into light and dark', async () => {
    signIn(['roles:manage'])
    mockApi({})
    renderAt('/admin/appearance')
    const light = await screen.findByRole('region', { name: 'Light themes' })
    const dark = screen.getByRole('region', { name: 'Dark themes' })
    expect(within(light).getByRole('radio', { name: /^BuildAxis(?! Dark)/ })).toBeInTheDocument()
    expect(within(dark).getByRole('radio', { name: /Slate & Copper/ })).toBeInTheDocument()
    expect(within(dark).queryByRole('radio', { name: /^BuildAxis(?! Dark)/ })).toBeNull()
  })
})

describe('Profile > Appearance', () => {
  it('lets anyone pick a theme from their profile', async () => {
    signIn([])
    mockApi({ '/auth/sessions': { body: [] } })
    renderAt('/profile')
    const group = await screen.findByRole('radiogroup', { name: 'Colour theme' })
    fireEvent.click(within(group).getByRole('radio', { name: /Bone & Ink/ }))
    expect(root.dataset.palette).toBe('bone-ink')
  })
})
