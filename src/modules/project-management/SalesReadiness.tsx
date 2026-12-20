import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Checkbox, useToast } from '@shared/components'
import { loadSalesReadiness, saveDesignSettings } from './designChecks'

/** The tabs of Design & Product Planning a check can send you to. */
export type DesignTab = 'deliverables' | 'mix' | 'freeze'

/** Where each check is put right: a tab of the page itself, or the page that holds it. */
const FIX: Record<string, { tab: DesignTab } | { to: string }> = {
  flats: { to: '/project-management/area' },
  plan: { tab: 'mix' },
  plan_matches: { tab: 'mix' },
  configurations: { to: '/project-management/unit-schedules' },
  deliverables: { tab: 'deliverables' },
  freeze: { tab: 'freeze' },
  specifications: { to: '/project-management/technical-specifications' },
}

const FIX_CLASS =
  'ml-2 inline-flex rounded-full border border-line-button bg-surface px-2 py-[1px] text-caption font-medium text-foreground-ink hover:border-brand-light hover:text-brand'

/**
 * Whether the flats can be released for sale: what the plan and the design have settled and what
 * is still open, each open check with the way to put it right. A project can hold the release of
 * flats back until every check passes.
 */
export default function SalesReadiness({
  projectId,
  version,
  onTab,
}: {
  projectId: string
  version: string
  onTab: (tab: DesignTab) => void
}) {
  const toast = useToast()
  const [changes, setChanges] = useState(0)
  const [busy, setBusy] = useState(false)
  const report = useAsync(`mgmt-sales-readiness:${projectId}:${version}:${changes}`, () =>
    loadSalesReadiness(projectId),
  )
  if (!report.data) return null
  const open = report.data.checks.filter((c) => !c.passed)
  const held = report.data.block_release

  async function hold(on: boolean) {
    setBusy(true)
    try {
      await saveDesignSettings(projectId, on)
      setChanges((n) => n + 1)
      toast(
        on
          ? 'Flats can now be released for sale only once the design is ready.'
          : 'The sale of flats is no longer held back.',
      )
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      aria-label="Readiness for sales release"
      className="flex flex-col gap-2 rounded-card bg-white p-4 shadow-card"
    >
      <div className="flex items-center gap-2">
        <h3 className="text-subheading">Readiness for sales release</h3>
        <Badge tone={report.data.ready ? 'success' : 'warning'}>
          {report.data.ready ? 'Ready' : `${open.length} open`}
        </Badge>
      </div>
      {report.data.ready ? (
        <p className="text-caption text-foreground-muted">
          The plan matches the flats and the design is approved and frozen.
        </p>
      ) : (
        <ul className="flex flex-col gap-1 text-caption">
          {open.map((c) => {
            const fix = FIX[c.key]
            return (
              <li key={c.key}>
                <span className="font-medium text-foreground-ink">{c.label}.</span>{' '}
                <span className="text-foreground-muted">{c.detail}</span>
                {fix && 'to' in fix && (
                  <Link to={fix.to} className={FIX_CLASS} aria-label={`Fix: ${c.label}`}>
                    Fix
                  </Link>
                )}
                {fix && 'tab' in fix && (
                  <button
                    type="button"
                    className={FIX_CLASS}
                    aria-label={`Fix: ${c.label}`}
                    onClick={() => onTab(fix.tab)}
                  >
                    Fix
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <div className="border-t border-line pt-2">
        <Checkbox
          checked={held}
          disabled={busy}
          onChange={(e) => void hold(e.target.checked)}
          label="Hold back the sale of flats until every check passes"
        />
        <p className="mt-1 text-caption text-foreground-muted">
          {held
            ? report.data.ready
              ? 'On. The design is ready, so flats can be released for sale.'
              : 'On. Flats cannot be released for sale until the open checks are done. Holding or booking flats already released is not affected.'
            : 'Off. The checks inform the team but flats can be released for sale at any time.'}
        </p>
      </div>
    </section>
  )
}
