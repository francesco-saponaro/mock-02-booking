# mock-02-booking

A small TypeScript API built with Hono, zod and Vitest, with a PGlite database through Drizzle.

```sh
pnpm install --frozen-lockfile
pnpm dev     # serves the API on http://localhost:3000
pnpm check   # lint, typecheck, tests
```

## Assumptions

- Node 24 and pnpm 12 (the version is pinned in `package.json`).
- There is no booking spec yet. The project name points to a booking API, but nothing booking-specific exists so far.

## Plan

1. Start with a skeleton: `GET /health`, a database module and one test for each.
2. Add booking features one pull request at a time, tests first.

## Decisions

- Hono for the HTTP layer. Tests call `app.request` directly, so they don't start a server.
- PGlite runs Postgres in memory by default, so tests need no database server. Pass a folder to `createDb(dataDir)` to keep the data on disk.
- `createDb` creates the `assets` table with plain SQL. There are no migrations yet.
- TypeScript 6, because typescript-eslint doesn't support 7 yet.
- Files named `*.integration.test.ts` only run when `DATABASE_URL` is set.

## Limits

- The only endpoint is `/health`. The `assets` table is an example and is not exposed over HTTP.
- No migrations, auth, input schemas or CI yet.
- The port is fixed at 3000.

## Next steps

- Write the booking spec.
- Add CI and protect `main` (see `AGENTS.md`).
- Add migrations (drizzle-kit) once the schema starts to change.
