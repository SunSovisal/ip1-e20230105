# Decisions

One line per real design choice. Add a line when the choice changes the code or the spec, not when it is only a preference.

- 2026-10-26: Helpdesk tickets as the domain: clear requester / agent / admin split and a main entity (Ticket) with comments and assignment.
- 2026-10-26: Three roles (REQUESTER, AGENT, ADMIN) instead of two: admin is agent plus permanent ticket delete, role changes and password resets, matching the course “at least 2 roles” rule without inventing a fourth role.
- 2026-10-28: Seeded login is `{studentId}@gmail.com` with the student id as the first password; `mustChangePassword` blocks the rest of the app until `POST /auth/change-password` succeeds. Register stays for visitors who pick their own password.
- 2026-10-28: Wireframes live as Excalidraw (and an HTML preview) in `docs/wireframes/`, not only as Figma: editable in the repo, no account required for the teacher to open the source.
- 2026-10-28: No separate admin layout. Agent and admin share the inbox shell; admin-only actions (permanent delete) appear on the same ticket screen.
- 2026-10-29: Optional `area` on a ticket (for example J609) as a place label, separate from the category tree and the tag tree.
- 2026-10-29: Props down, events up for screen components. The view owns the list; cards and tables only receive props and emit events (`docs/components.md`).
- 2026-10-31: Follow the new milestone guideline (M0–M5): `PROPOSAL.md` + `MILESTONES.md` instead of `AI_LOG.md` / `CHECK.md`. Folder names and every checklist item are not mandatory.
- 2026-10-31: Stretch feature is search, filter and pagination on ticket lists. Activity log and ticket image stay nice-to-have for the proposal MVP split.
- 2026-11-12: Compact New ticket form so it fits without scrolling: Priority, Category and Area share one row, tags are chips, the description hint is a placeholder, and the screenshot picker moved into the action row.
- 2026-11-12: Category and tags use one searchable `CatalogPicker` instead of native selects, so the form keeps its height as the trees grow and the dropdown matches the theme.
- 2026-11-12: Theme follows the school (ITC) logo: primary `#0c4da2` sampled from `src/assets/logo.png`, cool greys and a deep navy top bar replace the teal and warm greys. The logo replaces the "H" mark in the top bar and on Sign in / Register, and is the favicon.
- 2026-11-16: A requester cannot comment on a CLOSED ticket; staff still can. The spec (FR-11) sets no status rule. RESOLVED stays open to requester replies because a requester cannot reopen a ticket (FR-19), so a reply is their only way to say the fix did not work.
- 2026-11-28: A forgotten password is reset by an admin (POST /users/:id/reset-password), not by email: the API generates a random temporary password and shows it to the admin once, because the part of the email before @ is only a student id for seeded accounts. The account email cannot be changed because the app sends no email.
- 2026-11-28: Register: a `role` field in the body returns 400 (the global ValidationPipe rejects unknown fields; FR-01 updated), an existing email returns 409, passwords are 8 to 72 characters (72 is the bcrypt limit), and register does not sign in: the sign-in page opens with the email filled in.
- 2026-11-28: Category and tag sibling names are unique, case-insensitive (409).
- 2026-11-28: Tickets are private to their requester, because ITC tickets often hold personal details (student ids, screenshots, account problems), and comments follow the ticket. So there are two lists: GET /tickets/mine for anyone and GET /tickets for staff only (FR-15). Staff see every ticket to work the shared queue, and find duplicates (the same broken projector) by filtering on area and category.
- 2026-11-28: Hiding a comment is DELETE /comments/:id (soft delete, 204); a hidden comment is returned with body null and hidden true.
- 2026-11-28: Category and tag nodes cannot be moved: parentId is set only on create, so no loop check is needed (FR-28).
- 2026-11-28: Any agent or admin comment, public or internal, ends the author's edit window; each comment carries canEdit for the caller.
- 2026-11-28: Ticket lists are sorted newest first.
- 2026-11-28: An admin can switch a user between REQUESTER and AGENT (PATCH /users/:id/role); admins come only from the seed, nobody changes their own role, and an agent with assigned tickets that are not closed stays an agent (FR-52).
- 2026-12-07: The backend lives in `api/` (the handout's `npx @nestjs/cli new api`). The CLI now makes a NestJS 12 project: ESM (relative imports end in `.js`) and Vitest instead of Jest. The Nest Observe telemetry module it adds was removed.
- 2026-12-07: Until login exists (M3), the caller is given by an `X-User-Id` header read by a temporary guard. Routes return 401 without it, and the role and ownership rules can be tested now; the seed has a second requester (id 4) for the "someone else's ticket" cases. M3 swaps the guard for JWT; `@CurrentUser()` stays.
- 2026-12-07: PostgreSQL 17 runs in Docker (`docker-compose.yml` at the repository root), with a second database, helpdesk_test, so the e2e tests never touch development data. Prisma 7 connects through the `@prisma/adapter-pg` driver adapter, with one global PrismaService.
- 2026-12-07: User 1-N Ticket, twice: requesterId (required) and assigneeId (optional, set to null if that user is deleted). Two named relations because both point at User.
- 2026-12-07: Category 1-N Ticket with onDelete Restrict: the database refuses to delete a category that still has tickets, which backs up the 400 in the service.
- 2026-12-07: Ticket N-N Tag through the TicketTag join table, whose primary key is the pair (ticketId, tagId), so a tag is on a ticket only once. Deleting a ticket or a tag deletes its links (Cascade).
- 2026-12-07: Ticket 1-N Comment with onDelete Cascade: deleting a ticket deletes its comments. Comment also points at User three times (author, editedBy, hiddenBy).
- 2026-12-07: Category and Tag are trees: parentId points at the same table (a self-relation), null for a root, onDelete Restrict so a node with children cannot be deleted.
- 2026-12-07: ActivityLog.entityId is a plain number, not a relation, so log entries survive a deleted ticket. ActivityLog.userId is a relation, set to null for a failed login.
- 2026-12-11: Comments reuse the ticket rules instead of copying them: TicketsModule exports TicketsService (findVisible, the same 404 for someone else's ticket) and TicketPresenter (canEdit), and CommentsModule imports TicketsModule.
- 2026-12-11: Routes only staff or only an admin may call check the role before looking anything up (403 even for an unknown id), as the M3 roles guard will. Ticket delete follows this too.
- 2026-12-11: Ticket writes don't use `include`; the ticket is read back afterwards, and the list uses Promise.all instead of a transaction. An `include` inside Prisma's write transaction sends queries side by side on one connection, which pg warns about (an error in pg 9).
- 2026-12-13: Writes that must succeed or fail together run in one transaction. Ticket create and update write the ticket and its tag links as one nested write, which Prisma runs as a single transaction, and a single update or delete is already atomic, so neither needs `$transaction`. The seed runs its TRUNCATE and inserts in `prisma.$transaction`, so a failure keeps the old rows. From M4, every change and its activity-log entry share one `$transaction`.
