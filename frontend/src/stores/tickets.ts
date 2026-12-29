import { emptyTicketFilters, TICKET_PAGE_SIZE, type TicketFilterValue } from '@/lib/ticketList'
import { ApiError } from '@/services/http'
import { fetchTickets, TICKET_STATUSES, type TicketScope } from '@/services/ticket'
import type { TicketStatus, TicketSummary } from '@/types/ticket'
import { defineStore } from 'pinia'
import { ref } from 'vue'

export interface BoardColumn {
  status: TicketStatus
  tickets: TicketSummary[]
  total: number
}

interface ListState {
  filters: TicketFilterValue
  page: number
}

const newLists = (): Record<TicketScope, ListState> => ({
  mine: { filters: emptyTicketFilters(), page: 1 },
  all: { filters: emptyTicketFilters(), page: 1 },
})

const BOARD_COLUMN_SIZE = 50 // the most the API gives per page

export const useTicketStore = defineStore('tickets', () => {
  const tickets = ref<TicketSummary[]>([])
  const total = ref(0)
  const pageCount = ref(1)
  const loading = ref(false)
  const error = ref('')
  let latest = 0

  const lists = ref(newLists())

  const columns = ref<BoardColumn[]>([])
  const boardError = ref('')

  function clear() {
    tickets.value = []
    total.value = 0
    pageCount.value = 1
    columns.value = []
  }

  // the next user of this browser starts without them
  function forgetLists() {
    lists.value = newLists()
  }

  async function loadTickets(scope: TicketScope, filters: TicketFilterValue, page: number) {
    // answers can come back out of order, only the newest request counts
    const request = ++latest
    loading.value = true
    error.value = ''
    try {
      const result = await fetchTickets(scope, filters, page, TICKET_PAGE_SIZE)
      if (request !== latest) return
      tickets.value = result.data
      total.value = result.meta.total
      pageCount.value = Math.max(1, result.meta.totalPages)
    } catch (err) {
      if (request !== latest) return
      error.value = err instanceof ApiError ? err.message : 'Could not load tickets.'
    } finally {
      if (request === latest) loading.value = false
    }
  }

  async function loadBoard() {
    boardError.value = ''
    try {
      columns.value = await Promise.all(
        TICKET_STATUSES.map(async (status) => {
          const { data, meta } = await fetchTickets('all', { status }, 1, BOARD_COLUMN_SIZE)
          return { status, tickets: data, total: meta.total }
        }),
      )
    } catch (err) {
      boardError.value = err instanceof ApiError ? err.message : 'Could not load the board.'
    }
  }

  return {
    tickets,
    total,
    pageCount,
    loading,
    error,
    lists,
    columns,
    boardError,
    clear,
    forgetLists,
    loadTickets,
    loadBoard,
  }
})
