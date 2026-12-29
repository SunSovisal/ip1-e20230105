# Helpdesk API contract

`docs/api-contract.md` · the specification for M2

This file is the contract between `frontend/` and `api/`. Write it before the code: when the code and this file disagree, the code changes (or this file changes first, with a line in `DECISIONS.md`).

Every rule here comes from `docs/SPEC.md`. The FR column points back to it. The data model is in `docs/erd.dbml` (diagram: `docs/erd.png`).

## Conventions

| Topic | Rule |
|---|---|
| Base URL | `http://localhost:3000` in development. All paths below are relative to it. |
| Format | JSON in and out (`Content-Type: application/json`). One exception: `POST /tickets` also accepts `multipart/form-data` so it can carry the optional image. |
| Auth | Every route except `POST /auth/register` and `POST /auth/login` needs `Authorization: Bearer <token>`. Missing, malformed or expired token → **401**. (FR-24) |
| Preset password block | While the caller's `mustChangePassword` is `true`, every protected route returns **403** `"Change your password first."`, except `GET /auth/me` and `POST /auth/change-password`. (FR-50) |
| Ids | Positive integers. A non-numeric id in the path (`/tickets/abc`) → **400** from `ParseIntPipe`. |
| Dates | ISO 8601 strings in UTC, e.g. `"2026-11-22T12:03:00.000Z"`. |
| Unknown body fields | Rejected with **400** (`ValidationPipe` with `whitelist` and `forbidNonWhitelisted`). |
| Hidden data | No response ever contains `passwordHash`, a token other than the login token, or the text of a hidden comment. (FR-05, FR-44) |
| Not yours = not found | A requester asking for, editing or commenting on another requester's ticket gets the same **404** as an unknown id, so the ticket's existence is not revealed. (FR-12) |
| Order of checks | 401 (token) → 403 (preset password) → 400 (body / params shape) → 404 (exists and visible to you) → 403 (role may do this) → 400 (business rule, e.g. ticket not OPEN). A route that only staff or only an admin may call has `@Roles(...)`: the roles guard runs before validation and before any lookup, so a wrong role gets 403 even with a bad body or an unknown id. |

### Error format (all endpoints)

Nest's built-in format. `message` is an **array** for validation errors and a **string** for everything else.

```json
// 400 from ValidationPipe
{ "statusCode": 400, "message": ["title must be longer than or equal to 3 characters"], "error": "Bad Request" }

// 400 from a business rule
{ "statusCode": 400, "message": "Only open tickets can be edited.", "error": "Bad Request" }

// 404
{ "statusCode": 404, "message": "Ticket 42 not found", "error": "Not Found" }
```

The 500 response is always the generic `{ "statusCode": 500, "message": "Internal server error" }`, never a stack trace.

### Page format (all list endpoints)

Query: `page` (integer ≥ 1, default 1) and `pageSize` (integer 1–50, default 10). Out of range → 400. A page past the end → 200 with an empty `data`. (NFR-05)

```json
{
  "data": [ /* items */ ],
  "meta": { "page": 2, "pageSize": 10, "total": 57, "totalPages": 6 }
}
```

`GET /categories`, `GET /tags` and `GET /users` are not paged: they are short lookup lists for pickers.

## Resources

The fields each resource accepts and returns, with their rules. **Server** means the client never sends it: the API sets it. A body that breaks a rule gets 400 with the field message.

### User

| Field | Type | Required | Rules |
|---|---|---|---|
| `id` | int | server | auto-increment |
| `name` | string | yes (register) | trimmed, 2–60 characters |
| `email` | string | yes (register, login) | valid email, unique, stored lower-case |
| `password` | string | yes (register, login) | 8–72 characters. Input only: stored as an argon2 `passwordHash`, never returned |
| `role` | `REQUESTER` \| `AGENT` \| `ADMIN` | server | register always creates `REQUESTER`; a `role` field in the body → 400 |
| `mustChangePassword` | boolean | server | `true` for seeded accounts until `POST /auth/change-password` |
| `createdAt` | ISO date string | server | |

### Ticket

| Field | Type | Required | Rules |
|---|---|---|---|
| `id` | int | server | auto-increment |
| `title` | string | yes | trimmed, 3–120 characters |
| `description` | string | yes | trimmed, at least 10 characters |
| `priority` | `LOW` \| `MEDIUM` \| `HIGH` | yes | exactly one of the three |
| `categoryId` | int | yes | an existing category; when newly chosen it and every ancestor must be active |
| `tagIds` | int[] | no | existing tags; newly added ones must be active; a repeated id is stored once; on update, missing keeps the tags and `[]` clears them |
| `area` | string \| null | no | empty or missing → `null`; otherwise trimmed, 2–80 characters |
| `image` | file | no, create only | multipart field; one file; png, jpg, jpeg or webp; at most 2 MB |
| `status` | `OPEN` \| `IN_PROGRESS` \| `RESOLVED` \| `CLOSED` | server on create (`OPEN`) | update: staff only |
| `assigneeId` | int \| null | no | update: staff only; must be an AGENT or ADMIN; `null` unassigns |
| `requesterId` | int | server | the caller |
| `createdAt`, `updatedAt` | ISO date string | server | |

### Comment

| Field | Type | Required | Rules |
|---|---|---|---|
| `id` | int | server | auto-increment |
| `ticketId` | int | from the path | `/tickets/:id/comments` |
| `body` | string | yes | trimmed, 1–2000 characters; text only, no file |
| `visibility` | `PUBLIC` \| `INTERNAL` | no (default `PUBLIC`) | `INTERNAL` is staff only (a requester → 403) |
| `authorId` | int | server | the caller |
| `createdAt` | ISO date string | server | never changes on edit |
| `editedAt`, `editedById` | date, int \| null | server | set by an edit |
| `hiddenAt`, `hiddenById` | date, int \| null | server | set by a hide; the text is then never returned |

### Category and Tag

The two trees have the same fields and rules, in two separate tables.

| Field | Type | Required | Rules |
|---|---|---|---|
| `id` | int | server | auto-increment |
| `name` | string | yes (create) | trimmed, 2–60 characters; unique among siblings, case-insensitive (409) |
| `parentId` | int \| null | no, **create only** | `null` = root; otherwise an existing node of the same tree; cannot be changed later |
| `active` | boolean | no (update only) | new nodes are active; `false` hides the node from the ticket pickers but keeps it on old tickets |

### ActivityLog (read only)

| Field | Type | Rules |
|---|---|---|
| `id` | int | auto-increment |
| `userId` | int \| null | `null` for a failed login |
| `action` | string | one of the actions listed under Activity log |
| `entityType` | `USER` \| `TICKET` \| `COMMENT` \| `CATEGORY` \| `TAG` | |
| `entityId` | int \| null | plain number, not a foreign key |
| `oldValue`, `newValue` | JSON \| null | never a password, token or `passwordHash` |
| `createdAt` | ISO date string | |

### List query (every paged list)

| Param | Type | Required | Rules |
|---|---|---|---|
| `page` | int | no (default 1) | ≥ 1 |
| `pageSize` | int | no (default 10) | 1–50 |

## Response shapes

These are the objects the endpoints below return. `?` marks a field that can be `null`.

```ts
type Role = 'REQUESTER' | 'AGENT' | 'ADMIN'
type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED'
type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH'
type CommentVisibility = 'PUBLIC' | 'INTERNAL'

// The logged-in user (login, register, me)
interface User { id: number; name: string; email: string; role: Role; mustChangePassword: boolean }

// A person shown inside another object
interface UserRef { id: number; name: string; email: string; role: Role }

interface Category { id: number; name: string; parentId: number | null; active: boolean }
interface CategoryRef extends Category { path: string }   // "Hardware / Laptop" (FR-31)
interface Tag { id: number; name: string; parentId: number | null; active: boolean }

// One row in a list (FR-09, FR-14)
interface TicketSummary {
  id: number
  title: string
  status: TicketStatus
  priority: TicketPriority
  area: string | null
  category: CategoryRef
  tags: Tag[]
  requester: UserRef
  assignee: UserRef | null          // null → UI shows "Unassigned"
  hasImage: boolean
  createdAt: string
  updatedAt: string
}

// The detail page (FR-10)
interface TicketDetail extends TicketSummary {
  description: string
  image: { originalName: string; mimeType: string; url: string } | null   // url = "/tickets/:id/image"
  comments: Comment[]               // oldest first; a requester never receives INTERNAL ones (FR-42)
}

interface Comment {
  id: number
  ticketId: number
  author: UserRef
  visibility: CommentVisibility
  body: string | null               // null when hidden → UI shows "Comment removed" (FR-44)
  hidden: boolean
  createdAt: string                 // never changes on edit (FR-43)
  editedAt: string | null
  editedBy: UserRef | null
  canEdit: boolean                  // may the CALLER edit/hide it right now (see FR-43)
}

interface ActivityLogEntry {
  id: number
  user: UserRef | null              // null for a failed login (FR-47)
  action: ActivityAction            // list at the end of this file
  entityType: 'USER' | 'TICKET' | 'COMMENT' | 'CATEGORY' | 'TAG'
  entityId: number | null
  oldValue: unknown | null          // JSON
  newValue: unknown | null          // JSON
  createdAt: string
}
```

## Endpoints

"Who can call" uses: **public** (no login),  **any** (any logged-in user), **owner** (the ticket's requester), **staff** (AGENT or ADMIN), **admin** (ADMIN only). Every protected row can also return 401, and 403 for the preset password block; those are not repeated in the Errors column. Two global guards in `api/src/auth` enforce this on every route: `JwtAuthGuard` (token, preset password block) and `RolesGuard` (`@Roles` on staff and admin routes).

### Auth

| Method | Path | Who can call | Request body | Success | Errors | FR |
|---|---|---|---|---|---|---|
| POST | /auth/register | public | `{ name, email, password }` | 201 `User` (no token: sign in next) | 400 invalid body or a `role` field, 409 email already registered | FR-01, FR-04, FR-05 |
| POST | /auth/login | public | `{ email, password }` | 200 `{ accessToken, user: User }` | 400 invalid body, 401 `"Wrong email or password."` | FR-02, FR-03, FR-04 |
| GET | /auth/me | any (also while blocked) | – | 200 `User` | – | FR-50 |
| POST | /auth/change-password | any, only while `mustChangePassword` is true | `{ newPassword, confirmPassword }` | 200 `User` (now `mustChangePassword: false`) | 400 missing field, mismatch, or new password equals the student id; 403 `"Password already changed."` | FR-50 |

Body rules:

- `name`: string, 2–60 characters, trimmed.
- `email`: valid email, stored lower-case. Login compares lower-case too.
- `password` / `newPassword`: string, 8–72 characters (72 keeps a huge password from slowing the hashing). Login only refuses an empty or longer one: a short password is simply a wrong one (401).
- `confirmPassword` must equal `newPassword`.
- "The student id" is the part of the seeded email before `@` (`e20230105@gmail.com` → `e20230105`), compared case-insensitively.
- Register always creates a `REQUESTER` with `mustChangePassword: false`. A `role` field in the body → 400. Register does not sign in: the client then calls `POST /auth/login` (decision 6).
- The 401 message is the same for an unknown email and a wrong password, so it does not reveal which emails exist.

Activity log: `USER_REGISTER`, `USER_LOGIN`, `USER_LOGIN_FAILED` (newValue `{ email }`, no user), `USER_PASSWORD_CHANGE` (no old or new value: the passwords are never logged). `USER_PASSWORD_RESET` is written by the admin reset in Users, also without passwords.

### Tickets

| Method | Path | Who can call | Request body / query | Success | Errors | FR |
|---|---|---|---|---|---|---|
| GET | /tickets/mine | any | query: `q, status, priority, categoryId, tagId, area, page, pageSize` | 200 page of `TicketSummary` (only tickets I requested) | 400 bad query | FR-09, FR-32 |
| GET | /tickets | staff | same query as above | 200 page of `TicketSummary` (every ticket) | 400 bad query, 403 requester | FR-14, FR-15, FR-32 |
| GET | /tickets/:id | owner, staff | – | 200 `TicketDetail` | 404 unknown or not yours | FR-10, FR-12, FR-42 |
| GET | /tickets/:id/image | owner, staff | – | 200 image bytes with its `Content-Type` | 404 unknown, not yours, or no image | FR-40 |
| POST | /tickets | any | `{ title, description, priority, categoryId, tagIds?, area? }` + optional file field `image` | 201 `TicketDetail` | 400 invalid body, unknown or inactive category or tag, bad image | FR-06–FR-08, FR-29–FR-31, FR-38, FR-39 |
| PATCH | /tickets/:id | owner (content fields, only while OPEN), staff (all fields, any status) | any of `{ title, description, area, categoryId, tagIds, status, assigneeId }` | 200 `TicketDetail` | 400 invalid body / rule, 403 requester sends `status` or `assigneeId`, 404 unknown or not yours | FR-13, FR-16, FR-17, FR-19, FR-20, FR-30, FR-33 |
| DELETE | /tickets/:id | admin | – | 204 | 403 agent or requester, 404 unknown | FR-45 |

**List query** (`/tickets/mine` and `/tickets`):

| Param | Type | Match |
|---|---|---|
| `q` | string, 1–120 | title contains, case-insensitive |
| `status` | `TicketStatus` | exact |
| `priority` | `TicketPriority` | exact |
| `categoryId` | int | that category **and every category under it** (FR-32) |
| `tagId` | int | tickets that have exactly that tag |
| `area` | string, 1–80 | area contains, case-insensitive |
| `page`, `pageSize` | int | see Page format |

Results are sorted newest first (`createdAt` desc). An unknown `categoryId` or `tagId` returns an empty page, not an error. The inbox board calls `GET /tickets?status=…` once per column.

**Create rules** (FR-06–FR-08, FR-29, FR-30, FR-38):

- `title` 3–120 characters, `description` at least 10, `priority` one of LOW, MEDIUM, HIGH.
- `area` optional. Empty string or missing → `null`; otherwise 2–80 characters after trimming.
- `categoryId` required: an existing **active** category whose ancestors are all active. Otherwise 400 `"Category 7 is not available."`
- `tagIds` optional array of existing **active** tag ids. A repeated id is stored once. An unknown or inactive id → 400 naming the id.
- New ticket: `status: OPEN`, `requesterId` = caller, `assigneeId: null`.
- Image (multipart field `image`): at most one file, png / jpg / jpeg / webp, ≤ 2 MB. A second file, another type or a bigger file → 400 and **no ticket is created**. Saved under a generated name in the gitignored upload folder.
- In multipart, every field arrives as a string: `categoryId` is converted with `@Type(() => Number)`, and `tagIds` is sent as repeated fields (`tagIds=3&tagIds=5`).

**Update rules** (FR-13, FR-16, FR-19, FR-20, FR-30, FR-33):

- Content fields: `title`, `description`, `area` (`null` or `""` clears it), `categoryId`, `tagIds` (missing keeps the tags, `[]` clears them).
- Staff-only fields: `status`, `assigneeId` (`null` unassigns). A requester who sends either → **403**, even on their own ticket.
- A requester editing their own ticket that is not OPEN → 400 `"Only open tickets can be edited."`
- A newly chosen category or tag must be active. One already on the ticket may stay even if it is now inactive.
- `assigneeId` must be an existing AGENT or ADMIN → otherwise 400 `"Assignee must be an agent or admin."`
- Assigning an OPEN ticket moves it to IN_PROGRESS, unless the same request sets `status`.
- Staff may set any status, including reopening a CLOSED or RESOLVED ticket to OPEN or IN_PROGRESS. A value outside the enum → 400.
- An empty body `{}` → 200 with no change and no log entry.

**Delete** (FR-45): removes the ticket, its comments, its tag links and its image file. Activity log rows stay.

**Image in the browser**: an `<img src>` cannot send the `Authorization` header. The frontend fetches `/tickets/:id/image` with the token and shows it through `URL.createObjectURL(blob)`.

Activity log: `TICKET_CREATE`, `TICKET_UPDATE` (content fields; old and new values of the changed fields only), `TICKET_STATUS_CHANGE`, `TICKET_ASSIGN`, `TICKET_REOPEN` (CLOSED or RESOLVED → OPEN or IN_PROGRESS), `TICKET_DELETE`. One PATCH that changes several kinds of fields writes one entry per kind.

### Comments

| Method | Path | Who can call | Request body | Success | Errors | FR |
|---|---|---|---|---|---|---|
| POST | /tickets/:id/comments | owner (PUBLIC only), staff | `{ body, visibility? }` (default PUBLIC) | 201 `Comment` | 400 empty body or the requester's ticket is CLOSED, 403 requester sends INTERNAL, 404 unknown ticket or not yours | FR-11, FR-18, FR-41, FR-42 |
| PATCH | /comments/:id | author (see rule), staff | `{ body }` | 200 `Comment` | 400 empty body, 403 not allowed, 404 unknown or on a ticket you cannot see, 409 comment already removed | FR-43 |
| DELETE | /comments/:id | author (see rule), staff | – | 204 (the comment is **hidden**, not deleted) | 403 not allowed, 404 unknown or on a ticket you cannot see, 409 already removed | FR-44 |

Comments are read through `GET /tickets/:id` (`comments` array). There is no separate list endpoint.

Rules:

- `body`: trimmed, 1–2000 characters. No file field (FR-41).
- **Author rule** (FR-43, FR-44): a requester may edit or hide their own **PUBLIC** comment only while the ticket is OPEN **and** no AGENT or ADMIN comment (public or internal) was created after it. Otherwise 403. A requester can never edit or hide an internal note or someone else's comment (403).
- Staff may edit or hide any comment at any time.
- Edit keeps `createdAt` and sets `editedAt` and `editedById`.
- Hide sets `hiddenAt` and `hiddenById`. The text stays in the database for the log but is never returned: `body: null, hidden: true`.
- `canEdit` in each returned comment is computed for the caller with the rules above, so the UI does not repeat them (a requester cannot see internal notes, so they could not work it out alone).
- A requester commenting on their own CLOSED ticket → 400 `"This ticket is closed."` (DECISIONS 2026-11-16). RESOLVED tickets still accept replies.

Activity log: `COMMENT_CREATE`, `COMMENT_UPDATE` (old and new body), `COMMENT_HIDE` (oldValue is the original text, FR-44).

### Categories and tags

The two trees have the same endpoints and rules. Rows below use categories; replace with `/tags` for tags.

| Method | Path | Who can call | Request body | Success | Errors | FR |
|---|---|---|---|---|---|---|
| GET | /categories | any | – | 200 `Category[]` (every node, active or not) | – | FR-26 |
| POST | /categories | staff | `{ name, parentId? }` | 201 `Category` (active) | 400 invalid name or unknown parent, 403 requester, 409 same name under the same parent | FR-27, FR-28 |
| PATCH | /categories/:id | staff | any of `{ name, active }` | 200 `Category` | 400 invalid name (or a `parentId` field), 403 requester, 404 unknown, 409 same name under the same parent | FR-34, FR-35 |
| DELETE | /categories/:id | staff | – | 204 | 400 `"Category has 2 child categories."` / `"Category is used by 5 tickets."`, 403 requester, 404 unknown | FR-36 |
| GET | /tags | any | – | 200 `Tag[]` | – | FR-26 |
| POST | /tags | staff | `{ name, parentId? }` | 201 `Tag` | as categories | FR-27, FR-28 |
| PATCH | /tags/:id | staff | any of `{ name, active }` | 200 `Tag` | as categories | FR-34, FR-35 |
| DELETE | /tags/:id | staff | – | 204 (also removed from every ticket) | 400 `"Tag has 1 child tag."`, 403 requester, 404 unknown | FR-37 |

Rules:

- `name`: trimmed, 2–60 characters.
- `parentId`: `null` (root) or an existing node **of the same tree**. Categories and tags are separate tables, so a tag can never be a category's parent.
- `parentId` is set **only on create**. A node cannot be moved afterwards: a `parentId` field in PATCH is an unknown field → 400. Because a new node never has children, the trees can never contain a loop.
- Sibling names are unique, case-insensitive (`409`, decision 3).
- Deactivating a node keeps it on old tickets. The pickers (client side) offer a node only when it **and every ancestor** are active (FR-33, FR-35).
- A category with children or tickets cannot be deleted (400 names the reason). A tag with children cannot be deleted; a tag without children is removed from every ticket in the same transaction.

Activity log: `CATEGORY_CREATE`, `CATEGORY_RENAME`, `CATEGORY_DEACTIVATE`, `CATEGORY_ACTIVATE`, `CATEGORY_DELETE`, and the same five for `TAG_`. Deleting a tag that is on tickets also writes one `TICKET_TAG_REMOVE` entry per ticket (FR-37, FR-46).

### Users

| Method | Path | Who can call | Query | Success | Errors | FR |
|---|---|---|---|---|---|---|
| GET | /users | staff | `role` (repeatable: `?role=AGENT&role=ADMIN`) | 200 `User[]` sorted by name | 400 bad role, 403 requester | FR-16 (assignee picker), Users screen |
| PATCH | /users/:id/role | admin | `{ role }`: `REQUESTER` or `AGENT` | 200 `User` | 400 `ADMIN` as the role, an admin as the target, your own account, or an agent with assigned tickets that are not CLOSED; 403 agent or requester; 404 unknown | FR-52 |
| POST | /users/:id/reset-password | admin | – | 200 `{ user: User, temporaryPassword }` (user now has `mustChangePassword: true`) | 400 own account, 403 agent or requester, 404 unknown | FR-51 |

There is no user create or delete beyond `/auth`. Admin accounts come only from the seed; the role change above only switches between REQUESTER and AGENT and writes `USER_ROLE_CHANGE` (old and new role). The reset generates a random 10-character `temporaryPassword` (letters and digits, no look-alike characters such as 0/O or 1/l), stores only its argon2 hash, returns it **once** in the response, and writes `USER_PASSWORD_RESET` without it. When that user then calls `POST /auth/change-password`, a new password equal to the temporary one → 400.

### Activity log

| Method | Path | Who can call | Query | Success | Errors | FR |
|---|---|---|---|---|---|---|
| GET | /activity-logs | staff | `action, userId, page, pageSize` | 200 page of `ActivityLogEntry`, newest first | 400 bad query, 403 requester | FR-48 |

There is no POST, PATCH or DELETE: the services write entries in the same transaction as the change, and nothing can edit or delete them (FR-49). `entityId` is a plain number, not a foreign key, so entries survive a deleted ticket.

**Actions** (`ActivityAction`):

```
USER_REGISTER  USER_LOGIN  USER_LOGIN_FAILED  USER_PASSWORD_CHANGE  USER_PASSWORD_RESET  USER_ROLE_CHANGE
TICKET_CREATE  TICKET_UPDATE  TICKET_STATUS_CHANGE  TICKET_ASSIGN  TICKET_REOPEN  TICKET_DELETE  TICKET_TAG_REMOVE
COMMENT_CREATE  COMMENT_UPDATE  COMMENT_HIDE
CATEGORY_CREATE  CATEGORY_RENAME  CATEGORY_DEACTIVATE  CATEGORY_ACTIVATE  CATEGORY_DELETE
TAG_CREATE  TAG_RENAME  TAG_DEACTIVATE  TAG_ACTIVATE  TAG_DELETE
```

## Endpoint count

| Resource | Endpoints | CRUD |
|---|---|---|
| Auth | 4 | – |
| Tickets | 7 | create, read (list ×2, detail, image), update, delete |
| Comments | 3 | create, read (inside ticket detail), update, delete (hide) |
| Categories | 4 | create, read, update, delete |
| Tags | 4 | create, read, update, delete |
| Users | 3 | read, role change, password reset |
| Activity log | 1 | read |
| **Total** | **26** | full CRUD on Tickets, Comments, Categories, Tags (M2 needs 3) |

## Screens → endpoints

The pages of the Vue app (`frontend/src/router/index.ts`) and the API calls each one makes. A page URL such as `/inbox` is a frontend route, not an endpoint. ⏳ marks a screen from the SPEC that the frontend does not have yet.

| Screen (SPEC order) | Frontend route | Who sees it | API calls |
|---|---|---|---|
| 1. Sign in | `/login` | not logged in | `POST /auth/login` |
| 2. Change password | `/change-password` | logged in, while `mustChangePassword` | `POST /auth/change-password` |
| 3. Register | `/register` | not logged in | `POST /auth/register` |
| 4. My tickets | `/tickets` | any | `GET /tickets/mine`, `GET /categories`, `GET /tags` (filters) |
| 5. New ticket | `/tickets/new` | any | `GET /categories`, `GET /tags` (pickers), `POST /tickets` |
| 6. Edit ticket | `/tickets/:id/edit` | owner while OPEN, staff | `GET /tickets/:id`, `GET /categories`, `GET /tags`, `PATCH /tickets/:id` |
| 7. Requester ticket | `/tickets/:id` | owner | `GET /tickets/:id` (includes comments), `GET /tickets/:id/image`, `POST /tickets/:id/comments`, `PATCH /comments/:id`, `DELETE /comments/:id` |
| 8–9. Inbox (board and list) | `/inbox` | staff | `GET /tickets` (board: once per status), `GET /categories`, `GET /tags`, `PATCH /tickets/:id` (drag to another column = new status) |
| 10. Agent ticket | `/tickets/:id` | staff | as screen 7, plus `GET /users?role=AGENT&role=ADMIN` (assignee picker), `PATCH /tickets/:id` (`status`, `assigneeId`), `DELETE /tickets/:id` (admin) |
| 11. Categories and tags ⏳ | `/catalog` | staff | `GET`, `POST`, `PATCH`, `DELETE` on `/categories` and `/tags` |
| 12. Activity log ⏳ | `/activity` | staff | `GET /activity-logs` |
| Users | `/users` | admin | `GET /users`, `PATCH /users/:id/role` (Make agent / Make requester), `POST /users/:id/reset-password` |
| 13. Not found | any other URL | anyone | none |
| Every page | – | logged in | `GET /auth/me` when the app starts with a saved token |

## Decisions

Choices the SPEC did not settle, or where this contract changed it. Each one is also a dated line in `DECISIONS.md`.

1. **A `role` field in the register body returns 400.** The global `ValidationPipe` rejects every unknown field, so there is no special case. The user still cannot choose a role (FR-01).
2. **Register with an email that already exists returns 409.**
3. **Sibling names are unique**, case-insensitive (409): no two "Laptop" nodes under "Hardware".
4. **Two list endpoints:** `GET /tickets/mine` for anyone, `GET /tickets` for staff only (403 for a requester, FR-15). In the controller, `@Get('mine')` comes before `@Get(':id')`.
5. **Hiding a comment is `DELETE /comments/:id`** (204). The row stays for the activity log; the API returns it as `body: null, hidden: true` and the UI shows "Comment removed".
6. **Register does not sign in.** `POST /auth/register` returns 201 with the user and no token; the client then calls `POST /auth/login`.
7. **Passwords are 8 to 72 characters** (argon2 has no limit of its own; 72 keeps a huge password from slowing the hashing).
8. **Tree nodes cannot be moved.** `parentId` is set only on create, so the trees can never contain a loop (FR-28).
9. **Any agent or admin comment after it**, public or internal, ends the author's edit window (FR-43). Each comment carries `canEdit` for the caller.
10. **Lists are sorted newest first** (`createdAt` desc).
11. **A forgotten password is reset by an admin, not by email.** `POST /users/:id/reset-password` sets a random temporary password, shown to the admin once, and sets `mustChangePassword`. The account email cannot be changed because the app sends no email (FR-51).
12. **An admin can switch a user between REQUESTER and AGENT** with `PATCH /users/:id/role`. Admins come only from the seed, nobody changes their own role, and an agent with assigned tickets that are not CLOSED stays an agent (FR-52).
