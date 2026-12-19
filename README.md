# Agency Toolkit

This repository contains Problems 1, 2 and 4 from the intern take-home challenge. Problem 3 is excluded.

## Run

Use Node.js 24 and npm. The web app also needs PostgreSQL 17. These setup commands use Docker Desktop for the database and PowerShell from the repository root.

```powershell
npm ci
Copy-Item .env.example .env
docker run --name agency-toolkit-postgres -e POSTGRES_PASSWORD=agency_dev -e POSTGRES_DB=agency_toolkit -p 127.0.0.1:5433:5432 -v agency-toolkit-pg:/var/lib/postgresql/data -d postgres:17
docker exec agency-toolkit-postgres pg_isready -U postgres
npm run db:generate
npm run db:migrate
npm run db:seed
```

Wait until `pg_isready` reports accepting connections before migrating. On later runs, use `docker start agency-toolkit-postgres`. If you already have PostgreSQL, create an empty database and set `DATABASE_URL` in `.env` instead of running the Docker command. The database user must be able to create the `pg_trgm` extension.

Run `npm run dev:api` in one terminal and `npm run dev:web` in another. Open **http://127.0.0.1:5173**. Sign in with `alex@studio.test` or `sam@agency.test`, which belong to different agencies. Both use `SEED_PASSWORD` from `.env`. The example password is for local development only. Seeding creates missing users and does not reset existing passwords.

After database setup, run `npm test`, `npm run typecheck` and `npm run build`. Run `npm run test:algorithms` for Problems 1 and 2 without a database. API tests create and remove their own agencies. Run them only against a development or test database.

## Problem 4 — Client and Task Tracker

The app supports client creation, editing, archiving, restoration and name search. The Current and Archived views each support search and cursor pagination with 20 clients per page. Archiving asks for confirmation. Select a current client to add tasks, update statuses and edit dependencies. Loading, empty and retryable error states are included.

Dependencies belong to the same client. Every dependency must be done before a task can start or complete. Cycles are rejected. A prerequisite cannot be reopened while an active or completed task depends on it. Archived clients and their tasks are retained but task access is blocked until restoration. Only the owning agency can list or restore an archived client.

New tasks must have a due date on or after the current **UTC calendar date**. The date field and API enforce this rule. Existing overdue tasks remain visible and can have their status updated.

The server uses cookie sessions and derives the agency from the authenticated user. All client and task access is scoped to that agency. There is no registration UI. The seed creates two demo accounts for reviewing isolation.

- `problem-4/web/src/components` contains the React UI.
- `problem-4/web/src/hooks` contains cancellable resource loading.
- `problem-4/server/src/app.ts` handles HTTP routing and errors.
- `problem-4/server/src/tasks.ts` holds dependency and transaction rules.
- `problem-4/server/src/auth.ts` handles passwords and sessions.
- `problem-4/server/prisma` contains the schema and reproducible migrations.

Run `npm run db:benchmark` to create 50,000 temporary clients and print PostgreSQL execution plans for pagination and search. Its transaction rolls back the temporary records. These timings measure database execution, excluding network and browser time.

The app was checked locally with PostgreSQL, Supertest and browser automation. Production deployment is outside this submission. A deployment would need HTTPS, `NODE_ENV=production` for secure cookies, and a shared login throttle if running multiple API processes.

## Problem 1 — Suspicious Logins

The implementation is in `problem-1/suspiciousLogins.ts`. Import `hasSuspiciousLogins` for one sorted user's times, `findSuspiciousUsers` for unordered records, or create a `LoginDetector` for live records.

```ts
import { LoginDetector } from './problem-1/suspiciousLogins';

const detector = new LoginDetector(3, 600);
detector.recordLogin({ userId: 'alice', at: 100 }); // false
```

Times are seconds. A window includes both endpoints. The live detector expects records in nondecreasing timestamp order across all users; it rejects an older timestamp. A `true` result means the new login moved that user from below the limit to at least the limit. User IDs are case-sensitive.

## Problem 2 — First Free Meeting Slot

Run `npm test -- problem-2` for the scheduling tests alone. Each inner array holds one person's busy blocks in whole minutes since midnight. The working day runs from 09:00 to 18:00. A meeting can start exactly when another ends.

```ts
import { findFreeBlocks, findCommonSlot, findBestSlot } from './problem-2/meetingSlots';

const schedules = [[{ start: 540, end: 600 }], [{ start: 600, end: 1080 }]];
findFreeBlocks(schedules[0]); // [{ start: 600, end: 1080 }]
findCommonSlot(schedules, 30); // null
findBestSlot(schedules, 30); // { start: 540, end: 570, availableCount: 1 }
```

Use a positive whole-minute duration. `findCommonSlot` returns the earliest meeting of that length for everyone or `null`. `findBestSlot` maximizes attendance for the full meeting, choosing the earliest tie. It returns `null` if nobody can attend.

See [APPROACH.md](APPROACH.md) for complexity, assumptions, tests and both Level 4 designs.
