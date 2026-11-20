import { createStore } from '@shared/data/createStore'

export type AuditCategory = 'Roles' | 'Users' | 'Security'

export type AuditEntry = {
  id: string
  /** Local date and time as `YYYY-MM-DDTHH:mm`. */
  at: string
  actor: string
  category: AuditCategory
  action: string
  detail: string
  ip: string
}

export const CURRENT_ADMIN = 'Praveena K'

const e = (
  id: number,
  at: string,
  actor: string,
  category: AuditCategory,
  action: string,
  detail: string,
  ip: string,
): AuditEntry => ({ id: `a${id}`, at, actor, category, action, detail, ip })

const SEED: AuditEntry[] = [
  e(
    24,
    '2026-11-20T11:42',
    'Praveena K',
    'Roles',
    'Changed permissions',
    'Viewer: 3 enabled',
    '10.4.2.18',
  ),
  e(
    23,
    '2026-11-20T10:15',
    'Praveena K',
    'Security',
    'Signed in',
    'Chrome on Windows',
    '10.4.2.18',
  ),
  e(
    22,
    '2026-11-20T09:48',
    'Meera Nair',
    'Security',
    'Failed sign-in',
    'Wrong password, attempt 2 of 5',
    '49.37.12.201',
  ),
  e(
    21,
    '2026-11-19T18:20',
    'Praveena K',
    'Users',
    'Changed role',
    'Karthik Rao: Viewer to Sales executive',
    '10.4.2.18',
  ),
  e(
    20,
    '2026-11-19T17:05',
    'Praveena K',
    'Users',
    'Invited user',
    'divya.s@example.com as Accounts',
    '10.4.2.18',
  ),
  e(
    19,
    '2026-11-19T16:32',
    'Rohit Verma',
    'Security',
    'Signed in',
    'Safari on iPhone',
    '152.58.9.77',
  ),
  e(
    18,
    '2026-11-19T15:10',
    'Praveena K',
    'Roles',
    'Created role',
    'Created role "Site engineer"',
    '10.4.2.18',
  ),
  e(
    17,
    '2026-11-19T14:44',
    'Praveena K',
    'Roles',
    'Changed permissions',
    'Accounts: 2 enabled, 1 disabled',
    '10.4.2.18',
  ),
  e(
    16,
    '2026-11-19T12:03',
    'Anil Kumar',
    'Security',
    'Signed in',
    'Chrome on Windows',
    '10.4.2.31',
  ),
  e(15, '2026-11-19T10:26', 'Praveena K', 'Users', 'Suspended user', 'Sandeep Joshi', '10.4.2.18'),
  e(
    14,
    '2026-11-18T19:12',
    'Praveena K',
    'Roles',
    'Deleted role',
    'Deleted role "Intern" (no members)',
    '10.4.2.18',
  ),
  e(
    13,
    '2026-11-18T17:40',
    'Nithish Reddy',
    'Security',
    'Signed in',
    'Chrome on macOS',
    '10.4.2.44',
  ),
  e(
    12,
    '2026-11-18T15:55',
    'Praveena K',
    'Users',
    'Changed role',
    'Lakshmi Iyer: Sales executive to Project manager',
    '10.4.2.18',
  ),
  e(
    11,
    '2026-11-18T11:30',
    'Praveena K',
    'Roles',
    'Changed permissions',
    'Sales executive: 1 disabled',
    '10.4.2.18',
  ),
  e(
    10,
    '2026-11-18T09:05',
    'Meera Nair',
    'Security',
    'Signed in',
    'Chrome on Windows',
    '49.37.12.201',
  ),
  e(
    9,
    '2026-11-17T18:48',
    'Praveena K',
    'Users',
    'Invited user',
    'tejaswi.m@example.com as Viewer',
    '10.4.2.18',
  ),
  e(
    8,
    '2026-11-17T16:20',
    'Praveena K',
    'Roles',
    'Renamed role',
    'Renamed role "Sales" to "Sales executive"',
    '10.4.2.18',
  ),
  e(
    7,
    '2026-11-17T14:02',
    'Unknown',
    'Security',
    'Failed sign-in',
    'Unknown account admin@example.com',
    '185.220.101.4',
  ),
  e(
    6,
    '2026-11-17T10:40',
    'Praveena K',
    'Roles',
    'Created role',
    'Created role "Accounts"',
    '10.4.2.18',
  ),
  e(5, '2026-11-16T17:15', 'Praveena K', 'Users', 'Reactivated user', 'Anil Kumar', '10.4.2.18'),
  e(4, '2026-11-16T12:30', 'Praveena K', 'Security', 'Signed in', 'Chrome on Windows', '10.4.2.18'),
  e(
    3,
    '2026-11-15T11:00',
    'Praveena K',
    'Users',
    'Invited user',
    'meera.n@example.com as Sales executive',
    '10.4.2.18',
  ),
  e(
    2,
    '2026-11-14T15:45',
    'Praveena K',
    'Roles',
    'Created role',
    'Created role "Project manager"',
    '10.4.2.18',
  ),
  e(
    1,
    '2026-11-14T09:30',
    'System',
    'Security',
    'Workspace created',
    'Initial administrator account set up',
    '10.4.2.1',
  ),
]

export const auditLog = createStore<AuditEntry[]>(SEED)

/** Local time as `YYYY-MM-DDTHH:mm`, the format `fmtDayTime` expects. */
const localNow = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)

let counter = 0

export function addAudit(category: AuditCategory, action: string, detail: string): void {
  counter += 1
  auditLog.update((list) => [
    {
      id: `n${Date.now()}-${counter}`,
      at: localNow(),
      actor: CURRENT_ADMIN,
      category,
      action,
      detail,
      ip: '10.4.2.18',
    },
    ...list,
  ])
}

export const resetAuditLog = () => auditLog.set(SEED)
