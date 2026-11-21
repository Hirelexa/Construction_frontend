import type {
  Activity,
  Booking,
  CallLog,
  CostSheet,
  Email,
  Lead,
  LeadDocument,
  Note,
  Opportunity,
  ProjectDocument,
  SiteVisit,
  Task,
  User,
} from './types'

/** Everything the Sales screens show. It is filled from the server; nothing is made up. */
export type Db = {
  users: User[]
  leads: Lead[]
  opportunities: Opportunity[]
  activities: Activity[]
  calls: CallLog[]
  tasks: Task[]
  notes: Note[]
  siteVisits: SiteVisit[]
  emails: Email[]
  costSheets: CostSheet[]
  leadDocuments: LeadDocument[]
  bookings: Booking[]
  documents: ProjectDocument[]
  nextId: number
}

export const emptyDb = (): Db => ({
  users: [],
  leads: [],
  opportunities: [],
  activities: [],
  calls: [],
  tasks: [],
  notes: [],
  siteVisits: [],
  emails: [],
  costSheets: [],
  leadDocuments: [],
  bookings: [],
  documents: [],
  nextId: 0,
})
