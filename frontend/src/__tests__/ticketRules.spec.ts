import { canChangeComment, canComment, canEditTicket } from '@/lib/permissions'
import {
  addComment,
  editComment,
  fetchComments,
  fetchTicket,
  fetchTickets,
  hideComment,
  updateTicket,
  updateTicketWork,
} from '@/services/ticket'
import type { Comment } from '@/types/comment'
import type { Ticket } from '@/types/ticket'
import type { User } from '@/types/user'
import { describe, expect, it } from 'vitest'

const requester: User = { id: 1, name: 'Sun Sovann', email: 'r@x.test', role: 'REQUESTER' }
const stranger: User = { id: 99, name: 'Someone', email: 's@x.test', role: 'REQUESTER' }
const agent: User = { id: 2, name: 'Sun Sovisal', email: 'a@x.test', role: 'AGENT' }

const ticket = (status: Ticket['status']): Ticket => ({
  id: 1,
  title: 'T',
  status,
  priority: 'LOW',
  categoryId: 1,
  categoryPath: 'A',
  tagIds: [],
  description: 'D',
  requesterId: 1,
  assigneeId: null,
  assigneeName: null,
})

const note = (
  id: number,
  authorId: number,
  role: User['role'],
  visibility: Comment['visibility'] = 'PUBLIC',
): Comment => ({
  id,
  ticketId: 1,
  authorId,
  authorName: 'x',
  authorRole: role,
  visibility,
  body: 'text',
  createdAt: 'now',
})

describe('permission helpers', () => {
  it('lets the owner edit only an open ticket, and staff edit any', () => {
    expect(canEditTicket(ticket('OPEN'), requester)).toBe(true)
    expect(canEditTicket(ticket('IN_PROGRESS'), requester)).toBe(false)
    expect(canEditTicket(ticket('OPEN'), stranger)).toBe(false)
    expect(canEditTicket(ticket('CLOSED'), agent)).toBe(true)
  })

  it('stops a requester commenting once the ticket is closed', () => {
    expect(canComment(ticket('RESOLVED'), requester)).toBe(true)
    expect(canComment(ticket('CLOSED'), requester)).toBe(false)
    expect(canComment(ticket('CLOSED'), agent)).toBe(true)
    expect(canComment(ticket('OPEN'), stranger)).toBe(false)
  })

  it('locks a requester comment once staff reply after it', () => {
    const mine = note(1, 1, 'REQUESTER')
    expect(canChangeComment(mine, ticket('OPEN'), [mine], requester)).toBe(true)
    const reply = note(2, 2, 'AGENT')
    expect(canChangeComment(mine, ticket('OPEN'), [mine, reply], requester)).toBe(false)
    expect(canChangeComment(mine, ticket('IN_PROGRESS'), [mine], requester)).toBe(false)
    expect(canChangeComment(reply, ticket('OPEN'), [mine, reply], requester)).toBe(false)
    expect(canChangeComment(mine, ticket('CLOSED'), [mine, reply], agent)).toBe(true)
  })
})

describe('ticket service', () => {
  it('shows a requester only their own tickets and hides others as not found', async () => {
    expect((await fetchTickets(stranger)).length).toBe(0)
    expect(await fetchTicket(1, stranger)).toBeNull()
    expect((await fetchTickets(agent)).length).toBeGreaterThan(0)
  })

  it('refuses a requester edit on a ticket that is not open', async () => {
    const input = {
      title: 'New title',
      description: 'Long enough text',
      categoryPath: 'Software / Account access',
      area: '',
      tagIds: [],
    }
    await expect(updateTicket(2, input, requester)).rejects.toThrow(
      'Only open tickets can be edited.',
    )
    const saved = await updateTicket(2, input, agent)
    expect(saved.title).toBe('New title')
  })

  it('moves an open ticket to in progress when it is assigned', async () => {
    const saved = await updateTicketWork(4, { assigneeId: 2, status: 'OPEN' }, agent)
    expect(saved.status).toBe('IN_PROGRESS')
    expect(saved.assigneeName).toBe('Sun Sovisal')
    await expect(
      updateTicketWork(4, { assigneeId: null, status: 'CLOSED' }, requester),
    ).rejects.toThrow()
  })

  it('refuses a requester comment on a closed ticket, but not a staff one', async () => {
    await expect(addComment(5, 'still broken', 'PUBLIC', requester)).rejects.toThrow(
      'This ticket is closed.',
    )
    expect((await addComment(5, 'closing note', 'PUBLIC', agent)).body).toBe('closing note')
  })

  it('never sends internal notes or hidden text to a requester', async () => {
    const internal = await addComment(1, 'staff only', 'INTERNAL', agent)
    await expect(addComment(1, 'sneaky', 'INTERNAL', requester)).rejects.toThrow()
    expect((await fetchComments(1, requester)).some((c) => c.id === internal.id)).toBe(false)
    expect((await fetchComments(1, agent)).some((c) => c.id === internal.id)).toBe(true)

    const mine = await addComment(1, 'first try', 'PUBLIC', requester)
    expect((await editComment(mine.id, 'second try', requester)).body).toBe('second try')
    await hideComment(mine.id, requester)
    const shown = (await fetchComments(1, requester)).find((c) => c.id === mine.id)
    expect(shown?.hidden).toBe(true)
    expect(shown?.body).toBe('')
  })
})
