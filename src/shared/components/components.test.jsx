import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Button, Card, Text } from './index'

describe('Button', () => {
  it('renders outline md by default', () => {
    render(<Button>Configure</Button>)
    const btn = screen.getByRole('button', { name: 'Configure' })
    expect(btn).toHaveClass('text-foreground-ink', 'h-[38px]')
    expect(btn).toHaveAttribute('type', 'button')
  })
  it('applies primary variant and xl size', () => {
    render(
      <Button variant="primary" size="xl">
        New company
      </Button>,
    )
    expect(screen.getByRole('button')).toHaveClass('bg-brand', 'text-white', 'h-[42px]')
  })
  it('forwards disabled and className', () => {
    render(
      <Button disabled className="extra">
        Roles
      </Button>,
    )
    const btn = screen.getByRole('button')
    expect(btn).toBeDisabled()
    expect(btn).toHaveClass('extra')
  })
})

describe('Card', () => {
  it('has padding by default', () => {
    render(<Card data-testid="c">x</Card>)
    expect(screen.getByTestId('c')).toHaveClass('p-[18px]', 'bg-surface')
  })
  it('can drop padding', () => {
    render(
      <Card padded={false} data-testid="c">
        x
      </Card>,
    )
    expect(screen.getByTestId('c')).not.toHaveClass('p-[18px]')
  })
})

describe('Text', () => {
  it('renders a paragraph with body/ink by default', () => {
    render(<Text>Hello</Text>)
    const el = screen.getByText('Hello')
    expect(el.tagName).toBe('P')
    expect(el).toHaveClass('text-body', 'text-foreground-ink')
  })
  it('supports as, variant and tone', () => {
    render(
      <Text as="h2" variant="heading" tone="muted">
        Title
      </Text>,
    )
    const el = screen.getByRole('heading', { name: 'Title' })
    expect(el).toHaveClass('text-heading', 'text-foreground-muted')
  })
})
