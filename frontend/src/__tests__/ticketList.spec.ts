import { emptyTicketFilters, type TicketFilterValue } from '@/lib/ticketList'
import { fetchTickets } from '@/services/ticket'
import { useTicketStore } from '@/stores/tickets'
import TicketListView from '@/views/TicketListView.vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeApi, pageOf, ticket, type Answer } from './fakeApi'

const lists = {
  'GET /categories': { body: [] },
  'GET /tags': { body: [] },
  'GET /tickets/mine': { body: pageOf([ticket()], 7) },
}

const filters = (patch: Partial<TicketFilterValue>) => ({ ...emptyTicketFilters(), ...patch })

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

afterEach(() => vi.useRealTimers())

describe('ticket list request', () => {
  it('leaves out empty filters, the API refuses them', async () => {
    const calls = fakeApi(lists)
    await fetchTickets('mine', filters({ query: '  ', area: ' ' }), 1, 5)
    expect(calls[0]?.query).toBe('page=1&pageSize=5')
  })

  it('sends every filter under its name in the contract', async () => {
    const calls = fakeApi({ 'GET /tickets': { body: pageOf([]) } })
    const all = filters({
      query: ' wifi ',
      status: 'OPEN',
      priority: 'HIGH',
      categoryId: 1,
      tagId: 2,
      area: 'J609',
    })
    await fetchTickets('all', all, 3, 5)
    expect(calls[0]?.query).toBe(
      'q=wifi&status=OPEN&priority=HIGH&categoryId=1&tagId=2&area=J609&page=3&pageSize=5',
    )
  })
})

describe('ticket list store', () => {
  it('ignores an older answer that arrives after a newer one', async () => {
    const waiting: ((answer: Answer) => void)[] = []
    fakeApi({ 'GET /tickets/mine': () => new Promise((resolve) => waiting.push(resolve)) })
    const store = useTicketStore()
    const first = store.loadTickets('mine', filters({ query: 'a' }), 1)
    const second = store.loadTickets('mine', filters({ query: 'ab' }), 1)
    await vi.waitFor(() => expect(waiting).toHaveLength(2))
    waiting[1]?.({ body: pageOf([ticket({ id: 2 })]) })
    await second
    waiting[0]?.({ body: pageOf([ticket({ id: 1 })]) })
    await first
    expect(store.tickets.map((item) => item.id)).toEqual([2])
    expect(store.loading).toBe(false)
  })
})

describe('My tickets', () => {
  it('shows the last page when the remembered one no longer exists', async () => {
    useTicketStore().lists.mine.page = 2
    const calls = fakeApi({
      ...lists,
      'GET /tickets/mine': ({ query }) => ({
        body: pageOf(query.includes('page=1&') ? [ticket()] : [], 5),
      }),
    })
    const view = mount(TicketListView, { global: { stubs: { RouterLink: true } } })
    await flushPromises()
    expect(calls.filter((call) => call.route === 'GET /tickets/mine')).toHaveLength(2)
    expect(view.text()).toContain('Desktop will not boot')
    expect(view.text()).toContain('Page 1 of 1')
    view.unmount()
  })

  it('asks for the next page, and goes back to page 1 once typing pauses', async () => {
    const calls = fakeApi(lists)
    const view = mount(TicketListView, { global: { stubs: { RouterLink: true } } })
    await flushPromises()
    expect(view.text()).toContain('7 tickets')
    expect(view.text()).toContain('Page 1 of 2')

    const queries = () =>
      calls.filter((call) => call.route === 'GET /tickets/mine').map((call) => call.query)
    await view.findAll('.pager button')[1]?.trigger('click')
    await flushPromises()
    expect(queries()).toEqual(['page=1&pageSize=5', 'page=2&pageSize=5'])

    vi.useFakeTimers()
    await view.find('#ticket-search').setValue('w')
    await view.find('#ticket-search').setValue('wi')
    await vi.runAllTimersAsync()
    expect(queries().slice(2)).toEqual(['q=wi&page=1&pageSize=5'])
    view.unmount()
  })
})
