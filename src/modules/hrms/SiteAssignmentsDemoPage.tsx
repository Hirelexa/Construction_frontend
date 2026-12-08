import { useState, type FormEvent } from 'react'
import { Badge, Button, Card, FormField, Input, PageHeader, Text } from '@shared/components'

type DemoAssignment = {
  id: string
  person: string
  project: string
  site: string
  role: 'Site Manager' | 'Site Supervisor'
  startDate: string
  endDate: string
  status: 'Active' | 'Inactive'
}

const DEMO_PEOPLE = ['Sample Site Manager 01', 'Sample Site Supervisor 01']
const DEMO_PROJECTS = ['Demo Project - North', 'Demo Project - South']
const DEMO_SITES = ['Sample Site - A', 'Sample Site - B']

export default function SiteAssignmentsDemoPage() {
  const [assignments, setAssignments] = useState<DemoAssignment[]>([
    {
      id: 'demo-assignment-1',
      person: DEMO_PEOPLE[0],
      project: DEMO_PROJECTS[0],
      site: DEMO_SITES[0],
      role: 'Site Manager',
      startDate: '2026-01-01',
      endDate: '',
      status: 'Active',
    },
  ])
  const [person, setPerson] = useState(DEMO_PEOPLE[0])
  const [project, setProject] = useState(DEMO_PROJECTS[0])
  const [site, setSite] = useState(DEMO_SITES[0])
  const [role, setRole] = useState<DemoAssignment['role']>('Site Manager')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  const createDemoAssignment = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAssignments((current) => [
      {
        id: `demo-assignment-${Date.now()}`,
        person,
        project,
        site,
        role,
        startDate,
        endDate,
        status: 'Active',
      },
      ...current,
    ])
  }

  const toggleDemoStatus = (id: string) => {
    setAssignments((current) =>
      current.map((assignment) =>
        assignment.id === id
          ? { ...assignment, status: assignment.status === 'Active' ? 'Inactive' : 'Active' }
          : assignment,
      ),
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="HR administration"
        title="Site assignments"
        subtitle="Demo-only prototype for assigning Site Managers and Supervisors to project sites."
      />
      <Card className="border-info/30 bg-info-soft">
        <Text as="p" variant="body">
          Demo data only. Changes stay in this browser session and are not sent to the API or saved
          to the database. Replace these samples with live organization records before production
          use.
        </Text>
      </Card>

      <Card>
        <Text as="h2" variant="subheading">
          Create a sample assignment
        </Text>
        <form className="mt-4 flex flex-col gap-4" onSubmit={createDemoAssignment}>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <FormField label="Person">
              <select
                className="input"
                value={person}
                onChange={(event) => setPerson(event.target.value)}
              >
                {DEMO_PEOPLE.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Project">
              <select
                className="input"
                value={project}
                onChange={(event) => setProject(event.target.value)}
              >
                {DEMO_PROJECTS.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Site">
              <select
                className="input"
                value={site}
                onChange={(event) => setSite(event.target.value)}
              >
                {DEMO_SITES.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Portal role">
              <select
                className="input"
                value={role}
                onChange={(event) => {
                  if (
                    event.target.value === 'Site Manager' ||
                    event.target.value === 'Site Supervisor'
                  ) {
                    setRole(event.target.value)
                  }
                }}
              >
                <option>Site Manager</option>
                <option>Site Supervisor</option>
              </select>
            </FormField>
            <FormField label="Valid from">
              <Input
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                required
              />
            </FormField>
            <FormField label="Valid to (optional)">
              <Input
                type="date"
                min={startDate || undefined}
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
              />
            </FormField>
          </div>
          <div>
            <Button type="submit" variant="primary">
              Add demo assignment
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Text as="h2" variant="subheading">
            Sample assignments
          </Text>
          <Badge tone="info">Not persisted</Badge>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-caption">
            <thead>
              <tr className="border-b border-line text-foreground-muted">
                <th className="p-2">Person</th>
                <th className="p-2">Project / site</th>
                <th className="p-2">Role</th>
                <th className="p-2">Valid dates</th>
                <th className="p-2">Status</th>
                <th className="p-2">Demo action</th>
              </tr>
            </thead>
            <tbody>
              {assignments.map((assignment) => (
                <tr key={assignment.id} className="border-b border-line">
                  <td className="p-2">{assignment.person}</td>
                  <td className="p-2">
                    {assignment.project} · {assignment.site}
                  </td>
                  <td className="p-2">{assignment.role}</td>
                  <td className="p-2">
                    {assignment.startDate} – {assignment.endDate || 'No end date'}
                  </td>
                  <td className="p-2">
                    <Badge tone={assignment.status === 'Active' ? 'success' : 'neutral'}>
                      {assignment.status}
                    </Badge>
                  </td>
                  <td className="p-2">
                    <Button type="button" size="sm" onClick={() => toggleDemoStatus(assignment.id)}>
                      Set {assignment.status === 'Active' ? 'inactive' : 'active'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
