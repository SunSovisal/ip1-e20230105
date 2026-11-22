import type { Role } from './user'

export type CommentVisibility = 'PUBLIC' | 'INTERNAL'

export interface Comment {
  id: number
  ticketId: number
  authorId: number
  authorName: string
  authorRole: Role
  visibility: CommentVisibility
  // empty when hidden, the service never sends hidden text
  body: string
  createdAt: string
  editedAt?: string
  editedByName?: string
  hidden?: boolean
}
