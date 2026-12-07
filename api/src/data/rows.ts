// The rows the in-memory store keeps. They have the same columns as the tables in
// docs/erd.dbml, so switching to Prisma (step 4) changes where rows live, not their shape.

export const ROLES = ['REQUESTER', 'AGENT', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const TICKET_STATUSES = [
  'OPEN',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const COMMENT_VISIBILITIES = ['PUBLIC', 'INTERNAL'] as const;
export type CommentVisibility = (typeof COMMENT_VISIBILITIES)[number];

export interface UserRow {
  id: number;
  email: string;
  name: string;
  role: Role;
  mustChangePassword: boolean;
  // passwordHash comes with Prisma and auth (M3); it is never returned by the API
}

export interface TreeNodeRow {
  id: number;
  name: string;
  parentId: number | null;
  active: boolean;
}

export interface TicketRow {
  id: number;
  title: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  area: string | null;
  categoryId: number;
  requesterId: number;
  assigneeId: number | null;
  createdAt: Date;
  updatedAt: Date;
}

// the TicketTag join table
export interface TicketTagRow {
  ticketId: number;
  tagId: number;
}

export interface CommentRow {
  id: number;
  ticketId: number;
  authorId: number;
  body: string;
  visibility: CommentVisibility;
  createdAt: Date;
  editedAt: Date | null;
  editedById: number | null;
  hiddenAt: Date | null;
  hiddenById: number | null;
}
