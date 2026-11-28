import type { TicketPriority, TicketStatus } from '@/types/ticket'

// One row of the Ticket table (docs/erd.dbml). tagIds stands in for the TicketTag join table.
// The service turns rows into the API shape (TicketSummary / TicketDetail).
export interface TicketRow {
  id: number
  title: string
  description: string
  status: TicketStatus
  priority: TicketPriority
  area: string | null
  categoryId: number
  tagIds: number[]
  requesterId: number
  assigneeId: number | null
  createdAt: string
  updatedAt: string
}

export const tickets: TicketRow[] = [
  {
    id: 1,
    title: 'Desktop will not boot',
    status: 'OPEN',
    priority: 'HIGH',
    categoryId: 2,
    tagIds: [2],
    description: 'The desktop in the lab stays on a black screen after the power button.',
    area: 'J609',
    requesterId: 1,
    assigneeId: null,
    createdAt: '2026-10-28T01:50:00.000Z',
    updatedAt: '2026-10-28T03:05:00.000Z',
  },
  {
    id: 2,
    title: 'Cannot connect to campus wi-fi',
    status: 'IN_PROGRESS',
    priority: 'MEDIUM',
    categoryId: 5,
    tagIds: [2],
    description: 'The campus network asks for the password again and then fails.',
    area: 'J704',
    requesterId: 1,
    assigneeId: 2,
    createdAt: '2026-10-27T07:00:00.000Z',
    updatedAt: '2026-10-27T07:20:00.000Z',
  },
  {
    id: 3,
    title: 'Forgot my Moodle password',
    status: 'RESOLVED',
    priority: 'LOW',
    categoryId: 7,
    tagIds: [3],
    description: 'The Moodle sign-in rejects the current password.',
    area: null,
    requesterId: 1,
    assigneeId: 2,
    createdAt: '2026-10-26T02:30:00.000Z',
    updatedAt: '2026-10-27T07:20:00.000Z',
  },
  {
    id: 4,
    title: 'Lab account locked after three tries',
    status: 'OPEN',
    priority: 'MEDIUM',
    categoryId: 7,
    tagIds: [3],
    description: 'The lab account locks after three wrong passwords and will not reset.',
    area: 'Lab B',
    requesterId: 1,
    assigneeId: null,
    createdAt: '2026-10-29T03:15:00.000Z',
    updatedAt: '2026-10-29T03:15:00.000Z',
  },
  {
    id: 5,
    title: 'Printer queue stuck in lab B',
    status: 'CLOSED',
    priority: 'LOW',
    categoryId: 4,
    tagIds: [2],
    description: 'Jobs stay in the queue and the printer never starts.',
    area: 'Lab B',
    requesterId: 1,
    assigneeId: null,
    createdAt: '2026-10-24T08:40:00.000Z',
    updatedAt: '2026-10-25T02:00:00.000Z',
  },
  {
    id: 6,
    title: 'Password reset loop on the portal',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    categoryId: 7,
    tagIds: [2],
    description: 'The portal accepts a new password and then asks for the old one again.',
    area: null,
    requesterId: 1,
    assigneeId: 2,
    createdAt: '2026-10-30T04:10:00.000Z',
    updatedAt: '2026-10-30T06:45:00.000Z',
  },
]
