import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ModuleCard from './ModuleCard'

describe('ModuleCard', () => {
  it('allows wrapped titles without wrapping the status label', () => {
    render(
      <ModuleCard
        name="Project management"
        tag="Module on"
        desc="Sites, schedules, progress photos, snags, daily reports"
        count={12}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Project management' })).toHaveClass('min-w-0')
    expect(screen.getByText('Module on')).toHaveClass('shrink-0', 'whitespace-nowrap')
  })
})
