import type { Ticket, TicketPriority } from '@/types/ticket'

export interface TicketDraft {
  title: string
  description: string
  priority: TicketPriority
  categoryPath: string
  area: string
  tagIds: number[]
}

export type TicketField = 'title' | 'description' | 'categoryPath' | 'area' | 'image'

export type TicketErrors = Partial<Record<TicketField, string>>

export const emptyTicketDraft = (): TicketDraft => ({
  title: '',
  description: '',
  priority: 'MEDIUM',
  categoryPath: '',
  area: '',
  tagIds: [],
})

export function draftFromTicket(ticket: Ticket): TicketDraft {
  return {
    title: ticket.title,
    description: ticket.description,
    priority: ticket.priority,
    categoryPath: ticket.categoryPath,
    area: ticket.area ?? '',
    tagIds: [...ticket.tagIds],
  }
}

export function validateTicketDraft(draft: TicketDraft): TicketErrors {
  const errors: TicketErrors = {}
  const title = draft.title.trim()
  const area = draft.area.trim()
  if (title.length < 3 || title.length > 120) errors.title = 'Title must be 3 to 120 characters.'
  if (draft.description.trim().length < 10) {
    errors.description = 'Description must be at least 10 characters.'
  }
  if (!draft.categoryPath) errors.categoryPath = 'Choose a category.'
  if (area && (area.length < 2 || area.length > 80))
    errors.area = 'Area must be 2 to 80 characters.'
  return errors
}

export function cleanDraft(draft: TicketDraft): TicketDraft {
  return {
    ...draft,
    title: draft.title.trim(),
    description: draft.description.trim(),
    area: draft.area.trim(),
    tagIds: [...draft.tagIds],
  }
}
