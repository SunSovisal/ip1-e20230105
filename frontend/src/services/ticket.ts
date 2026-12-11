import { catalogPath } from '@/lib/catalog'
import {
  canChangeComment,
  canComment,
  canEditTicket,
  canSeeTicket,
  isStaff,
  type OwnedTicket,
  type ThreadComment,
} from '@/lib/permissions'
import { categoryNodes } from '@/mock/categories'
import { comments as seedComments, type CommentRow } from '@/mock/comments'
import { tagNodes } from '@/mock/tags'
import { tickets as seedTickets, type TicketRow } from '@/mock/tickets'
import { listUsers } from '@/services/auth'
import type { CatalogNode, CategoryRef } from '@/types/catalog'
import type { Comment, CommentVisibility } from '@/types/comment'
import type { TicketDetail, TicketPriority, TicketStatus, TicketSummary } from '@/types/ticket'
import type { User, UserRef } from '@/types/user'

// This file plays the API until M3: it keeps database-shaped rows (mock/*.ts, docs/erd.dbml)
// and answers in the API shapes from docs/api-contract.md, like the NestJS services will.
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

// saves from before the database-row shape fall back to the seed
const tickets: TicketRow[] = readList(
  TICKETS_KEY,
  () => seedTickets.map((ticket) => ({ ...ticket, tagIds: [...ticket.tagIds] })),
  (item) =>
    hasKeys(item, [
      'id',
      'title',
      'categoryId',
      'tagIds',
      'requesterId',
      'assigneeId',
      'createdAt',
    ]),
)

const comments: CommentRow[] = readList(
  COMMENTS_KEY,
  () => seedComments.map((comment) => ({ ...comment })),
  (item) => hasKeys(item, ['id', 'ticketId', 'authorId', 'visibility', 'body', 'hiddenAt']),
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

function now(): string {
  return new Date().toISOString()
}

// ---- rows → API shapes (what Prisma includes + the service do in NestJS)

function userRef(id: number): UserRef {
  const user = listUsers().find((item) => item.id === id)
  if (!user) return { id, name: 'Unknown', email: '', role: 'REQUESTER' }
  return { id: user.id, name: user.name, email: user.email, role: user.role }
}

function categoryRef(id: number): CategoryRef {
  const node = categoryNodes.find((item) => item.id === id)
  if (!node) return { id, name: 'Unknown', parentId: null, active: false, path: 'Unknown' }
  return { ...node, path: catalogPath(id, categoryNodes) }
}

function tagsOf(ids: number[]): CatalogNode[] {
  return ids.flatMap((id) => {
    const node = tagNodes.find((item) => item.id === id)
    return node ? [{ ...node }] : []
  })
}

function owned(row: TicketRow): OwnedTicket {
  return { status: row.status, requesterId: row.requesterId }
}

function summary(row: TicketRow): TicketSummary {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    priority: row.priority,
    area: row.area,
    category: categoryRef(row.categoryId),
    tags: tagsOf(row.tagIds),
    requester: userRef(row.requesterId),
    assignee: row.assigneeId == null ? null : userRef(row.assigneeId),
    hasImage: false, // the mock does not store images
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

function threadOf(ticketId: number): ThreadComment[] {
  const roles = new Map(listUsers().map((user) => [user.id, user.role]))
  return comments
    .filter((row) => row.ticketId === ticketId)
    .map((row) => ({
      id: row.id,
      ticketId: row.ticketId,
      authorId: row.authorId,
      authorRole: roles.get(row.authorId) ?? 'REQUESTER',
      visibility: row.visibility,
      hidden: row.hiddenAt != null,
    }))
}

function presentComment(row: CommentRow, ticket: TicketRow, actor: Actor): Comment {
  const thread = threadOf(row.ticketId)
  const self = thread.find((item) => item.id === row.id)
  const hidden = row.hiddenAt != null
  return {
    id: row.id,
    ticketId: row.ticketId,
    author: userRef(row.authorId),
    visibility: row.visibility,
    body: hidden ? null : row.body,
    hidden,
    createdAt: row.createdAt,
    editedAt: row.editedAt,
    editedBy: row.editedById == null ? null : userRef(row.editedById),
    canEdit: !!self && canChangeComment(self, owned(ticket), thread, actor),
  }
}

function detail(row: TicketRow, actor: Actor): TicketDetail {
  const staff = isStaff(actor.role)
  return {
    ...summary(row),
    description: row.description,
    image: null,
    comments: comments
      .filter((c) => c.ticketId === row.id && (staff || c.visibility === 'PUBLIC'))
      .sort((a, b) => a.id - b.id)
      .map((c) => presentComment(c, row, actor)),
  }
}

// not yours and not found give the same answer
function visibleTicket(id: number, actor: Actor): TicketRow {
  const ticket = tickets.find((item) => item.id === id)
  if (!ticket || !canSeeTicket(owned(ticket), actor)) throw new TicketError('Ticket not found.')
  return ticket
}

function requireStaff(actor: Actor) {
  if (!isStaff(actor.role)) throw new TicketError('Only agents and admins can do this.')
}

function activeCategory(id: number | null): number {
  const node = categoryNodes.find((item) => item.id === id)
  if (id == null || !node || !node.active) throw new TicketError('Choose an available category.')
  return id
}

// request bodies, as in docs/api-contract.md
export interface NewTicketInput {
  title: string
  description: string
  priority: TicketPriority
  categoryId: number | null
  area: string
  tagIds: number[]
}

export type TicketEditInput = Omit<NewTicketInput, 'priority'>

export interface TicketWorkInput {
  assigneeId: number | null
  status: TicketStatus
}

export function fetchTickets(actor: Actor): Promise<TicketSummary[]> {
  return delay(tickets.filter((ticket) => canSeeTicket(owned(ticket), actor)).map(summary))
}

export function fetchTicket(id: number, actor: Actor): Promise<TicketDetail | null> {
  const ticket = tickets.find((item) => item.id === id)
  return delay(ticket && canSeeTicket(owned(ticket), actor) ? detail(ticket, actor) : null)
}

export async function createTicket(input: NewTicketInput, actor: Actor): Promise<TicketDetail> {
  const stamp = now()
  const ticket: TicketRow = {
    id: Math.max(0, ...tickets.map((t) => t.id)) + 1,
    title: input.title,
    description: input.description,
    priority: input.priority,
    status: 'OPEN',
    categoryId: activeCategory(input.categoryId),
    tagIds: [...new Set(input.tagIds)],
    area: input.area || null,
    requesterId: actor.id,
    assigneeId: null,
    createdAt: stamp,
    updatedAt: stamp,
  }
  tickets.push(ticket)
  saveTickets()
  return delay(detail(ticket, actor))
}

export async function updateTicket(
  id: number,
  input: TicketEditInput,
  actor: Actor,
): Promise<TicketDetail> {
  const ticket = visibleTicket(id, actor)
  if (!canEditTicket(owned(ticket), actor))
    throw new TicketError('Only open tickets can be edited.')
  ticket.title = input.title
  ticket.description = input.description
  // a category already on the ticket may stay even if it is now inactive
  ticket.categoryId =
    input.categoryId === ticket.categoryId ? ticket.categoryId : activeCategory(input.categoryId)
  ticket.tagIds = [...new Set(input.tagIds)]
  ticket.area = input.area || null
  ticket.updatedAt = now()
  saveTickets()
  return delay(detail(ticket, actor))
}

// assign, status, or both. assigning an OPEN ticket makes it IN_PROGRESS
export async function updateTicketWork(
  id: number,
  input: TicketWorkInput,
  actor: Actor,
): Promise<TicketDetail> {
  requireStaff(actor)
  const ticket = visibleTicket(id, actor)
  if (!TICKET_STATUSES.includes(input.status)) throw new TicketError('Unknown status.')

  if (input.assigneeId != null) {
    const assignee = listUsers().find((user) => user.id === input.assigneeId)
    if (!assignee || !isStaff(assignee.role)) {
      throw new TicketError('The assignee must be an agent or admin.')
    }
  }

  const newlyAssigned = input.assigneeId != null && input.assigneeId !== ticket.assigneeId
  let status = input.status
  if (newlyAssigned && ticket.status === 'OPEN' && status === 'OPEN') status = 'IN_PROGRESS'

  ticket.assigneeId = input.assigneeId
  ticket.status = status
  ticket.updatedAt = now()
  saveTickets()
  return delay(detail(ticket, actor))
}

// tickets still assigned to someone and not CLOSED: an agent with any cannot become a requester
export function openAssignmentCount(userId: number): number {
  return tickets.filter((ticket) => ticket.assigneeId === userId && ticket.status !== 'CLOSED')
    .length
}

export function listAssignees(): UserRef[] {
  return listUsers()
    .filter((user) => isStaff(user.role))
    .map((user) => userRef(user.id))
}

export async function addComment(
  ticketId: number,
  body: string,
  visibility: CommentVisibility,
  actor: Actor,
): Promise<Comment> {
  const ticket = visibleTicket(ticketId, actor)
  if (!canComment(owned(ticket), actor)) throw new TicketError('This ticket is closed.')
  const text = body.trim()
  if (!text) throw new TicketError('Write a comment first.')
  if (visibility === 'INTERNAL') requireStaff(actor)
  const comment: CommentRow = {
    id: Math.max(0, ...comments.map((c) => c.id)) + 1,
    ticketId,
    authorId: actor.id,
    visibility,
    body: text,
    createdAt: now(),
    editedAt: null,
    editedById: null,
    hiddenAt: null,
    hiddenById: null,
  }
  comments.push(comment)
  saveComments()
  return delay(presentComment(comment, ticket, actor))
}

function changeableComment(commentId: number, actor: Actor): [CommentRow, TicketRow] {
  const comment = comments.find((c) => c.id === commentId)
  if (!comment) throw new TicketError('Comment not found.')
  const ticket = visibleTicket(comment.ticketId, actor)
  if (comment.visibility === 'INTERNAL' && !isStaff(actor.role)) {
    throw new TicketError('Comment not found.')
  }
  if (!presentComment(comment, ticket, actor).canEdit) {
    throw new TicketError('This comment can no longer be changed.')
  }
  return [comment, ticket]
}

export async function editComment(commentId: number, body: string, actor: Actor): Promise<Comment> {
  const [comment, ticket] = changeableComment(commentId, actor)
  const text = body.trim()
  if (!text) throw new TicketError('A comment cannot be empty.')
  comment.body = text
  comment.editedAt = now()
  comment.editedById = actor.id
  saveComments()
  return delay(presentComment(comment, ticket, actor))
}

// DELETE /comments/:id answers 204: the text stays in storage (the activity log keeps it in
// the real API) but is never returned again
export async function hideComment(commentId: number, actor: Actor): Promise<void> {
  const [comment] = changeableComment(commentId, actor)
  comment.hiddenAt = now()
  comment.hiddenById = actor.id
  saveComments()
  await delay(undefined)
}
