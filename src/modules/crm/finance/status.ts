import type { BadgeTone } from '@shared/components'
import type { InvoiceStatus, ReconState } from './api'

export const STATUS_LABEL: Record<InvoiceStatus, string> = {
  open: 'Due',
  partly_paid: 'Partly paid',
  paid: 'Paid',
  overdue: 'Overdue',
  void: 'Void',
}

export const STATUS_TONE: Record<InvoiceStatus, BadgeTone> = {
  open: 'neutral',
  partly_paid: 'warning',
  paid: 'success',
  overdue: 'danger',
  void: 'outline',
}

export const RECON_LABEL: Record<ReconState, string> = {
  reconciled: 'Reconciled',
  match_suggested: 'Match suggested',
  unmatched: 'Unmatched',
}

export const RECON_TONE: Record<ReconState, BadgeTone> = {
  reconciled: 'success',
  match_suggested: 'info',
  unmatched: 'neutral',
}
