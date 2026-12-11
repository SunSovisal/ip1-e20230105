import type { Prisma } from '../generated/prisma/client.js';

// What each query loads with a ticket. `include` fetches the related rows in a few
// queries for the whole list, never one query per ticket (no N+1).

export const userRefSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
} satisfies Prisma.UserSelect; // never passwordHash

export const summaryInclude = {
  category: true,
  requester: { select: userRefSelect },
  assignee: { select: userRefSelect },
  tags: { include: { tag: true }, orderBy: { tagId: 'asc' } },
} satisfies Prisma.TicketInclude;

export const detailInclude = {
  ...summaryInclude,
  // the whole thread: the presenter needs every author's role for canEdit,
  // then removes internal notes for a requester
  comments: {
    include: {
      author: { select: userRefSelect },
      editedBy: { select: userRefSelect },
    },
    orderBy: { id: 'asc' },
  },
} satisfies Prisma.TicketInclude;

export type TicketWithSummary = Prisma.TicketGetPayload<{
  include: typeof summaryInclude;
}>;
export type TicketWithDetail = Prisma.TicketGetPayload<{
  include: typeof detailInclude;
}>;
export type CommentWithPeople = TicketWithDetail['comments'][number];
