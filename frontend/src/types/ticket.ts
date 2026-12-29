import type { CatalogNode, CategoryRef } from './catalog'
import type { Comment } from './comment'
import type { UserRef } from './user'

export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED'

export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH'

// One row of a ticket list (GET /tickets, GET /tickets/mine)
export interface TicketSummary {
  id: number
  title: string
  status: TicketStatus
  priority: TicketPriority
  area: string | null
  category: CategoryRef
  tags: CatalogNode[]
  requester: UserRef
  assignee: UserRef | null // null shows as "Unassigned"
  hasImage: boolean
  createdAt: string // ISO 8601
  updatedAt: string
}

export interface TicketImage {
  originalName: string
  mimeType: string
  url: string // "/tickets/:id/image"
}

// The detail page (GET /tickets/:id, and the answer to create and update)
export interface TicketDetail extends TicketSummary {
  description: string
  image: TicketImage | null
  comments: Comment[] // oldest first; a requester never receives INTERNAL ones
}

// One page of a ticket list
export interface TicketPage {
  data: TicketSummary[]
  meta: { page: number; pageSize: number; total: number; totalPages: number }
}
