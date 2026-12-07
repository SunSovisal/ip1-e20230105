# Helpdesk API

NestJS backend for the helpdesk. The routes, bodies and status codes follow
[`docs/api-contract.md`](../docs/api-contract.md).

## Run

```bash
cp .env.example .env    # PORT, CORS_ORIGIN
npm install
npm run start:dev       # http://localhost:3000, restarts on save
```

Try the routes with `requests.http` (VS Code "REST Client" extension).

## Check

```bash
npm run lint
npm test                # unit tests (*.spec.ts beside the code)
npm run test:e2e        # every ticket status code (test/tickets.e2e-spec.ts)
npm run build
```

## Where things are

| Path | What |
|---|---|
| `src/main.ts` | creates the app: CORS, global ValidationPipe, port from `.env` |
| `src/app.module.ts` | root module: config, data store, feature modules |
| `src/tickets/` | Tickets module: controller (routes), service (rules), presenter (response shapes), DTOs |
| `src/data/` | in-memory store and seed rows, same columns as `docs/erd.dbml`; replaced by Prisma next |
| `src/auth/` | temporary `X-User-Id` caller guard and `@CurrentUser()`; replaced by JWT login in M3 |
| `src/common/` | validation pipe, string transforms, page format |

## Status

- Tickets: in memory, all routes in the contract except the image (`GET /tickets/:id/image` and the multipart upload).
- Next: PostgreSQL in Docker, Prisma schema from `docs/erd.dbml`, seed, then Comments, Categories, Tags and Users.
- Not yet: activity log entries, login (M3), the change-password block (M3).
