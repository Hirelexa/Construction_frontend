const navGroups = [
  { label: 'PLATFORM', items: ['Overview', 'Companies', 'Users and roles'] },
  {
    label: 'MODULES',
    items: ['CRM', 'HRMS', 'Projects', 'Procurement', 'Store', 'Finance', 'Dashboards', 'Quality and safety', 'Documents', 'Equipment', 'Subcontractors', 'Client billing'],
  },
  {
    label: 'SYSTEM',
    items: ['WhatsApp and AI', 'Approvals', 'Compliance', 'Integrations', 'Notifications', 'Billing', 'Support and releases', 'Audit log', 'Security and data'],
  },
]

const stats = [
  ['Companies', '12'],
  ['Live sites', '47'],
  ['Active users', '1,380'],
  ['Messages today', '8,420'],
  ['Uptime, 30 days', '99.9%'],
]

// [title, badge, description, enabled count]
const modules = [
  ['CRM', 'Module on', 'Leads, clients, quotations, site visits,\nfollow-ups', 10],
  ['HRMS', 'Module on', 'Attendance, labour contractors, payroll,\nleave, documents', 11],
  ['Project management', 'Module on', 'Sites, schedules, progress photos, snags,\ndaily reports', 12],
  ['Procurement', 'Module on', 'Material requests, RFQs, purchase orders,\nvendor ratings', 9],
  ['Store and inventory', 'Module on', 'Goods received, issues, stock counts,\ntransfers', 9],
  ['Finance', 'Module on', 'Bills, running bills, petty cash, budgets,\npayments', 7],
  ['Dashboards and\nreports', 'Module\non', 'Role views, custom reports, Excel export,\ndaily digest', 12],
  ['WhatsApp and AI', 'Module on', 'Channels, templates, parsing review\nqueue, languages', 12],
  ['Quality and safety', 'New', 'Inspection checklists, incidents, toolbox\ntalks, permits, near misses', 8],
  ['Documents and drawings', 'New', 'Drawing versions, approvals, RFIs,\ncontracts', 8],
  ['Equipment and\nmachinery', 'New', 'Owned and rented machines, fuel logs,\nmaintenance, hours', 6],
  ['Subcontractors', 'New', 'Work orders, measurements, running bills,\nretention', 9],
  ['Client billing', 'New', 'Measurements, RA bills, client\ncertification, receivables', 6],
]

const tools = [
  ['Approval workflow builder', 'Set approval chains and amount limits\nper company'],
  ['India compliance', 'GST, TDS, PF and ESI, BOCW cess,\nstate minimum wages'],
  ['Integrations', 'Tally, Excel import, payroll and\naccounting links'],
  ['Onboarding tools', 'Setup wizard, bulk import, templates\nby company type'],
  ['Notification centre', 'Choose which events send WhatsApp,\nemail or in-app alerts'],
  ['Custom fields and forms', 'Extra fields on reports, requests and\nchecklists'],
  ['Support and releases', 'Tickets, announcements, feature\nflags, staged rollouts'],
  ['Audit log', 'Every admin action, with logged view-\nas-admin for support'],
]

const cols = ['CRM', 'HRMS', 'Proj', 'Proc', 'Store', 'Fin', 'Dash', 'WA', 'Qual', 'Docs', 'Equip', 'Sub']
const colWidths = [45, 59, 37, 48, 47, 34, 48, 36, 45, 48, 53, 64]
const accessRows = [
  ['Company A', 'Growth', [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]],
  ['Company B', 'Starter', [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1]],
  ['Company C', 'Growth', [1, 1, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1]],
  ['Company D', 'Pilot', [0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0]],
  ['Company E', 'Starter', [1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1]],
]

const attention = [
  ['Company C number offline', 'Urgent', 'text-[#b3261e]'],
  ['Messages in AI review queue', '14', 'text-ink'],
  ['Company E payment failed', 'Billing', 'text-[#9a5a06]'],
  ['Company D has no reports today', 'Adoption', 'text-[#9a5a06]'],
]

const bars = [64, 71, 81, 76, 93, 104, 112]

const card = 'bg-white border border-line rounded-[10px]'
const btn =
  'inline-flex items-center justify-center h-[38px] px-[17px] bg-white border border-[#d4d4cd] rounded-lg text-[13px] font-medium text-ink leading-none cursor-default'

function Sidebar() {
  return (
    <aside className="no-scroll w-[240px] shrink-0 bg-sidebar h-screen sticky top-0 overflow-y-auto px-[14px] pt-[22px] pb-[24px] text-[13.5px]">
      <div className="px-[10px] mb-[6px]">
        <div className="text-[10px] font-medium tracking-[0.09em] text-[#7f958e] leading-[14px]">PLATFORM</div>
        <div className="text-[20px] font-semibold text-white leading-[28px] mt-[2px]">Super admin</div>
      </div>
      {navGroups.map((g) => (
        <div key={g.label}>
          <div className="px-[10px] mt-[7px] h-[24px] flex items-center text-[10px] font-medium tracking-[0.09em] text-[#7f958e]">
            {g.label}
          </div>
          {g.items.map((item) => (
            <div
              key={item}
              className={`h-[35.6px] px-[10px] flex items-center rounded-lg ${
                item === 'Overview'
                  ? 'bg-sidebar-active text-white font-semibold'
                  : 'text-[#d3dcd8] font-normal'
              }`}
            >
              {item}
            </div>
          ))}
        </div>
      ))}
    </aside>
  )
}

function ModuleCard({ name, badge, desc, count }) {
  const isNew = badge === 'New'
  return (
    <div className={`${card} p-[18px] pb-[18px]`}>
      <div className="flex items-start justify-between gap-2 h-[20px]">
        <h3 className="text-[16px] font-semibold leading-[20px] text-ink whitespace-pre-line">{name}</h3>
        <span
          className={`text-[11px] font-semibold text-brand leading-[14px] pt-[3px] text-right whitespace-pre-line ${
            isNew ? '' : ''
          }`}
        >
          {badge}
        </span>
      </div>
      <p className="mt-[14px] text-[12.5px] leading-[18.5px] text-muted whitespace-pre-line">{desc}</p>
      <p className="mt-[14px] text-[13px] leading-[18px] text-body">Enabled for {count} of 12 companies</p>
      <div className="mt-[12px] flex gap-[8px]">
        <span className={btn}>Configure</span>
        <span className={btn}>Roles</span>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <div className="flex min-h-screen bg-canvas font-sans">
      <Sidebar />
      <main className="flex-1 min-w-0 px-[34px] pt-[28px] pb-[40px]">
        {/* Header */}
        <header className="flex items-start justify-between">
          <div>
            <h1 className="text-[28px] font-semibold leading-[34px] tracking-[-0.01em] text-ink">Control center</h1>
            <p className="text-[13px] leading-[18px] text-muted mt-[1px]">Sample data for illustration</p>
          </div>
          <div className="flex items-center gap-[12px] mt-[3px]">
            <div className="w-[260px] h-[42px] bg-white border border-[#d6d6cf] rounded-lg px-[16px] flex items-center text-[13.5px] text-muted">
              Search companies, users, sites
            </div>
            <div className="h-[42px] px-[20px] bg-brand text-white text-[13.5px] font-semibold rounded-lg flex items-center">
              New company
            </div>
          </div>
        </header>

        {/* Stats */}
        <section className="grid grid-cols-5 gap-[16px] mt-[24px]">
          {stats.map(([l, v]) => (
            <div key={l} className={`${card} px-[18px] py-[16px] h-[91px]`}>
              <div className="text-[13.5px] leading-[18px] text-body">{l}</div>
              <div className="text-[32px] font-medium leading-[40px] tracking-[-0.01em] text-ink mt-[1px]">{v}</div>
            </div>
          ))}
        </section>

        {/* Business modules */}
        <h2 className="mt-[22px] mb-[10px] text-[16px] font-semibold leading-[24px] text-ink">Business modules</h2>
        <section className="grid grid-cols-4 gap-[16px]">
          {modules.map(([name, badge, desc, count]) => (
            <ModuleCard key={name} name={name} badge={badge} desc={desc} count={count} />
          ))}
        </section>

        {/* Platform tools */}
        <h2 className="mt-[28px] mb-[10px] text-[16px] font-semibold leading-[24px] text-ink">Platform tools</h2>
        <section className="grid grid-cols-4 gap-[16px]">
          {tools.map(([name, desc]) => (
            <div key={name} className={`${card} p-[18px]`}>
              <h3 className="text-[14px] font-semibold leading-[20px] text-ink">{name}</h3>
              <p className="mt-[6px] text-[12px] leading-[18px] text-muted whitespace-pre-line">{desc}</p>
              <div className="mt-[16px]">
                <span className={`${btn} h-[40px]`}>Open</span>
              </div>
            </div>
          ))}
        </section>

        {/* Bottom row */}
        <section className="grid grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] gap-[16px] mt-[16px] items-start">
          <div className={`${card} thin-scroll overflow-x-auto`}>
            <div className="p-[18px] pb-[14px] w-max min-w-full">
              <h3 className="text-[14px] font-semibold leading-[21px] text-ink mb-[8px]">Module access by company</h3>
              <table className="table-fixed border-collapse text-[13px]" style={{ width: 116 + 73 + colWidths.reduce((a, b) => a + b, 0) }}>
                <colgroup>
                  <col style={{ width: 116 }} />
                  <col style={{ width: 73 }} />
                  {colWidths.map((w, i) => (
                    <col key={i} style={{ width: w }} />
                  ))}
                </colgroup>
                <thead>
                  <tr className="text-[11.5px] text-muted text-left">
                    <th className="font-normal h-[33px] align-middle">Company</th>
                    <th className="font-normal align-middle">Plan</th>
                    {cols.map((c) => (
                      <th key={c} className="font-normal align-middle">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {accessRows.map(([co, plan, flags]) => (
                    <tr key={co} className="border-t border-line h-[40px]">
                      <td className="text-ink whitespace-nowrap">{co}</td>
                      <td className="text-body">{plan}</td>
                      {flags.map((f, i) => (
                        <td key={i} className={f ? 'text-brand font-semibold' : 'text-[#8a8a85]'}>
                          {f ? 'On' : 'Off'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-col gap-[16px]">
            <div className={`${card} p-[18px]`}>
              <h3 className="text-[14px] font-semibold leading-[21px] text-ink mb-[6px]">Needs attention</h3>
              {attention.map(([t, v, c]) => (
                <div key={t} className="flex justify-between items-center h-[26px] text-[12.5px] text-body">
                  <span>{t}</span>
                  <span className={`font-semibold ${c}`}>{v}</span>
                </div>
              ))}
            </div>
            <div className={`${card} p-[18px]`}>
              <h3 className="text-[14px] font-semibold leading-[21px] text-ink">Messages, last 7 days</h3>
              <div className="flex items-end gap-[11px] h-[112px] mt-[14px]">
                {bars.map((h, i) => (
                  <div
                    key={i}
                    style={{ height: h }}
                    className={`flex-1 rounded-[3px] ${i === bars.length - 1 ? 'bg-[#0f6b4c]' : 'bg-[#9ccfbd]'}`}
                  />
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
