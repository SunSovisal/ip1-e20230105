import type { TicketPriority, TicketStatus } from '@/types/ticket'

export const TICKET_PAGE_SIZE = 5

export interface TicketFilterValue {
  query: string
  status: TicketStatus | ''
  priority: TicketPriority | ''
  categoryId: number | null
  area: string
  tagId: number | null
}

export const emptyTicketFilters = (): TicketFilterValue => ({
  query: '',
  status: '',
  priority: '',
  categoryId: null,
  area: '',
  tagId: null,
})
