# Helpdesk API

NestJS backend for the helpdesk, on PostgreSQL through Prisma 7. The routes, bodies and
status codes follow [`docs/api-contract.md`](../docs/api-contract.md); the tables follow
[`docs/erd.dbml`](../docs/erd.dbml).

## Run

```bash
docker compose up -d       # from the repository root: PostgreSQL 17 on port 5432
cd api
cp .env.example .env       # then paste the output of `openssl rand -hex 32` after JWT_SECRET=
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

## Signing in

Every route except `POST /auth/register` and `POST /auth/login` needs `Authorization: Bearer <token>`
(401 without it). The token comes from `POST /auth/login` and lasts `JWT_EXPIRES_IN` (15 minutes by default).

A seeded account, and an account whose password an admin reset, gets 403 `"Change your password first."`
on every route except `GET /auth/me` and `POST /auth/change-password`. So after `npm run db:seed`:

1. `POST /auth/login` with the student id as the password.
2. `POST /auth/change-password` with that token and `{ newPassword, confirmPassword }`.
3. The same token now works everywhere its role allows.

`requests.http` does these steps for users 1 to 3 (the "First sign-in" groups at the top).

## Check

```bash
npm run lint
npm test                   # unit tests (*.spec.ts beside the code)
npm run test:e2e           # migrates helpdesk_test, then every status code (5 files)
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
| `src/auth/` | register, login (JWT), me, change password; the two global guards (`JwtAuthGuard`: token and preset password, `RolesGuard`: `@Roles`); `@Public()`, `@AllowPresetPassword()`, `@CurrentUser()` |
| `src/common/` | validation pipe, enums, string transforms, page format, tree DTOs |
| `prisma/` | schema, migrations, seed data and seed loader |
| `src/generated/` | the Prisma client, made by `prisma generate` (gitignored) |
