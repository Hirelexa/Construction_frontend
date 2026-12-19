import { useAsync } from '@shared/api/useAsync'
import { Card, EmptyState, PageHeader, Text } from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import { loadContacts, loadSafetyTalks, type ContactPerson } from './workspaceApi'
import { ErrorState, Loading } from './ui'

function Person({ person }: { person: ContactPerson }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2">
      <span>
        {person.name} <span className="text-foreground-muted">· {person.role}</span>
      </span>
      {person.email && (
        <a className="text-caption text-brand" href={`mailto:${person.email}`}>
          {person.email}
        </a>
      )}
    </li>
  )
}

/** Safety briefings held on the contractor's projects, and who to call on each. */
export default function ContractorSafetyPage() {
  const talks = useAsync('hrms:contractor:safety-talks', loadSafetyTalks)
  const contacts = useAsync('hrms:contractor:contacts', loadContacts)
  if (talks.error !== undefined) return <ErrorState error={talks.error} />
  if (contacts.error !== undefined) return <ErrorState error={contacts.error} />
  if (!talks.data || !contacts.data) return <Loading what="safety and contacts" />

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Contractor workspace"
        title="Safety and contacts"
        subtitle="Toolbox talks on your projects, and the people to contact."
      />
      <Card padded={false}>
        <div className="px-4 py-3">
          <Text as="h2" variant="subheading">
            Safety training sessions
          </Text>
          <Text variant="caption" tone="muted">
            Briefings held on the projects you work on. Make sure your crew attends.
          </Text>
        </div>
        {talks.data.items.length === 0 ? (
          <p className="px-4 pb-4 text-foreground-muted">No safety sessions recorded yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {talks.data.items.map((talk) => (
              <li key={talk.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{talk.topic}</span>
                  <Text variant="caption" tone="muted">
                    {fmtDayYear(talk.talk_date)} · {talk.project_name}
                  </Text>
                </div>
                <Text variant="caption" tone="muted">
                  {talk.conductor_name} · {talk.attendee_count} attended
                </Text>
                {talk.summary && (
                  <p className="mt-1 text-body text-foreground-body">{talk.summary}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <Text as="h2" variant="subheading">
          Contacts
        </Text>
        {contacts.data.projects.length === 0 && contacts.data.hr.length === 0 ? (
          <EmptyState title="No contacts yet" />
        ) : (
          <div className="mt-2 flex flex-col gap-4">
            {contacts.data.projects.map((project) => (
              <div key={project.project_id}>
                <Text variant="caption" tone="muted">
                  {project.project_name}
                </Text>
                {project.site_managers.length === 0 ? (
                  <p className="py-2 text-foreground-muted">No site manager assigned yet.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {project.site_managers.map((p) => (
                      <Person key={p.email ?? p.name} person={p} />
                    ))}
                  </ul>
                )}
              </div>
            ))}
            {contacts.data.hr.length > 0 && (
              <div>
                <Text variant="caption" tone="muted">
                  HR and verification
                </Text>
                <ul className="divide-y divide-line">
                  {contacts.data.hr.map((p) => (
                    <Person key={p.email ?? p.name} person={p} />
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  )
}
