# Helpdesk API

NestJS backend for the helpdesk, on PostgreSQL through Prisma 7. The routes, bodies and
status codes follow [`docs/api-contract.md`](../docs/api-contract.md); the tables follow
[`docs/erd.dbml`](../docs/erd.dbml).

## Run

```bash
docker compose up -d       # from the repository root: PostgreSQL 17 on port 5432
cd api
cp .env.example .env       # DATABASE_URL, TEST_DATABASE_URL, PORT, CORS_ORIGIN
npm install                # also runs `prisma generate`
npm run db:migrate         # applies prisma/migrations to the development database
npm run db:seed            # 4 users, 7 categories, 21 tags, 7 tickets, 5 comments
npm run start:dev          # http://localhost:3000, restarts on save
```

Try the routes with `requests.http` (VS Code "REST Client" extension).
Set `QUERY_LOG=true` in `.env` to print every SQL query and count them per request.

## Seeded accounts

The email is `<studentId>@gmail.com` and the first password is the student id.

| Id | Role | Email |
|---|---|---|
| 1 | REQUESTER | e20230001@gmail.com |
| 2 | AGENT | e20230105@gmail.com |
| 3 | ADMIN | e20230000@gmail.com |
| 4 | REQUESTER | e20230002@gmail.com |

Until login exists (M3), send `X-User-Id: <id>` to say who is calling.

## Check

```bash
npm run lint
npm test                   # unit tests (*.spec.ts beside the code)
npm run test:e2e           # migrates helpdesk_test, then every status code (4 files)
npm run build
```

## Change the database

1. Edit `prisma/schema.prisma` (and `docs/erd.dbml`).
2. `npm run db:migrate -- --name what-changed` writes a new folder in `prisma/migrations`.
3. Read its `migration.sql`: a `DROP COLUMN` means lost data.
4. Commit the schema and the migration together.

## Where things are

| Path | What |
|---|---|
| `src/main.ts` | creates the app: CORS, global ValidationPipe, port from `.env` |
| `src/app.module.ts` | root module: config, Prisma, feature modules |
| `src/prisma/` | one shared `PrismaService` (pg driver adapter) |
| `src/tickets/` | controller (routes), service (rules), presenter (response shapes), queries (`include`), DTOs |
| `src/comments/` | create, edit and hide comments; reuses `TicketsService.findVisible` and the presenter's `canEdit` |
| `src/categories/`, `src/tags/` | the two trees: list, add, rename, deactivate, delete |
| `src/users/` | user list, role change, temporary password reset |
| `src/auth/` | temporary `X-User-Id` caller guard and `@CurrentUser()`; replaced by JWT login in M3 |
| `src/common/` | validation pipe, enums, string transforms, page format, tree DTOs |
| `prisma/` | schema, migrations, seed data and seed loader |
| `src/generated/` | the Prisma client, made by `prisma generate` (gitignored) |
