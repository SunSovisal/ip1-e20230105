# Decisions

One line per real design choice. Add a line when the choice changes the code or the spec, not when it is only a preference.

- 2026-10-26: Helpdesk tickets as the domain: clear requester / agent / admin split and a main entity (Ticket) with comments and assignment.
- 2026-10-26: Three roles (REQUESTER, AGENT, ADMIN) instead of two: admin is agent plus permanent ticket delete, matching the course “at least 2 roles” rule without inventing a fourth role.
- 2026-10-28: Seeded login is `{studentId}@gmail.com` with the student id as the first password; `mustChangePassword` blocks the rest of the app until `POST /auth/change-password` succeeds. Register stays for visitors who pick their own password.
- 2026-10-28: Wireframes live as Excalidraw (and an HTML preview) in `docs/wireframes/`, not only as Figma: editable in the repo, no account required for the teacher to open the source.
- 2026-10-28: No separate admin layout. Agent and admin share the inbox shell; admin-only actions (permanent delete) appear on the same ticket screen.
- 2026-10-29: Optional `area` on a ticket (for example J609) as a place label, separate from the category tree and the tag tree.
- 2026-10-29: Props down, events up for screen components. The view owns the list; cards and tables only receive props and emit events (`docs/components.md`).
- 2026-10-30: First static screen uses mock tickets in `src/mock/` and a typed `Ticket` in `src/types/`. No API and no Pinia store yet; M1 adds routes, Pinia, and a mock service layer.
- 2026-10-31: Follow the new milestone guideline (M0–M5): `PROPOSAL.md` + `MILESTONES.md` instead of `AI_LOG.md` / `CHECK.md`. Folder names and every checklist item are not mandatory.
- 2026-10-31: Stretch feature is search, filter and pagination on ticket lists. Activity log and ticket image stay nice-to-have for the proposal MVP split.
- 2026-11-12: Compact New ticket form so it fits without scrolling: Priority, Category and Area share one row, tags are chips, the description hint is a placeholder, and the screenshot picker moved into the action row.
- 2026-11-12: Category and tags on the ticket form use one searchable `CatalogPicker` instead of a native select, checkboxes or chips: the form stays the same height as the trees grow, and the dropdown matches the theme instead of the OS menu. Tags use `multiple` (removable pills); category uses `leaf-only` (parent nodes are headings, as the select only offered leaf categories).
- 2026-11-12: Theme follows the school (ITC) logo: primary `#0c4da2` sampled from `src/assets/logo.png`, cool greys and a deep navy top bar replace the teal and warm greys. The logo replaces the "H" mark in the top bar and on Sign in / Register, and is the favicon.
- 2026-11-16: A requester cannot comment on a CLOSED ticket; staff still can. The spec (FR-11) sets no status rule. RESOLVED stays open to requester replies because a requester cannot reopen a ticket (FR-19), so a reply is their only way to say the fix did not work.
- 2026-11-28: A forgotten password is reset by an admin (POST /users/:id/reset-password), not by email: the API generates a random temporary password and shows it to the admin once, because the part of the email before @ is only a student id for seeded accounts. The account email cannot be changed because the app sends no email.
- 2026-11-28: A `role` field in the register body returns 400 (global ValidationPipe with forbidNonWhitelisted) instead of being ignored. FR-01 updated.
- 2026-11-28: Register with an email that already exists returns 409.
- 2026-11-28: Category and tag sibling names are unique, case-insensitive (409).
- 2026-11-28: Two ticket list endpoints: GET /tickets/mine for anyone, GET /tickets for staff only (FR-15).
- 2026-11-28: Hiding a comment is DELETE /comments/:id (soft delete, 204); a hidden comment is returned with body null and hidden true.
- 2026-11-28: Register does not sign in: it returns the new user without a token, and the sign-in page opens with the email filled in.
- 2026-11-28: Passwords are 8 to 72 characters (72 is the bcrypt limit).
- 2026-11-28: Category and tag nodes cannot be moved: parentId is set only on create, so no loop check is needed (FR-28).
- 2026-11-28: Any agent or admin comment, public or internal, ends the author's edit window; each comment carries canEdit for the caller.
- 2026-11-28: Ticket lists are sorted newest first.
- 2026-11-28: An admin can switch a user between REQUESTER and AGENT (PATCH /users/:id/role); admins come only from the seed, nobody changes their own role, and an agent with assigned tickets that are not closed stays an agent (FR-52).
- 2026-12-07: The backend lives in `api/` (the handout's `npx @nestjs/cli new api`). The CLI now makes a NestJS 12 project: ESM (relative imports end in `.js`) and Vitest instead of Jest. The Nest Observe telemetry module it adds was removed.
- 2026-12-07: The first Tickets module keeps its rows in an in-memory `DataStore` with the same columns as `docs/erd.dbml`, so moving to Prisma changes where rows live, not the service rules.
- 2026-12-07: Until login exists (M3), the caller is given by an `X-User-Id` header read by a temporary guard. Routes return 401 without it, and the role and ownership rules can be tested now. M3 swaps the guard for JWT; `@CurrentUser()` stays.
- 2026-12-07: The API seed has a second requester (id 4), so "someone else's ticket returns 404" can be tested.
