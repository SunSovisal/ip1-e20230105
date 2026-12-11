import {
  canChangeComment,
  canComment,
  canEditTicket,
  type OwnedTicket,
  type ThreadComment,
} from '@/lib/permissions'
import {
  addComment,
  editComment,
  fetchTicket,
  fetchTickets,
  hideComment,
  updateTicket,
  updateTicketWork,
} from '@/services/ticket'
import type { Comment } from '@/types/comment'
import type { User } from '@/types/user'
import { describe, expect, it } from 'vitest'

const user = (id: number, name: string, role: User['role']): User => ({
  id,
  name,
  email: `${id}@x.test`,
  role,
  mustChangePassword: false,
})
const requester = user(1, 'Sun Sovann', 'REQUESTER')
const stranger = user(99, 'Someone', 'REQUESTER')
const agent = user(2, 'Sun Sovisal', 'AGENT')

const ticket = (status: OwnedTicket['status']): OwnedTicket => ({ status, requesterId: 1 })

const note = (
  id: number,
  authorId: number,
  role: User['role'],
  visibility: ThreadComment['visibility'] = 'PUBLIC',
): ThreadComment => ({ id, ticketId: 1, authorId, authorRole: role, visibility, hidden: false })

// the comments of ticket 1 as the given user receives them
async function thread(id: number, who: User): Promise<Comment[]> {
  return (await fetchTicket(id, who))?.comments ?? []
}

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

  it('also locks it after an internal note, which the requester cannot see', () => {
    const mine = note(1, 1, 'REQUESTER')
    const internal = note(2, 2, 'AGENT', 'INTERNAL')
    expect(canChangeComment(mine, ticket('OPEN'), [mine, internal], requester)).toBe(false)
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
      categoryId: 7,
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
    expect(saved.assignee?.name).toBe('Sun Sovisal')
    await expect(
      updateTicketWork(4, { assigneeId: null, status: 'CLOSED' }, requester),
    ).rejects.toThrow('Only agents and admins can do this.')
  })

  it('refuses a requester comment on a closed ticket, but not a staff one', async () => {
    await expect(addComment(5, 'still broken', 'PUBLIC', requester)).rejects.toThrow(
      'This ticket is closed.',
    )
    expect((await addComment(5, 'closing note', 'PUBLIC', agent)).body).toBe('closing note')
  })

  it('never sends internal notes or hidden text to a requester', async () => {
    const internal = await addComment(1, 'staff only', 'INTERNAL', agent)
    await expect(addComment(1, 'sneaky', 'INTERNAL', requester)).rejects.toThrow(
      'Only agents and admins can do this.',
    )
    expect((await thread(1, requester)).some((c) => c.id === internal.id)).toBe(false)
    expect((await thread(1, agent)).some((c) => c.id === internal.id)).toBe(true)

    const mine = await addComment(1, 'first try', 'PUBLIC', requester)
    expect(mine.canEdit).toBe(true)
    expect((await editComment(mine.id, 'second try', requester)).body).toBe('second try')
    await hideComment(mine.id, requester)
    const shown = (await thread(1, requester)).find((c) => c.id === mine.id)
    expect(shown?.hidden).toBe(true)
    expect(shown?.body).toBeNull()
  })
})
