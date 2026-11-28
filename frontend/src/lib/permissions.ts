import type { TicketStatus } from '@/types/ticket'
import type { Role, User } from '@/types/user'

type Actor = Pick<User, 'id' | 'role'>

// The two facts every ticket rule needs. A TicketSummary gives them as
// { status, requester: { id } }; use ownerOf() to read either shape.
export interface OwnedTicket {
  status: TicketStatus
  requesterId: number
}

export function ownerOf(ticket: { status: TicketStatus; requester: { id: number } }): OwnedTicket {
  return { status: ticket.status, requesterId: ticket.requester.id }
}

export function isStaff(role: Role | undefined): boolean {
  return role === 'AGENT' || role === 'ADMIN'
}

export function homeRouteName(role: Role | undefined): 'inbox' | 'tickets' {
  return isStaff(role) ? 'inbox' : 'tickets'
}

// if owner yes only when OPEN, if staff yes any status
export function canEditTicket(ticket: OwnedTicket, user: Actor): boolean {
  if (isStaff(user.role)) return true
  return ticket.requesterId === user.id && ticket.status === 'OPEN'
}

export function canSeeTicket(ticket: OwnedTicket, user: Actor): boolean {
  return isStaff(user.role) || ticket.requesterId === user.id
}

// if staff yes, if requester no once CLOSED
export function canComment(ticket: OwnedTicket, user: Actor): boolean {
  if (!canSeeTicket(ticket, user)) return false
  return isStaff(user.role) || ticket.status !== 'CLOSED'
}

export interface ThreadComment {
  id: number
  ticketId: number
  authorId: number
  authorRole: Role
  visibility: 'PUBLIC' | 'INTERNAL'
  hidden: boolean
}

// The rule behind Comment.canEdit (FR-43, FR-44). Staff: yes. Author of a PUBLIC comment:
// only while the ticket is OPEN and no agent or admin comment, public or internal, came after it.
export function canChangeComment(
  comment: ThreadComment,
  ticket: OwnedTicket,
  thread: ThreadComment[],
  user: Actor,
): boolean {
  if (comment.hidden) return false
  if (isStaff(user.role)) return true
  if (comment.visibility !== 'PUBLIC' || comment.authorId !== user.id) return false
  if (ticket.status !== 'OPEN') return false
  return !thread.some(
    (other) =>
      other.ticketId === comment.ticketId && other.id > comment.id && isStaff(other.authorRole),
  )
}
