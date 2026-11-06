import { Button, SearchField, SectionHeading, Text } from '@shared/components'
import { moduleRoutes, modules, stats, tools } from './data'
import StatCard from './components/StatCard'
import ModuleCard from './components/ModuleCard'
import ToolCard from './components/ToolCard'
import ModuleAccessTable from './components/ModuleAccessTable'
import NeedsAttention from './components/NeedsAttention'
import MessagesChart from './components/MessagesChart'

export default function OverviewPage() {
  return (
    <div className="px-4 pt-5 pb-8 sm:px-6 sm:pt-7 lg:px-page-x lg:pt-page-y lg:pb-[40px]">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Text as="h1" variant="title">
            Control center
          </Text>
          <Text variant="body" tone="muted" className="mt-[1px]">
            Sample data for illustration
          </Text>
        </div>
        <div className="mt-[3px] flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
          <SearchField placeholder="Search companies, users, sites" />
          <Button variant="primary" size="xl" className="w-full sm:w-auto">
            New company
          </Button>
        </div>
      </header>

      <section className="mt-6 grid grid-cols-2 gap-grid sm:grid-cols-3 xl:grid-cols-5">
        {stats.map(([label, value]) => (
          <StatCard key={label} label={label} value={value} />
        ))}
      </section>

      <SectionHeading>Business modules</SectionHeading>
      <section className="grid grid-cols-1 gap-grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {modules.map(([name, tag, desc, count]) => (
          <ModuleCard
            key={name}
            name={name}
            tag={tag}
            desc={desc}
            count={count}
            to={moduleRoutes[name]}
          />
        ))}
      </section>

      <SectionHeading className="mt-[28px]">Platform tools</SectionHeading>
      <section className="grid grid-cols-1 gap-grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {tools.map(([name, desc]) => (
          <ToolCard key={name} name={name} desc={desc} />
        ))}
      </section>

      <section className="mt-grid grid min-w-0 grid-cols-1 items-start gap-grid xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <ModuleAccessTable />
        <div className="flex flex-col gap-grid">
          <NeedsAttention />
          <MessagesChart />
        </div>
      </section>
    </div>
  )
}
