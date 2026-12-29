import type { TicketFilterValue } from '@/lib/ticketList'
import type { TicketScope } from '@/services/ticket'
import { useTicketStore } from '@/stores/tickets'
import { computed, onBeforeUnmount, onMounted } from 'vue'

const TYPING_PAUSE = 300

// filters and page of one list screen, the API does the filtering
export function useTicketPages(scope: TicketScope) {
  const store = useTicketStore()
  // in the store, so they are the same after opening a ticket and coming back
  const list = computed(() => store.lists[scope])
  const filters = computed(() => list.value.filters)
  const page = computed(() => list.value.page)
  let timer: ReturnType<typeof setTimeout> | undefined

  async function load() {
    clearTimeout(timer)
    await store.loadTickets(scope, filters.value, page.value)
    // the page is gone, e.g. its last ticket was closed: show the last one there is
    if (!store.error && page.value > store.pageCount) {
      list.value.page = store.pageCount
      await store.loadTickets(scope, filters.value, page.value)
    }
  }

  function onFilters(value: TicketFilterValue) {
    const typing = value.query !== filters.value.query || value.area !== filters.value.area
    list.value.filters = value
    list.value.page = 1
    clearTimeout(timer)
    // wait for a pause in typing, not one request per letter
    timer = setTimeout(load, typing ? TYPING_PAUSE : 0)
  }

  function onPage(next: number) {
    list.value.page = next
    load()
  }

  onMounted(() => {
    store.clear()
    load()
  })
  onBeforeUnmount(() => clearTimeout(timer))

  return { filters, page, load, onFilters, onPage }
}
