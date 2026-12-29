import { canComment, canEditTicket, type OwnedTicket } from '@/lib/permissions'
import { draftFromTicket } from '@/lib/ticketForm'
import { fetchTicket, updateTicket } from '@/services/ticket'
import TicketDetailView from '@/views/TicketDetailView.vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { fakeApi, person, signedInAs, ticket } from './fakeApi'

const requester = person('REQUESTER')
const stranger = person('REQUESTER', { id: 99 })
const agent = person('AGENT', { id: 2, name: 'Sun Sovisal' })

const owned = (status: OwnedTicket['status']): OwnedTicket => ({ status, requesterId: 1 })

const lists = { 'GET /categories': { body: [] }, 'GET /tags': { body: [] } }

async function openTicket() {
  const view = mount(TicketDetailView, {
    props: { id: '1' },
    global: { plugins: [createPinia()], stubs: { RouterLink: true } },
  })
  await flushPromises()
  return view
}

beforeEach(() => localStorage.clear())

describe('permission helpers', () => {
  it('lets the owner edit only an open ticket, and staff edit any', () => {
    expect(canEditTicket(owned('OPEN'), requester)).toBe(true)
    expect(canEditTicket(owned('IN_PROGRESS'), requester)).toBe(false)
    expect(canEditTicket(owned('OPEN'), stranger)).toBe(false)
    expect(canEditTicket(owned('CLOSED'), agent)).toBe(true)
  })

  it('stops a requester commenting once the ticket is closed', () => {
    expect(canComment(owned('RESOLVED'), requester)).toBe(true)
    expect(canComment(owned('CLOSED'), requester)).toBe(false)
    expect(canComment(owned('CLOSED'), agent)).toBe(true)
    expect(canComment(owned('OPEN'), stranger)).toBe(false)
  })
})

describe('ticket service', () => {
  it('reads 404 and a wrong id as no ticket, but not a server error', async () => {
    fakeApi({ 'GET /tickets/1': { status: 404 }, 'GET /tickets/2': { status: 500 } })
    expect(await fetchTicket(1)).toBeNull()
    expect(await fetchTicket(Number('abc'))).toBeNull()
    await expect(fetchTicket(2)).rejects.toThrow('Something went wrong')
  })

  it('leaves priority out of an edit, the API refuses it', async () => {
    const calls = fakeApi({ 'PATCH /tickets/1': { body: ticket() } })
    await updateTicket(1, draftFromTicket(ticket()))
    expect(Object.keys(calls[0]?.body as object).sort()).toEqual([
      'area',
      'categoryId',
      'description',
      'tagIds',
      'title',
    ])
  })
})

describe('ticket page', () => {
  it('sends only the assignee, so the API moves the ticket to in progress', async () => {
    signedInAs(agent)
    const calls = fakeApi({
      ...lists,
      'GET /users': { body: [agent] },
      'GET /tickets/1': { body: ticket() },
      'PATCH /tickets/1': { body: ticket({ assignee: agent, status: 'IN_PROGRESS' }) },
    })
    const view = await openTicket()
    await view.find('#assignee').setValue(2)
    await view.find('.work').trigger('submit')
    await flushPromises()
    expect(calls.find((call) => call.route === 'PATCH /tickets/1')?.body).toEqual({ assigneeId: 2 })
    expect((view.find('#status').element as HTMLSelectElement).value).toBe('IN_PROGRESS')
  })

  it('shows a requester no staff controls and never asks for the user list', async () => {
    signedInAs(requester)
    const calls = fakeApi({ ...lists, 'GET /tickets/1': { body: ticket({ status: 'CLOSED' }) } })
    const view = await openTicket()
    expect(view.find('#assignee').exists()).toBe(false)
    expect(view.text()).toContain('This ticket is closed.')
    expect(calls.some((call) => call.route === 'GET /users')).toBe(false)
  })

  it('keeps the comment text and shows the reason when the API refuses it', async () => {
    signedInAs(requester)
    fakeApi({
      ...lists,
      'GET /tickets/1': { body: ticket() },
      'POST /tickets/1/comments': { status: 400, body: { message: 'This ticket is closed.' } },
    })
    const view = await openTicket()
    await view.find('#new-comment').setValue('still broken')
    await view.find('.composer').trigger('submit')
    await flushPromises()
    expect(view.text()).toContain('This ticket is closed.')
    expect((view.find('#new-comment').element as HTMLTextAreaElement).value).toBe('still broken')
  })
})
