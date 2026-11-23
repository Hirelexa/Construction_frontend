import type { BookableUnit, LeadPick } from './api'
import { emptyApplicant, type BookingForm } from './bookingForm'

/**
 * A saved draft of the "New booking" form, kept in this browser only. The unit is held on the
 * server while the draft exists. PAN and Aadhaar numbers are never written to the browser, so a
 * resumed draft asks for them again.
 */
export type Draft = {
  form: BookingForm
  lead: LeadPick | null
  unit: BookableUnit | null
  /** The unit this draft holds on the server, if the hold was made. */
  heldUnitId: string | null
}

const keyOf = (userId: string, projectId: string) => `bonsai.booking-draft.${userId}.${projectId}`

export function loadDraft(userId: string, projectId: string): Draft | null {
  try {
    const raw = window.localStorage.getItem(keyOf(userId, projectId))
    if (!raw) return null
    const draft = JSON.parse(raw) as Draft
    // A draft from an older shape is ignored rather than half-restored.
    return draft?.form?.applicants?.length === 2 ? draft : null
  } catch {
    return null
  }
}

export function saveDraft(userId: string, projectId: string, draft: Draft): boolean {
  const clean: Draft = {
    ...draft,
    form: {
      ...draft.form,
      applicants: draft.form.applicants.map((a) => ({
        ...emptyApplicant(),
        ...a,
        pan: '',
        aadhaar: '',
      })) as BookingForm['applicants'],
    },
  }
  try {
    window.localStorage.setItem(keyOf(userId, projectId), JSON.stringify(clean))
    return true
  } catch {
    return false
  }
}

export function clearDraft(userId: string, projectId: string): void {
  try {
    window.localStorage.removeItem(keyOf(userId, projectId))
  } catch {
    // Nothing to clear when the browser refuses storage.
  }
}
