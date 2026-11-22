import type { Comment } from '@/types/comment'
import type { Ticket } from '@/types/ticket'
import type { Role, User } from '@/types/user'

type Actor = Pick<User, 'id' | 'role'>

export function isStaff(role: Role | undefined): boolean {
  return role === 'AGENT' || role === 'ADMIN'
}

export function homeRouteName(role: Role | undefined): 'inbox' | 'tickets' {
  return isStaff(role) ? 'inbox' : 'tickets'
}

// if owner yes only when OPEN, if staff yes any status
export function canEditTicket(ticket: Ticket, user: Actor): boolean {
  if (isStaff(user.role)) return true
  return ticket.requesterId === user.id && ticket.status === 'OPEN'
}

export function canSeeTicket(ticket: Ticket, user: Actor): boolean {
  return isStaff(user.role) || ticket.requesterId === user.id
}

// if staff yes, if requester no once CLOSED
export function canComment(ticket: Ticket, user: Actor): boolean {
  if (!canSeeTicket(ticket, user)) return false
  return isStaff(user.role) || ticket.status !== 'CLOSED'
}

// If staff yes, If author yes only when OPEN and no staff reply
export function canChangeComment(
  comment: Comment,
  ticket: Ticket,
  thread: Comment[],
  user: Actor,
): boolean {
  if (comment.hidden) return false
  if (isStaff(user.role)) return true
  if (comment.visibility !== 'PUBLIC' || comment.authorId !== user.id) return false
  if (ticket.status !== 'OPEN') return false
  return !thread.some(
    (other) =>
      other.ticketId === comment.ticketId &&
      other.id > comment.id &&
      other.visibility === 'PUBLIC' &&
      isStaff(other.authorRole),
  )
}
