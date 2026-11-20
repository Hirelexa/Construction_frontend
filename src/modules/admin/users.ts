import { createStore } from '@shared/data/createStore'
import { addAudit } from './audit'

export type UserStatus = 'Active' | 'Invited' | 'Suspended'

export type AdminUser = {
  id: string
  name: string
  email: string
  roleId: string
  status: UserStatus
  /** `YYYY-MM-DDTHH:mm`, or null when the user has never signed in. */
  lastActive: string | null
  projects: string
}

const u = (
  id: number,
  name: string,
  email: string,
  roleId: string,
  status: UserStatus,
  lastActive: string | null,
  projects: string,
): AdminUser => ({ id: `u${id}`, name, email, roleId, status, lastActive, projects })

const SEED: AdminUser[] = [
  u(1, 'Praveena K', 'praveena@example.com', 'admin', 'Active', '2026-11-20T10:15', 'All projects'),
  u(
    2,
    'Suresh Babu',
    'suresh.b@example.com',
    'admin',
    'Active',
    '2026-11-19T17:30',
    'All projects',
  ),
  u(
    3,
    'Lakshmi Iyer',
    'lakshmi.i@example.com',
    'project-manager',
    'Active',
    '2026-11-20T09:02',
    'Cedar, Maple',
  ),
  u(
    4,
    'Rohit Verma',
    'rohit.v@example.com',
    'project-manager',
    'Active',
    '2026-11-19T16:32',
    'Cedar',
  ),
  u(
    5,
    'Anil Kumar',
    'anil.k@example.com',
    'project-manager',
    'Active',
    '2026-11-19T12:03',
    'Birch',
  ),
  u(
    6,
    'Nithish Reddy',
    'nithish.r@example.com',
    'sales-executive',
    'Active',
    '2026-11-18T17:40',
    'Cedar',
  ),
  u(
    7,
    'Meera Nair',
    'meera.n@example.com',
    'sales-executive',
    'Active',
    '2026-11-20T09:48',
    'Cedar, Maple',
  ),
  u(
    8,
    'Karthik Rao',
    'karthik.r@example.com',
    'sales-executive',
    'Active',
    '2026-11-19T18:55',
    'Maple',
  ),
  u(
    9,
    'Pooja Singh',
    'pooja.s@example.com',
    'sales-executive',
    'Active',
    '2026-11-17T13:20',
    'Cedar',
  ),
  u(
    10,
    'Sandeep Joshi',
    'sandeep.j@example.com',
    'sales-executive',
    'Suspended',
    '2026-11-12T11:05',
    'Birch',
  ),
  u(11, 'Divya S', 'divya.s@example.com', 'accounts', 'Invited', null, 'Cedar'),
  u(
    12,
    'Ramesh Gupta',
    'ramesh.g@example.com',
    'accounts',
    'Active',
    '2026-11-20T08:40',
    'All projects',
  ),
  u(13, 'Tejaswi M', 'tejaswi.m@example.com', 'viewer', 'Invited', null, 'Maple'),
  u(14, 'Farhan Ali', 'farhan.a@example.com', 'viewer', 'Active', '2026-11-16T15:10', 'Cedar'),
]

export const adminUsers = createStore<AdminUser[]>(SEED)

export function setUserRole(user: AdminUser, roleId: string, from: string, to: string): void {
  adminUsers.update((list) => list.map((x) => (x.id === user.id ? { ...x, roleId } : x)))
  addAudit('Users', 'Changed role', `${user.name}: ${from} to ${to}`)
}

export function setUserStatus(user: AdminUser, status: UserStatus): void {
  adminUsers.update((list) => list.map((x) => (x.id === user.id ? { ...x, status } : x)))
  addAudit('Users', status === 'Suspended' ? 'Suspended user' : 'Reactivated user', user.name)
}

export const resetUsers = () => adminUsers.set(SEED)
