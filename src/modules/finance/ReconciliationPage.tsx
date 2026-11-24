import { useMemo, useState } from 'react'
import { Landmark, Link2, ListChecks, RefreshCw, Scale, Unlink, Upload } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  FileDrop,
  Modal,
  PageHeader,
  ProgressBar,
  Segmented,
  useToast,
} from '@shared/components'
import {
  acceptMatch,
  autoMatch,
  closeMonth,
  rejectMatch,
  resolveLine,
  uploadStatement,
  useDataset,
} from '@shared/data/store'
import { reconSummary } from '@shared/data/selectors'
import type { BankLine } from '@shared/data/types'
import { cn } from '@shared/utils/cn'
import { fmtDay, fmtDayYear, inr, inrShort, inrSigned } from '@shared/utils/format'
import { useHeaderLine } from '@shared/layout/useHeaderLine'

type Tab = 'review' | 'matched' | 'all'

const amountClass = (n: number) => (n < 0 ? 'text-danger' : 'text-success')

function BankCard({ line }: { line: BankLine }) {
  return (
    <div className="rounded-control border border-line bg-surface px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-subheading">{line.description}</div>
          <div className="text-caption text-foreground-muted">
            {fmtDay(line.date)} · {line.amount < 0 ? 'debit' : 'credit'}
          </div>
        </div>
        <div className={cn('shrink-0 text-subheading', amountClass(line.amount))}>
          {inrSigned(line.amount)}
        </div>
      </div>
    </div>
  )
}

const Empty = ({ text }: { text: string }) => (
  <div className="rounded-control border border-line bg-canvas px-4 py-3 text-body text-foreground-muted">
    {text}
  </div>
)

export default function ReconciliationPage() {
  const d = useDataset()
  const toast = useToast()
  const headerLine = useHeaderLine('Finance')
  const { recon } = d
  const s = useMemo(() => reconSummary(d), [d])
  const [tab, setTab] = useState<Tab>('review')
  const [upload, setUpload] = useState(false)
  const monthName = new Date(`${recon.statementTo}T00:00:00Z`).toLocaleDateString('en-GB', {
    month: 'long',
    timeZone: 'UTC',
  })

  const lines = recon.lines.filter((l) =>
    tab === 'all' ? true : tab === 'matched' ? l.state === 'matched' : l.state === 'review',
  )
  const showBookOnly = tab !== 'matched'
  const open = recon.lines.some((l) => l.state === 'review' && !l.proposed)
  const canClose = !recon.closed && !open && s.unexplained === 0
  const matchedPct = Math.round((s.matched / s.total) * 100)

  const act = (line: BankLine) => {
    const action = line.suggestion?.action
    resolveLine(line.id)
    toast(`${action ?? 'Posted'}: ${inr(Math.abs(line.amount))} posted to books`)
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={headerLine}
        title={
          s.toReview === 0
            ? `${monthName} is ready to close`
            : `${s.toReview} entries stand between the books and closing ${monthName}`
        }
        subtitle={`Match the ${recon.account} statement against the books, account for every difference and close ${monthName}.`}
        kpis={[
          {
            label: 'Matched',
            icon: Link2,
            tone: 'var(--color-chart-open)',
            value: `${matchedPct}%`,
            note: `${s.matched} of ${s.total} entries`,
          },
          {
            label: 'Pending review',
            icon: ListChecks,
            tone: 'var(--color-chart-hold)',
            value: String(s.toReview),
            note: 'Bank and book entries',
          },
          {
            label: 'Unexplained difference',
            icon: Scale,
            tone: 'var(--color-danger)',
            value: inrShort(Math.abs(s.unexplained), 1),
            note: s.unexplained === 0 ? 'Books agree with bank' : 'To be accounted for',
          },
        ]}
      />

      <Card className="flex flex-wrap items-center gap-4">
        <span className="flex h-[40px] w-[40px] items-center justify-center rounded-control bg-pale text-brand">
          <Landmark size={18} />
        </span>
        <div className="min-w-[200px]">
          <div className="text-subheading">{recon.account}</div>
          <div className="text-caption text-foreground-muted">
            Statement to {fmtDayYear(recon.statementTo)} · uploaded {recon.uploadedAt}
          </div>
        </div>
        <div className="min-w-[220px] flex-1">
          <div className="flex justify-between text-caption">
            <span className="font-semibold">
              {s.matched} of {s.total} lines matched
            </span>
            <span className="text-foreground-muted">{matchedPct}%</span>
          </div>
          <ProgressBar value={matchedPct} className="mt-1" label="Matched lines" />
        </div>
        <Button disabled={recon.closed} onClick={() => setUpload(true)}>
          <Upload size={13} className="mr-2" /> Upload statement
        </Button>
        <Button
          disabled={recon.closed}
          onClick={() => {
            const n = autoMatch()
            toast(n ? `${n} lines matched automatically` : 'Nothing left to auto-match')
          }}
        >
          <RefreshCw size={13} className="mr-2" /> Auto-match
        </Button>
      </Card>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-heading">
              {s.toReview === 0
                ? 'All entries reconciled'
                : `${s.toReview} entries awaiting review`}
            </h2>
            <div className="mt-[3px] text-caption text-foreground-muted">
              Bank statement matched against the books
            </div>
          </div>
          <Segmented
            label="Filter lines"
            value={tab}
            onChange={setTab}
            options={[
              { id: 'review', label: `To review · ${s.toReview}` },
              { id: 'matched', label: `Matched · ${s.matched}` },
              { id: 'all', label: `All · ${s.total}` },
            ]}
          />
        </div>
        <div className="mt-5 hidden grid-cols-[minmax(0,1fr)_36px_minmax(0,1fr)_200px] gap-3 border-b border-line pb-2 text-eyebrow uppercase text-foreground-muted lg:grid">
          <span>Bank statement</span>
          <span />
          <span>Our books</span>
          <span className="text-right">Action</span>
        </div>
        <ul className="mt-3 flex flex-col gap-3" aria-label="Reconciliation lines">
          {lines.map((l) => {
            const matched = l.state === 'matched'
            return (
              <li
                key={l.id}
                className="grid items-center gap-3 lg:grid-cols-[minmax(0,1fr)_36px_minmax(0,1fr)_200px]"
              >
                <BankCard line={l} />
                <span
                  className={cn(
                    'hidden h-[30px] w-[30px] items-center justify-center justify-self-center rounded-full lg:flex',
                    matched || l.proposed
                      ? 'bg-success-soft text-success'
                      : 'bg-danger-soft text-danger',
                  )}
                >
                  {matched || l.proposed ? <Link2 size={14} /> : <Unlink size={14} />}
                </span>
                {matched || l.proposed ? (
                  <div className="rounded-control border border-line bg-surface px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-subheading">{l.bookTitle}</div>
                        <div className="text-caption text-foreground-muted">{l.bookRef}</div>
                      </div>
                      <div className={cn('text-subheading', amountClass(l.amount))}>
                        {inrSigned(l.amount)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <Empty text={l.suggestion?.label ?? 'Nothing in books'} />
                )}
                <div className="flex gap-2 whitespace-nowrap lg:justify-end">
                  {l.proposed ? (
                    <>
                      <Button
                        variant="primary"
                        className="h-[34px] px-[14px]"
                        disabled={recon.closed}
                        onClick={() => (acceptMatch(l.id), toast('Match confirmed'))}
                      >
                        Match
                      </Button>
                      <Button
                        className="h-[34px] px-[12px]"
                        disabled={recon.closed}
                        onClick={() => (rejectMatch(l.id), toast('Marked as not a match'))}
                      >
                        Not a match
                      </Button>
                    </>
                  ) : l.state === 'review' ? (
                    <Button
                      className="h-[34px] w-full px-[12px] lg:w-[150px]"
                      disabled={recon.closed}
                      onClick={() => act(l)}
                    >
                      {l.suggestion?.action}
                    </Button>
                  ) : (
                    <Badge tone="success">Matched</Badge>
                  )}
                </div>
              </li>
            )
          })}
          {showBookOnly &&
            recon.bookOnly.map((k) => (
              <li
                key={k.id}
                className="grid items-center gap-3 lg:grid-cols-[minmax(0,1fr)_36px_minmax(0,1fr)_200px]"
              >
                <Empty text="Not on statement yet" />
                <span className="hidden h-[30px] w-[30px] items-center justify-center justify-self-center rounded-full bg-warning-soft text-warning lg:flex">
                  <Unlink size={14} />
                </span>
                <div className="rounded-control border border-line bg-surface px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-subheading">{k.title}</div>
                      <div className="text-caption text-foreground-muted">{k.note}</div>
                    </div>
                    <div className={cn('text-subheading', amountClass(k.amount))}>
                      {inrSigned(k.amount)}
                    </div>
                  </div>
                </div>
                <div className="whitespace-nowrap lg:text-right">
                  <Badge tone="warning">{k.kind}</Badge>
                </div>
              </li>
            ))}
          {lines.length === 0 && (!showBookOnly || recon.bookOnly.length === 0) && (
            <li className="py-8 text-center text-body text-foreground-muted">
              {tab === 'matched' ? 'No lines matched in this view yet.' : 'Nothing to review.'}
            </li>
          )}
        </ul>
        <p className="mt-3 text-caption text-foreground-muted">
          {s.matched - recon.lines.filter((l) => l.state === 'matched').length} earlier lines were
          matched automatically and are not listed.
        </p>
      </Card>

      <section className="panel-dark rounded-card p-5 sm:p-6" aria-label="Reconciliation summary">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-[repeat(11,auto)] sm:items-end sm:gap-3">
          {[
            ['Books', inr(s.books)],
            ['+', ''],
            ['Credits only in bank', inr(s.creditsOnlyBank)],
            ['−', ''],
            ['Debits only in bank', inr(s.debitsOnlyBank)],
            ['−', ''],
            ['Uncleared deposits', inr(s.uncleared)],
            ['+', ''],
            ['Unpresented cheques', inr(s.unpresented)],
            ['=', ''],
            ['Bank statement', inr(recon.statementBalance)],
          ].map(([label, value], i) =>
            value === '' ? (
              <span key={i} className="hidden pb-1 text-[18px] text-navy-ink/60 sm:block">
                {label}
              </span>
            ) : (
              <div key={i}>
                <div className="text-caption text-navy-ink/60">{label}</div>
                <div className="text-subheading">{value}</div>
              </div>
            ),
          )}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-caption text-navy-ink/70">
            {recon.closed
              ? `${monthName} is closed. Entries are locked.`
              : open
                ? 'Post the bank-only entries and confirm the suggested match before closing the period.'
                : 'All differences are accounted for. The period is ready to close.'}
          </p>
          <div className="flex items-center gap-3">
            <span
              className={cn(
                'rounded-full px-3 py-1 text-caption font-semibold',
                s.unexplained === 0 ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger',
              )}
            >
              Unexplained {inr(s.unexplained)}
            </span>
            <button
              type="button"
              disabled={!canClose}
              onClick={() => (closeMonth(), toast(`${monthName} closed`))}
              className="h-[38px] rounded-control bg-navy-ink/10 px-4 text-button text-navy-ink/60 disabled:cursor-not-allowed enabled:bg-brand enabled:text-white"
            >
              {recon.closed ? `${monthName} closed` : `Close ${monthName}`}
            </button>
          </div>
        </div>
      </section>

      <Modal
        open={upload}
        onClose={() => setUpload(false)}
        title="Upload bank statement"
        subtitle="CSV or PDF statement from HDFC Bank."
      >
        <FileDrop
          multiple={false}
          accept=".csv,.pdf,.xls,.xlsx"
          onFiles={(f) => {
            uploadStatement()
            toast(`${f[0].name} uploaded`)
            setUpload(false)
          }}
        />
      </Modal>
    </div>
  )
}
