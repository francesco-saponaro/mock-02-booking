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
  • What data is there already? Is there a database, or do I design it? Nothing exists: I design it. Two tables, doctors and bookings.
  • What are the opening hours? Monday to Friday, 9:00 to 17:00, clinic time Europe/Paris.
  • Can a booking start at any minute? No: on the hour or half hour, inside opening hours, in the future.
  • What should happen when the slot is already taken? 409 Conflict with a clear error.
  • What if the client retries after a timeout? An Idempotency-Key header: the same key returns the same booking.
  • Cancellations, logins, emails? Out of scope today.

## Plan

1. Start with a skeleton: `GET /health`, a database module and one test for each.
2. Add booking features one pull request at a time, tests first.

• What data is there, and what do I store? Two tables: doctors (id, name) and bookings (id, doctor_id, starts_at, patient). Free slots aren’t stored: they’re opening hours minus bookings.
• What comes in, and what do I check? A booking (doctor, time, patient), checked with zod.
• What gets rejected, and how is it reported? Bad input gets a 400; a slot that’s already taken gets a 409.
• Where do the rules live? freeSlots(date, booked, now), a pure function. The database refuses double bookings (unique doctor + time).
• What goes out? GET a doctor’s free slots for a day, and POST /bookings.
• What am I not building today? Cancellations, login.

## Decisions

- Hono for the HTTP layer. Tests call `app.request` directly, so they don't start a server.
- PGlite runs Postgres in memory by default, so tests need no database server. Pass a folder to `createDb(dataDir)` to keep the data on disk.
- `createDb` creates the tables with plain SQL and seeds two doctors when the doctors table is empty. There are no migrations yet.
- A unique constraint on `bookings (doctor_id, starts_at)` stops double bookings. Saving a slot twice fails with Postgres error 23505, which the API will turn into a 409.
- TypeScript 6, because typescript-eslint doesn't support 7 yet.
- Files named `*.integration.test.ts` only run when `DATABASE_URL` is set.

- `src/assistant` turns a patient's message ("Dr Bernard, Tuesday 5 January at 14:30 please") into a suggested slot. The code lists each doctor's real free slots with `freeSlots`, the model picks one, and its answer is parsed with zod. The code keeps it only when it names a slot that was offered for that doctor; anything else is `unknown`. When no doctor has a free slot, the model isn't asked. Nothing is booked here: `POST /bookings` does that.
- The model name is pinned in `src/assistant/models.ts` (`claude-opus-5-5`). The config refuses a `-latest` alias.
- Each model call has a 10 s timeout. Timeouts and rate limits are retried 3 times (waits of 1 s, 2 s, 4 s), then the answer is `unknown`. Other errors are thrown straight away.
- `evals/booking-requests.json` holds 20 patient messages for the week of 4 January 2027, with the seeded doctors and five bookings: 12 that should be booked and 8 that should be turned down. `pnpm eval` scores a model against it, and the bar is 90%.

## Limits

- Endpoints: `GET /health`, `POST /bookings` and `GET /doctors/:id/slots?date=YYYY-MM-DD`. The `assets` table is an example.
- `POST /bookings` takes an optional `Idempotency-Key` header (1 to 255 characters), stored in a unique column. A retry with the same key and the same booking gets the first booking back with 201. The same key with a different booking gets a 422.
- `POST /bookings` doesn't look up the slot first. It inserts, and the unique constraint decides: a taken slot gets a 409.
- An unknown `doctorId` gets a 500 for now.
- Idempotency keys are global and never expire. Databases saved on disk before the `idempotency_key` column was added won't get it, because there are no migrations.
- No migrations or auth yet.
- No real model client yet: the assistant takes a `Model` function, and only fakes exist. `pnpm eval` scores fake models until a real client is added. The assistant has no HTTP endpoint.
- CI (`.github/workflows/ci.yml`) runs lint, typecheck and a repo check side by side, then the tests. There is no coverage, secret scan or real Postgres in CI yet.
- The port is fixed at 3000.

## Next steps

- Write the booking spec.
- Protect `main` with `ci-ok` as the required check.
- Add migrations (drizzle-kit) once the schema starts to change.
