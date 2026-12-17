import bcrypt from 'bcryptjs';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import * as seed from './seed-data.js';

// Empties every table and loads the seed rows. Used by `npx prisma db seed` and by the e2e tests,
// so both always start from the same data.
export async function loadSeed(prisma: PrismaClient): Promise<void> {
  // first password = the student id (the part of the email before @), stored only as a hash.
  // Hashing is slow and needs no database, so it runs before the transaction opens.
  const users = await Promise.all(
    seed.users.map(async (user) => ({
      ...user,
      passwordHash: await bcrypt.hash(user.email.split('@')[0]!, 10),
      mustChangePassword: true,
    })),
  );

  // One transaction: if any step fails, the TRUNCATE is rolled back too, so the database
  // keeps its old rows instead of ending up half loaded. The steps run one after another
  // (no Promise.all) because a transaction uses a single connection.
  await prisma.$transaction(async (tx) => {
    // RESTART IDENTITY puts every id counter back to 1
    await tx.$executeRawUnsafe(
      'TRUNCATE "ActivityLog", "Comment", "TicketTag", "Ticket", "Tag", "Category", "User" RESTART IDENTITY CASCADE',
    );

    await tx.user.createMany({ data: users });
    await tx.category.createMany({ data: seed.categories });
    await tx.tag.createMany({ data: seed.tags });
    await tx.ticket.createMany({
      data: seed.tickets.map((ticket) => ({
        ...ticket,
        createdAt: new Date(ticket.createdAt),
        updatedAt: new Date(ticket.updatedAt),
      })),
    });
    await tx.ticketTag.createMany({ data: seed.ticketTags });
    await tx.comment.createMany({
      data: seed.comments.map((comment) => ({
        ...comment,
        createdAt: new Date(comment.createdAt),
      })),
    });

    // the rows above were given their ids, so move each counter past the highest id
    for (const table of ['User', 'Category', 'Tag', 'Ticket', 'Comment']) {
      await tx.$executeRawUnsafe(
        `SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), (SELECT MAX(id) FROM "${table}"))`,
      );
    }
  });
}
