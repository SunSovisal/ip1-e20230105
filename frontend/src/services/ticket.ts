import type { TicketDraft } from '@/lib/ticketForm'
import type { TicketFilterValue } from '@/lib/ticketList'
import { ApiError, http } from '@/services/http'
import type { Comment, CommentVisibility } from '@/types/comment'
import type { TicketDetail, TicketPage, TicketStatus } from '@/types/ticket'

export const TICKET_STATUSES: TicketStatus[] = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']

// mine = GET /tickets/mine, all = GET /tickets (staff)
export type TicketScope = 'mine' | 'all'

export interface TicketWorkInput {
  assigneeId?: number | null
  status?: TicketStatus
}

export async function fetchTickets(
  scope: TicketScope,
  filters: Partial<TicketFilterValue>,
  page: number,
  pageSize: number,
): Promise<TicketPage> {
  // axios leaves out undefined, and the API refuses an empty filter
  const params = {
    q: filters.query?.trim() || undefined,
    status: filters.status || undefined,
    priority: filters.priority || undefined,
    categoryId: filters.categoryId ?? undefined,
    tagId: filters.tagId ?? undefined,
    area: filters.area?.trim() || undefined,
    page,
    pageSize,
  }
  const path = scope === 'mine' ? '/tickets/mine' : '/tickets'
  return (await http.get<TicketPage>(path, { params })).data
}

// null = unknown or not yours, the API gives the same 404 for both
export async function fetchTicket(id: number): Promise<TicketDetail | null> {
  if (!Number.isInteger(id)) return null
  try {
    return (await http.get<TicketDetail>(`/tickets/${id}`)).data
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

export async function createTicket(draft: TicketDraft): Promise<TicketDetail> {
  return (await http.post<TicketDetail>('/tickets', draft)).data
}

export async function updateTicket(id: number, draft: TicketDraft): Promise<TicketDetail> {
  // priority is set on create only, the API refuses it here
  const { title, description, categoryId, area, tagIds } = draft
  const body = { title, description, categoryId, area, tagIds }
  return (await http.patch<TicketDetail>(`/tickets/${id}`, body)).data
}

// send only what changed: assigning an OPEN ticket moves it to IN_PROGRESS unless status is sent too
export async function updateTicketWork(id: number, input: TicketWorkInput): Promise<TicketDetail> {
  return (await http.patch<TicketDetail>(`/tickets/${id}`, input)).data
}

export async function addComment(
  ticketId: number,
  body: string,
  visibility: CommentVisibility,
): Promise<Comment> {
  return (await http.post<Comment>(`/tickets/${ticketId}/comments`, { body, visibility })).data
}

export async function editComment(id: number, body: string): Promise<Comment> {
  return (await http.patch<Comment>(`/comments/${id}`, { body })).data
}

export async function hideComment(id: number): Promise<void> {
  await http.delete(`/comments/${id}`)
}
