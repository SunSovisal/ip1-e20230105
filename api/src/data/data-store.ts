import { Injectable } from '@nestjs/common';
import type {
  CommentRow,
  TicketRow,
  TicketTagRow,
  TreeNodeRow,
  UserRow,
} from './rows.js';
import * as seed from './seed-data.js';

// The "database" until Prisma arrives (step 4). Each app instance starts from a fresh copy
// of the seed, and nothing is saved when the server stops.
@Injectable()
export class DataStore {
  users: UserRow[] = structuredClone(seed.users);
  categories: TreeNodeRow[] = structuredClone(seed.categories);
  tags: TreeNodeRow[] = structuredClone(seed.tags);
  tickets: TicketRow[] = structuredClone(seed.tickets);
  ticketTags: TicketTagRow[] = structuredClone(seed.ticketTags);
  comments: CommentRow[] = structuredClone(seed.comments);

  nextId(rows: { id: number }[]): number {
    return Math.max(0, ...rows.map((row) => row.id)) + 1;
  }
}
