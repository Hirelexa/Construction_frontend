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

const modules = [
  ['CRM', 'on', 'Leads, clients, quotations, site visits, follow-ups', 10],
  ['HRMS', 'on', 'Attendance, labour contractors, payroll, leave, documents', 11],
  ['Project management', 'on', 'Sites, schedules, progress photos, snags, daily reports', 12],
  ['Procurement', 'on', 'Material requests, RFQs, purchase orders, vendor ratings', 9],
  ['Store and inventory', 'on', 'Goods received, issues, stock counts, transfers', 9],
  ['Finance', 'on', 'Bills, running bills, petty cash, budgets, payments', 7],
  ['Dashboards and reports', 'on', 'Role views, custom reports, Excel export, daily digest', 12],
  ['WhatsApp and AI', 'on', 'Channels, templates, parsing review queue, languages', 12],
  ['Quality and safety', 'new', 'Inspection checklists, incidents, toolbox talks, permits, near misses', 8],
  ['Documents and drawings', 'new', 'Drawing versions, approvals, RFIs, contracts', 8],
  ['Equipment and machinery', 'new', 'Owned and rented machines, fuel logs, maintenance, hours', 6],
  ['Subcontractors', 'new', 'Work orders, measurements, running bills, retention', 9],
  ['Client billing', 'new', 'Measurements, RA bills, client certification, receivables', 6],
]

const tools = [
  ['Approval workflow builder', 'Set approval chains and amount limits per company'],
  ['India compliance', 'GST, TDS, PF and ESI, BOCW cess, state minimum wages'],
  ['Integrations', 'Tally, Excel import, payroll and accounting links'],
  ['Onboarding tools', 'Setup wizard, bulk import, templates by company type'],
  ['Notification centre', 'Choose which events send WhatsApp, email or in-app alerts'],
  ['Custom fields and forms', 'Extra fields on reports, requests and checklists'],
  ['Support and releases', 'Tickets, announcements, feature flags, staged rollouts'],
  ['Audit log', 'Every admin action, with logged view-as-admin for support'],
]

const cols = ['CRM', 'HRMS', 'Proj', 'Proc', 'Store', 'Fin', 'Dash', 'WA', 'Qual', 'Docs', 'Equip', 'Sub']
const accessRows = [
  ['Company A', 'Growth', [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]],
  ['Company B', 'Starter', [1, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 0]],
  ['Company C', 'Growth', [1, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1]],
  ['Company D', 'Pilot', [0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 0]],
  ['Company E', 'Starter', [1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1]],
]

const attention = [
  ['Company C number offline', 'Urgent', 'text-red-700'],
  ['Messages in AI review queue', '14', 'text-neutral-900'],
  ['Company E payment failed', 'Billing', 'text-amber-700'],
  ['Company D has no reports today', 'Adoption', 'text-amber-700'],
]

const bars = [38, 44, 52, 49, 63, 70, 80]

const card = 'bg-white border border-neutral-200 rounded-lg'
const btn = 'bg-white border border-neutral-300 rounded-md text-[11px] font-medium px-3 py-1.5 hover:bg-neutral-50'

function Sidebar() {
  return (
    <aside className="w-[170px] shrink-0 bg-sidebar text-[#cfd9d5] text-[11px] h-screen sticky top-0 overflow-y-auto px-2 pt-5 pb-6">
      <div className="px-2 mb-4">
        <div className="text-[8px] tracking-wider text-[#8fa39c]">PLATFORM</div>
        <div className="text-[15px] font-semibold text-white">Super admin</div>
      </div>
      {navGroups.map((g) => (
        <div key={g.label} className="mb-3">
          <div className="px-2 mb-1 text-[8px] tracking-wider text-[#8fa39c]">{g.label}</div>
          {g.items.map((item) => (
            <div
              key={item}
              className={`px-2 py-[6px] rounded-md ${item === 'Overview' ? 'bg-[#243e3c] text-white font-medium' : ''}`}
            >
              {item}
            </div>
          ))}
        </div>
      ))}
    </aside>
  )
}

function ModuleCard({ name, status, desc, count }) {
  return (
    <div className={`${card} p-4 flex flex-col`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[13px] font-semibold leading-tight">{name}</h3>
        <span className="text-[9px] font-semibold text-brand text-right shrink-0 max-w-[40px] leading-tight">
          {status === 'on' ? 'Module on' : 'New'}
        </span>
      </div>
      <p className="mt-2 text-[10.5px] leading-snug text-neutral-500 min-h-[30px]">{desc}</p>
      <p className="mt-3 text-[10.5px] text-neutral-700">Enabled for {count} of 12 companies</p>
      <div className="mt-2 flex gap-2">
        <button className={btn}>Configure</button>
        <button className={btn}>Roles</button>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <div className="flex min-h-screen bg-canvas">
      <Sidebar />
      <main className="flex-1 min-w-0 px-6 py-5 w-full">
        <header className="flex items-start justify-between">
          <div>
            <h1 className="text-[22px] font-semibold leading-tight">Control center</h1>
            <p className="text-[11px] text-neutral-600">Sample data for illustration</p>
          </div>
          <div className="flex gap-2">
            <input
              readOnly
              placeholder="Search companies, users, sites"
              className="w-[165px] text-[11px] bg-white border border-neutral-300 rounded-md px-3 py-2 placeholder:text-neutral-500"
            />
            <button className="bg-brand text-white text-[11px] font-semibold rounded-md px-4">New company</button>
          </div>
        </header>

        <section className="grid grid-cols-5 gap-3 mt-4">
          {stats.map(([l, v]) => (
            <div key={l} className={`${card} px-4 py-3`}>
              <div className="text-[11px] text-neutral-600">{l}</div>
              <div className="text-[26px] font-semibold leading-tight">{v}</div>
            </div>
          ))}
        </section>

        <h2 className="mt-5 mb-2 text-[13px] font-semibold">Business modules</h2>
        <section className="grid grid-cols-4 gap-3">
          {modules.map(([name, status, desc, count]) => (
            <ModuleCard key={name} name={name} status={status} desc={desc} count={count} />
          ))}
        </section>

        <h2 className="mt-5 mb-2 text-[13px] font-semibold">Platform tools</h2>
        <section className="grid grid-cols-4 gap-3">
          {tools.map(([name, desc]) => (
            <div key={name} className={`${card} p-4`}>
              <h3 className="text-[12px] font-semibold">{name}</h3>
              <p className="mt-1.5 text-[10px] leading-snug text-neutral-500 min-h-[28px]">{desc}</p>
              <button className={`${btn} mt-3`}>Open</button>
            </div>
          ))}
        </section>

        <section className="grid grid-cols-[1fr_250px] gap-3 mt-3">
          <div className={`${card} p-4 overflow-hidden`}>
            <h3 className="text-[12px] font-semibold mb-3">Module access by company</h3>
            <div className="overflow-x-auto pb-1">
              <table className="w-full text-[10px] border-collapse">
                <thead>
                  <tr className="text-neutral-500 text-left">
                    <th className="font-normal py-2 pr-4">Company</th>
                    <th className="font-normal py-2 pr-4">Plan</th>
                    {cols.map((c) => (
                      <th key={c} className="font-normal py-2 pr-3">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {accessRows.map(([co, plan, flags]) => (
                    <tr key={co} className="border-t border-neutral-200">
                      <td className="py-[9px] pr-4 whitespace-nowrap">{co}</td>
                      <td className="py-[9px] pr-4">{plan}</td>
                      {flags.map((f, i) => (
                        <td key={i} className={`py-[9px] pr-3 ${f ? 'text-brand font-semibold' : 'text-neutral-500'}`}>
                          {f ? 'On' : 'Off'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div className={`${card} p-4`}>
              <h3 className="text-[12px] font-semibold mb-2">Needs attention</h3>
              {attention.map(([t, v, c]) => (
                <div key={t} className="flex justify-between py-1 text-[10px] text-neutral-700">
                  <span>{t}</span>
                  <span className={`font-semibold ${c}`}>{v}</span>
                </div>
              ))}
            </div>
            <div className={`${card} p-4`}>
              <h3 className="text-[12px] font-semibold mb-3">Messages, last 7 days</h3>
              <div className="flex items-end gap-2 h-[78px]">
                {bars.map((h, i) => (
                  <div
                    key={i}
                    style={{ height: `${h}px` }}
                    className={`flex-1 rounded-[3px] ${i === bars.length - 1 ? 'bg-brand' : 'bg-[#9dcdbd]'}`}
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
