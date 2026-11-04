import { Button, SearchField, SectionHeading, Text } from '@shared/components'
import { modules, stats, tools } from './data'
import StatCard from './components/StatCard'
import ModuleCard from './components/ModuleCard'
import ToolCard from './components/ToolCard'
import ModuleAccessTable from './components/ModuleAccessTable'
import NeedsAttention from './components/NeedsAttention'
import MessagesChart from './components/MessagesChart'

export default function OverviewPage() {
  return (
    <>
      <header className="flex items-start justify-between">
        <div>
          <Text as="h1" variant="title">
            Control center
          </Text>
          <Text variant="body" tone="muted" className="mt-[1px]">
            Sample data for illustration
          </Text>
        </div>
        <div className="mt-[3px] flex items-center gap-[12px]">
          <SearchField placeholder="Search companies, users, sites" />
          <Button variant="primary" size="xl">
            New company
          </Button>
        </div>
      </header>

      <section className="mt-[24px] grid grid-cols-5 gap-grid">
        {stats.map(([label, value]) => (
          <StatCard key={label} label={label} value={value} />
        ))}
      </section>

      <SectionHeading>Business modules</SectionHeading>
      <section className="grid grid-cols-4 gap-grid">
        {modules.map(([name, tag, desc, count]) => (
          <ModuleCard key={name} name={name} tag={tag} desc={desc} count={count} />
        ))}
      </section>

      <SectionHeading className="mt-[28px]">Platform tools</SectionHeading>
      <section className="grid grid-cols-4 gap-grid">
        {tools.map(([name, desc]) => (
          <ToolCard key={name} name={name} desc={desc} />
        ))}
      </section>

      <section className="mt-grid grid grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] items-start gap-grid">
        <ModuleAccessTable />
        <div className="flex flex-col gap-grid">
          <NeedsAttention />
          <MessagesChart />
        </div>
      </section>
    </>
  )
}
