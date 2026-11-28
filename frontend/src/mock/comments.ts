import type { CommentVisibility } from '@/types/comment'

// One row of the Comment table (docs/erd.dbml). The service turns rows into the API shape.
export interface CommentRow {
  id: number
  ticketId: number
  authorId: number
  visibility: CommentVisibility
  body: string // kept even when hidden, like the database; never sent once hidden
  createdAt: string
  editedAt: string | null
  editedById: number | null
  hiddenAt: string | null
  hiddenById: number | null
}

export const comments: CommentRow[] = [
  {
    id: 1,
    ticketId: 1,
    authorId: 1,
    visibility: 'PUBLIC',
    body: 'It worked yesterday. This morning the screen stays black.',
    createdAt: '2026-10-28T02:10:00.000Z',
    editedAt: null,
    editedById: null,
    hiddenAt: null,
    hiddenById: null,
  },
  {
    id: 2,
    ticketId: 1,
    authorId: 2,
    visibility: 'PUBLIC',
    body: 'Please try another power cable and reply with what the screen does.',
    createdAt: '2026-10-28T03:02:00.000Z',
    editedAt: null,
    editedById: null,
    hiddenAt: null,
    hiddenById: null,
  },
  {
    id: 3,
    ticketId: 1,
    authorId: 2,
    visibility: 'INTERNAL',
    body: 'Same model as the two PCs we replaced in J608. Probably the PSU.',
    createdAt: '2026-10-28T03:05:00.000Z',
    editedAt: null,
    editedById: null,
    hiddenAt: null,
    hiddenById: null,
  },
  {
    id: 4,
    ticketId: 2,
    authorId: 1,
    visibility: 'PUBLIC',
    body: 'Connecting in Building J, 6th floor works.',
    createdAt: '2026-10-27T07:20:00.000Z',
    editedAt: null,
    editedById: null,
    hiddenAt: null,
    hiddenById: null,
  },
  {
    id: 5,
    ticketId: 3,
    authorId: 2,
    visibility: 'PUBLIC',
    body: 'I have reset your password. Sign in with the default password, then change it.',
    createdAt: '2026-10-27T07:20:00.000Z',
    editedAt: null,
    editedById: null,
    hiddenAt: null,
    hiddenById: null,
  },
]
