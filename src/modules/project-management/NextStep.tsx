import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'

const STEPS = [
  {
    to: '/project-management/area',
    title: 'Area & Building Configuration',
    hint: 'Set up the towers, floors, flats and parking. Every later step counts from these flats.',
  },
  {
    to: '/project-management/design-planning',
    title: 'Design & Product Planning',
    hint: 'Plan how many flats of each type and add the design deliverables. Leave the design freeze until the very end.',
  },
  {
    to: '/project-management/technical-specifications',
    title: 'Technical Specifications',
    hint: 'Add the specifications the BOQ and procurement read, and approve them.',
  },
  {
    to: '/project-management/unit-schedules',
    title: 'Unit & Opening Schedules',
    hint: 'Add the rooms and the doors and windows of each flat type, then approve each type.',
  },
] as const

/**
 * Where this page is among the design and engineering steps, what it is for, and the one to go to
 * next. After the last, the design freeze and the sales readiness are on Design & Product Planning.
 */
export default function NextStep({ step }: { step: 1 | 2 | 3 | 4 }) {
  const here = STEPS[step - 1]
  const next = STEPS.at(step)
  return (
    <nav
      aria-label="Design and engineering steps"
      className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-white px-4 py-3 shadow-card"
    >
      <div className="min-w-0 flex-1">
        <p className="text-caption font-semibold text-brand">
          Step {step} of {STEPS.length}
        </p>
        <p className="text-caption text-foreground-muted">{here.hint}</p>
      </div>
      <Link
        to={next ? next.to : '/project-management/design-planning'}
        className="inline-flex h-[32px] shrink-0 items-center gap-1 rounded-control border border-brand bg-brand px-[12px] text-caption font-semibold text-white shadow-xs hover:border-brand-dark hover:bg-brand-dark"
      >
        {next ? `Next: ${next.title}` : 'Last: the design freeze and sales readiness'}
        <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </nav>
  )
}
