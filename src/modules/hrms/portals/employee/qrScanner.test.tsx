import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import QrScannerModal from './QrScannerModal'
import { extractQrToken } from './qrToken'

describe('extractQrToken', () => {
  it('extracts the token from a full scan URL, a relative scan path, or a raw token', () => {
    expect(extractQrToken('https://app.example.com/hrms/scan/site-qr-123?t=1')).toBe('site-qr-123')
    expect(extractQrToken('  /hrms/scan/site%20qr%20456  ')).toBe('site qr 456')
    expect(extractQrToken('  raw-token-789  ')).toBe('raw-token-789')
  })
})

describe('QrScannerModal', () => {
  it('shows a helpful message when browser camera access is unavailable', () => {
    const original = navigator.mediaDevices
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true })
    try {
      render(<QrScannerModal open onClose={vi.fn()} onDetected={vi.fn()} />)
      expect(screen.getByRole('alert')).toHaveTextContent(/camera access is unavailable/i)
    } finally {
      Object.defineProperty(navigator, 'mediaDevices', { value: original, configurable: true })
    }
  })
})
