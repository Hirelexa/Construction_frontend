import { useCallback, useEffect, useState } from 'react'
import { Button, Card, FormField, Select, useToast } from '@shared/components'
import {
  addAssignment,
  endAssignment,
  loadAssignmentOptions,
  loadAssignments,
  type AssignmentOptions,
  type SiteAssignment,
} from './siteAssignmentsApi'

const EVERY_SITE = 'Every site'

/**
 * Where each Site Manager works. A Site Manager sees and records attendance only for the projects
 * (or the one site) they are assigned to here; with no assignment their screens stay empty.
 */
export default function SiteAssignmentsPanel() {
  const toast = useToast()
  const [options, setOptions] = useState<AssignmentOptions | null>(null)
  const [rows, setRows] = useState<SiteAssignment[]>([])
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [personKey, setPersonKey] = useState('')
  const [projectName, setProjectName] = useState('')
  const [siteName, setSiteName] = useState(EVERY_SITE)

  const refresh = useCallback(
    () =>
      Promise.all([loadAssignmentOptions(), loadAssignments()]).then(
        ([nextOptions, nextRows]) => {
          setOptions(nextOptions)
          setRows(nextRows)
          setProblem(null)
        },
        (error: unknown) =>
          setProblem(error instanceof Error ? error.message : 'Could not load site access'),
      ),
    [],
  )

  useEffect(() => {
    void refresh()
  }, [refresh])

  const people = options?.people ?? []
  const projects = options?.projects ?? []
  const labelOf = (p: { name: string; email: string }) => `${p.name} (${p.email})`
  const person = people.find((p) => labelOf(p) === personKey) ?? people[0]
  const project = projects.find((p) => p.name === projectName) ?? projects[0]
  const sites = (options?.sites ?? []).filter((s) => s.projectId === project?.id)
  const site = sites.find((s) => s.name === siteName)

  const run = async (action: () => Promise<void>, done: string) => {
    setBusy(true)
    try {
      await action()
      toast(done)
      await refresh()
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <h2 className="mb-1 text-subheading">Site access</h2>
      <p className="mb-3 text-caption text-foreground-muted">
        Choose which project, or which site of it, each Site Manager works on. They see and record
        attendance only there.
      </p>
      {problem && (
        <p role="alert" className="mb-3 text-body">
          {problem}
        </p>
      )}
      <ul className="mb-4 flex flex-col divide-y divide-line">
        {rows.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="min-w-0">
              <div className="truncate text-subheading">{a.person}</div>
              <div className="truncate text-caption text-foreground-muted">
                {a.project} · {a.site ?? EVERY_SITE}
              </div>
            </div>
            <Button
              disabled={busy}
              aria-label={`Remove ${a.person} from ${a.project}`}
              onClick={() =>
                run(() => endAssignment(a.id), `${a.person} removed from ${a.project}`)
              }
            >
              Remove
            </Button>
          </li>
        ))}
        {options !== null && rows.length === 0 && !problem && (
          <li className="py-3 text-foreground-muted">
            Nobody is assigned yet. Site Managers see nothing until you add them below.
          </li>
        )}
      </ul>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-[260px]">
          <FormField label="Person">
            <Select
              aria-label="Person to assign"
              options={people.map(labelOf)}
              value={person ? labelOf(person) : ''}
              onChange={(e) => setPersonKey(e.target.value)}
            />
          </FormField>
        </div>
        <div className="w-full sm:w-[200px]">
          <FormField label="Project">
            <Select
              aria-label="Project"
              options={projects.map((p) => p.name)}
              value={project?.name ?? ''}
              onChange={(e) => {
                setProjectName(e.target.value)
                setSiteName(EVERY_SITE)
              }}
            />
          </FormField>
        </div>
        <div className="w-full sm:w-[200px]">
          <FormField label="Site">
            <Select
              aria-label="Site"
              options={[EVERY_SITE, ...sites.map((s) => s.name)]}
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
            />
          </FormField>
        </div>
        <Button
          variant="primary"
          disabled={busy || !person || !project}
          onClick={() => {
            if (!person || !project) return
            void run(
              () =>
                addAssignment({
                  accountId: person.accountId,
                  projectId: project.id,
                  siteId: site?.id ?? null,
                }),
              `${person.name} assigned to ${project.name}`,
            )
          }}
        >
          Assign
        </Button>
      </div>
    </Card>
  )
}
