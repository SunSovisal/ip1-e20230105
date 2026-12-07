import bcrypt from 'bcryptjs';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import * as seed from './seed-data.js';

// Empties every table and loads the seed rows. Used by `npx prisma db seed` and by the e2e tests,
// so both always start from the same data.
export async function loadSeed(prisma: PrismaClient): Promise<void> {
  // RESTART IDENTITY puts every id counter back to 1
  await prisma.$executeRawUnsafe(
    'TRUNCATE "ActivityLog", "Comment", "TicketTag", "Ticket", "Tag", "Category", "User" RESTART IDENTITY CASCADE',
  );

  // first password = the student id (the part of the email before @), stored only as a hash
  await prisma.user.createMany({
    data: await Promise.all(
      seed.users.map(async (user) => ({
        ...user,
        passwordHash: await bcrypt.hash(user.email.split('@')[0]!, 10),
        mustChangePassword: true,
      })),
    ),
  });
  await prisma.category.createMany({ data: seed.categories });
  await prisma.tag.createMany({ data: seed.tags });
  await prisma.ticket.createMany({
    data: seed.tickets.map((ticket) => ({
      ...ticket,
      createdAt: new Date(ticket.createdAt),
      updatedAt: new Date(ticket.updatedAt),
    })),
  });
  await prisma.ticketTag.createMany({ data: seed.ticketTags });
  await prisma.comment.createMany({
    data: seed.comments.map((comment) => ({
      ...comment,
      createdAt: new Date(comment.createdAt),
    })),
  });

  // the rows above were given their ids, so move each counter past the highest id
  for (const table of ['User', 'Category', 'Tag', 'Ticket', 'Comment']) {
    await prisma.$executeRawUnsafe(
      `SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), (SELECT MAX(id) FROM "${table}"))`,
    );
  }
}
