import { categoryIdForPath } from '@/lib/catalog'
import {
  canChangeComment,
  canComment,
  canEditTicket,
  canSeeTicket,
  isStaff,
} from '@/lib/permissions'
import { categoryNodes } from '@/mock/categories'
import { comments as seedComments } from '@/mock/comments'
import { tickets as seedTickets } from '@/mock/tickets'
import { listUsers } from '@/services/auth'
import type { Comment, CommentVisibility } from '@/types/comment'
import type { Ticket, TicketPriority, TicketStatus } from '@/types/ticket'
import type { User } from '@/types/user'

const TICKETS_KEY = 'helpdesk.tickets'
const COMMENTS_KEY = 'helpdesk.comments'

export const TICKET_STATUSES: TicketStatus[] = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']

// stands in for the API's 400 / 403 / 404, the message is shown as is
export class TicketError extends Error {}

type Actor = Pick<User, 'id' | 'name' | 'role'>

function readList<T>(key: string, seed: () => T[], valid: (item: unknown) => boolean): T[] {
  const saved = localStorage.getItem(key)
  if (saved) {
    try {
      const parsed: unknown = JSON.parse(saved)
      if (Array.isArray(parsed) && parsed.every(valid)) return parsed as T[]
    } catch {
      // fall through to the seed
    }
  }
  const fresh = seed()
  localStorage.setItem(key, JSON.stringify(fresh))
  return fresh
}

function hasKeys(item: unknown, keys: string[]): boolean {
  return !!item && typeof item === 'object' && keys.every((key) => key in item)
}

// old saves without requesterId or visibility fall back to the seed
const tickets: Ticket[] = readList(
  TICKETS_KEY,
  () => seedTickets.map((ticket) => ({ ...ticket, tagIds: [...ticket.tagIds] })),
  (item) => hasKeys(item, ['id', 'title', 'categoryId', 'tagIds', 'requesterId', 'assigneeId']),
)

const comments: Comment[] = readList(
  COMMENTS_KEY,
  () => seedComments.map((comment) => ({ ...comment })),
  (item) => hasKeys(item, ['id', 'ticketId', 'authorId', 'authorRole', 'visibility', 'body']),
)

function saveTickets() {
  localStorage.setItem(TICKETS_KEY, JSON.stringify(tickets))
}

function saveComments() {
  localStorage.setItem(COMMENTS_KEY, JSON.stringify(comments))
}

function delay<T>(value: T, ms = 300): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms))
}

function nowLabel(): string {
  return new Date().toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// copy with requester name and email, like an API join
function present(ticket: Ticket): Ticket {
  const requester = listUsers().find((user) => user.id === ticket.requesterId)
  return {
    ...ticket,
    tagIds: [...ticket.tagIds],
    requesterName: requester?.name ?? 'Unknown',
    requesterEmail: requester?.email ?? '',
  }
}

function presentComment(comment: Comment): Comment {
  return comment.hidden ? { ...comment, body: '' } : { ...comment }
}

// not yours and not found give the same answer
function visibleTicket(id: number, actor: Actor): Ticket {
  const ticket = tickets.find((item) => item.id === id)
  if (!ticket || !canSeeTicket(ticket, actor)) throw new TicketError('Ticket not found.')
  return ticket
}

function requireStaff(actor: Actor) {
  if (!isStaff(actor.role)) throw new TicketError('Only agents and admins can do this.')
}

export interface NewTicketInput {
  title: string
  description: string
  priority: TicketPriority
  categoryPath: string
  area: string
  tagIds: number[]
}

export type TicketEditInput = Omit<NewTicketInput, 'priority'>

export interface TicketWorkInput {
  assigneeId: number | null
  status: TicketStatus
}

export function fetchTickets(actor: Actor): Promise<Ticket[]> {
  return delay(tickets.filter((ticket) => canSeeTicket(ticket, actor)).map(present))
}

export function fetchTicket(id: number, actor: Actor): Promise<Ticket | null> {
  const ticket = tickets.find((item) => item.id === id)
  return delay(ticket && canSeeTicket(ticket, actor) ? present(ticket) : null)
}

export function createTicket(input: NewTicketInput, actor: Actor): Promise<Ticket> {
  const ticket: Ticket = {
    id: Math.max(0, ...tickets.map((t) => t.id)) + 1,
    title: input.title,
    description: input.description,
    priority: input.priority,
    status: 'OPEN',
    categoryPath: input.categoryPath,
    categoryId: categoryIdForPath(input.categoryPath, categoryNodes) ?? 0,
    tagIds: [...new Set(input.tagIds)],
    area: input.area || undefined,
    requesterId: actor.id,
    assigneeId: null,
    assigneeName: null,
  }
  tickets.push(ticket)
  saveTickets()
  return delay(present(ticket))
}

export async function updateTicket(
  id: number,
  input: TicketEditInput,
  actor: Actor,
): Promise<Ticket> {
  const ticket = visibleTicket(id, actor)
  if (!canEditTicket(ticket, actor)) throw new TicketError('Only open tickets can be edited.')
  ticket.title = input.title
  ticket.description = input.description
  ticket.categoryPath = input.categoryPath
  ticket.categoryId = categoryIdForPath(input.categoryPath, categoryNodes) ?? ticket.categoryId
  ticket.tagIds = [...new Set(input.tagIds)]
  ticket.area = input.area || undefined
  saveTickets()
  return delay(present(ticket))
}

// assign, status, or both. assigning an OPEN ticket makes it IN_PROGRESS
export async function updateTicketWork(
  id: number,
  input: TicketWorkInput,
  actor: Actor,
): Promise<Ticket> {
  requireStaff(actor)
  const ticket = visibleTicket(id, actor)
  if (!TICKET_STATUSES.includes(input.status)) throw new TicketError('Unknown status.')

  let assigneeName: string | null = null
  if (input.assigneeId != null) {
    const assignee = listUsers().find((user) => user.id === input.assigneeId)
    if (!assignee || !isStaff(assignee.role)) {
      throw new TicketError('The assignee must be an agent or admin.')
    }
    assigneeName = assignee.name
  }

  const newlyAssigned = input.assigneeId != null && input.assigneeId !== ticket.assigneeId
  let status = input.status
  if (newlyAssigned && ticket.status === 'OPEN' && status === 'OPEN') status = 'IN_PROGRESS'

  ticket.assigneeId = input.assigneeId
  ticket.assigneeName = assigneeName
  ticket.status = status
  saveTickets()
  return delay(present(ticket))
}

export function listAssignees(): User[] {
  return listUsers().filter((user) => isStaff(user.role))
}

export async function fetchComments(ticketId: number, actor: Actor): Promise<Comment[]> {
  visibleTicket(ticketId, actor)
  const staff = isStaff(actor.role)
  return delay(
    comments
      .filter((c) => c.ticketId === ticketId && (staff || c.visibility === 'PUBLIC'))
      .sort((a, b) => a.id - b.id)
      .map(presentComment),
  )
}

export async function addComment(
  ticketId: number,
  body: string,
  visibility: CommentVisibility,
  actor: Actor,
): Promise<Comment> {
  const ticket = visibleTicket(ticketId, actor)
  if (!canComment(ticket, actor)) throw new TicketError('This ticket is closed.')
  const text = body.trim()
  if (!text) throw new TicketError('Write a comment first.')
  if (visibility === 'INTERNAL') requireStaff(actor)
  const comment: Comment = {
    id: Math.max(0, ...comments.map((c) => c.id)) + 1,
    ticketId,
    authorId: actor.id,
    authorName: actor.name,
    authorRole: actor.role,
    visibility,
    body: text,
    createdAt: nowLabel(),
  }
  comments.push(comment)
  saveComments()
  return delay(presentComment(comment))
}

function changeableComment(commentId: number, actor: Actor): Comment {
  const comment = comments.find((c) => c.id === commentId)
  if (!comment) throw new TicketError('Comment not found.')
  const ticket = visibleTicket(comment.ticketId, actor)
  if (comment.visibility === 'INTERNAL' && !isStaff(actor.role)) {
    throw new TicketError('Comment not found.')
  }
  if (!canChangeComment(comment, ticket, comments, actor)) {
    throw new TicketError('This comment can no longer be changed.')
  }
  return comment
}

export async function editComment(commentId: number, body: string, actor: Actor): Promise<Comment> {
  const comment = changeableComment(commentId, actor)
  const text = body.trim()
  if (!text) throw new TicketError('A comment cannot be empty.')
  comment.body = text
  comment.editedAt = nowLabel()
  comment.editedByName = actor.name
  saveComments()
  return delay(presentComment(comment))
}

// text stays in storage (stand-in for the activity log) but is never returned
export async function hideComment(commentId: number, actor: Actor): Promise<Comment> {
  const comment = changeableComment(commentId, actor)
  comment.hidden = true
  saveComments()
  return delay(presentComment(comment))
}
