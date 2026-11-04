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
        <div className="flex items-center gap-[12px] mt-[3px]">
          <SearchField placeholder="Search companies, users, sites" />
          <Button variant="primary" size="xl">
            New company
          </Button>
        </div>
      </header>

      <section className="grid grid-cols-5 gap-[16px] mt-[24px]">
        {stats.map(([label, value]) => (
          <StatCard key={label} label={label} value={value} />
        ))}
      </section>

      <SectionHeading>Business modules</SectionHeading>
      <section className="grid grid-cols-4 gap-[16px]">
        {modules.map(([name, tag, desc, count]) => (
          <ModuleCard key={name} name={name} tag={tag} desc={desc} count={count} />
        ))}
      </section>

      <SectionHeading className="mt-[28px]">Platform tools</SectionHeading>
      <section className="grid grid-cols-4 gap-[16px]">
        {tools.map(([name, desc]) => (
          <ToolCard key={name} name={name} desc={desc} />
        ))}
      </section>

      <section className="grid grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] gap-[16px] mt-[16px] items-start">
        <ModuleAccessTable />
        <div className="flex flex-col gap-[16px]">
          <NeedsAttention />
          <MessagesChart />
        </div>
      </section>
    </>
  )
}
