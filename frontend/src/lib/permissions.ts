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
