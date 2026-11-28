import type { UserRef } from './user'

export type CommentVisibility = 'PUBLIC' | 'INTERNAL'

// One comment, as the API returns it inside GET /tickets/:id
export interface Comment {
  id: number
  ticketId: number
  author: UserRef
  visibility: CommentVisibility
  body: string | null // null when hidden: the API never sends hidden text
  hidden: boolean
  createdAt: string // ISO 8601
  editedAt: string | null
  editedBy: UserRef | null
  canEdit: boolean // may the signed-in user edit or hide it right now
}
