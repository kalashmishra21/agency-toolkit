# Approach

## For each problem you attempted

### Problem 1

- How I understood it (in my own words, including any assumptions I made): A user is suspicious when at least the configured number of logins fall in an inclusive time window. Level 1 receives sorted numeric seconds. Level 2 receives unordered records with case-sensitive string IDs. Level 3 receives finite timestamps in nondecreasing order across all users; an older timestamp is rejected. “Just crossed” means the previous window count was below the limit and the new count reaches it. Repeated logins while already above the limit do not trigger again.
- Options I considered, and why I picked this one: For sorted data, checking each consecutive triple is enough; comparing every pair is unnecessary. For unordered data, I group by user and sort each group, then reuse the triple check. For the live stream, I keep a circular buffer of at most `limit` times per active user. That is enough to know whether the previous window was already over the threshold. A Map in last-seen order lets me remove idle users as timestamps advance. A full list of every login in the window would use more memory for busy users.
- How far I got (which level) and what stopped me: Levels 1–3 are implemented. Level 4 is explained below; it was specified as a code-or-explanation level, so I did not set up servers or Redis.
- How I checked it works (tests, tricky inputs I tried): Vitest has 10 passing tests. Level 1: empty and short input, exactly 600 seconds, 601 seconds, simultaneous logins, and a later qualifying triple. Level 2: empty input, interleaved unordered users, qualifying and nonqualifying users, repeated timestamps, and stable ID order. Level 3: interleaved users, the boundary, repeat alert suppression, crossing again after expiry, custom limit, zero-length window, invalid configuration, out-of-order input, idle cleanup, one million consecutive logins, and comparison against a simple counting oracle for 2,000 interleaved logins. TypeScript type checking passes. For Level 4, I checked the proposed behavior against these scenarios on paper: three simultaneous requests on different servers, one request retried, idle expiry, and servers with different local clocks. No distributed integration test was run.
- Cost (Big-O) and where it would break at large scale: Level 1 is O(n) time and O(1) extra memory. Level 2 is O(n log n + u log u) time and O(n) memory for n logins and u users; sorting dominates on a large batch. Level 3 is O(1) amortized time per login, O(uL) memory for u active users and limit L. One arrival may spend O(u + L) time expiring many idle users or old timestamps, though each entry is removed only once. A huge configured limit or many active users can exhaust memory. Level 4 would use O(log L + L) worst-case work per login in the shared store and O(uL) shared memory; network and Redis availability become the main limits.

#### Level 4: three servers

The process-local Map cannot be the source of truth when a user's requests reach different servers. I would put each user's recent timestamps in a Redis sorted set keyed by agency and user ID. All servers would call one atomic Lua script for a login. The script would use the store's time, remove timestamps older than the inclusive window, read the count before insertion, add the login with a unique event ID, keep only the newest `limit` entries, set an expiry, and return whether the count crossed the limit. Atomic execution prevents two simultaneous requests from both reading the same old count. The store's clock avoids differences between server clocks. The expiry must be longer than the window and at least one second, including when the configured window is zero. A request ID with an expiring deduplication record would keep retries from counting as new logins. The result of that request should also be cached so a retry receives the same answer. In Redis Cluster, the deduplication record and timestamp set need keys in the same hash slot to keep this operation atomic. Redis expiry removes users who stop logging in. This design assumes one shared store, or a sharded store that routes each user's key to one shard. Store outages need a stated product policy; I would queue events durably and mark live detection unavailable until it recovers, rather than claim detection succeeded.

### Problem 2

- How I understood it (in my own words, including any assumptions I made): Each person supplies busy blocks for one day. Times are whole minutes and intervals include the start and exclude the end. I ignore empty blocks, reject reversed blocks and limit availability to 09:00–18:00. I return exactly the requested duration, which must be a positive whole number of minutes. An empty calendar means a free day. An empty group or a duration longer than the day gives no slot.
- Options I considered, and why I picked this one: I sorted a copy of each calendar and tracked the end of the busy time covered so far. Skipping blocks that end before or at that point handles nested meetings. Combining everyone's busy time worked for Level 2 but lost the information needed to count attendees. Both group functions now use the same start-time counts.
- How far I got (which level) and what stopped me: Levels 1–3 are implemented. Level 4 is a design explanation as the assignment permits. The code assumes a shared time zone and working day.
- How I checked it works (tests, tricky inputs I tried): All 11 scheduling tests passed, along with the 10 login tests and TypeScript checking. Level 1 covers unsorted, nested, touching and overlapping blocks, unchanged input, empty and full days, clipping and invalid times. Level 2 covers short gaps, exact fits, closing time, invalid durations, no participants and no common slot. Level 3 covers changing attendance during a meeting, ties, nobody available and the 500-person case below.
- Cost (Big-O) and where it would break at large scale: For one person with b blocks, Level 1 takes O(b log b) time and O(b) space. For P people with at most B blocks each and W working minutes, Levels 2 and 3 take O(P + PB log(B + 1) + W) time and O(B + W) extra space. Only one calendar needs sorting at a time. W is 540 here. For a much longer search period or finer precision, sorting just the range endpoints could save space.

#### Levels 2 and 3 — Counting possible starts

A free block from 09:00 to 10:00 allows a 30-minute meeting to start anywhere from 09:00 through 09:30. I add one at 09:00 and subtract one at 09:31 in a difference array. A running sum gives the number of people who can attend the whole meeting at each start. One person's free blocks are disjoint, so they count at most once. Keeping the first maximum resolves ties. A maximum equal to the group size gives the earliest common slot. A maximum of zero gives no slot.

The scale test used 500 people with 30 blocks each. Everyone could first meet for an hour at 15:00. Extending the last block to closing time for 50 people eliminated the common slot. The best result was 15:00–16:00 for 450 people.

#### Level 4 — Time zones and individual working hours

Define the search day using a date and the organizer's time zone. Convert its two local midnight boundaries to UTC. For each person, use their named time zone and working hours on every local date that overlaps the search period, including shifts that start the previous day and run past midnight. Convert working and busy intervals to UTC, clip them to the search period and subtract busy time from working time. Count possible starts as above using elapsed minutes from the UTC start. Display the winning instant in each person's local time.

Use the zone rules for each date and endpoint. A daylight saving transition can make a day shorter or longer than 24 hours. Ask for an explicit offset for ambiguous local times and reject nonexistent times. As a manual check, 09:00–17:00 at UTC+05:30 becomes 03:30–11:30 UTC. With a colleague working 09:00–17:00 UTC, the overlap is 09:00–11:30 UTC. No time zone code was run.

### Problem 4

- How I understood it (in my own words, including any assumptions I made): Each signed-in user belongs to one agency. Clients have active or paused status and are archived without deletion. Archived clients can be restored with their tasks intact. Due dates are calendar dates stored as PostgreSQL DATE. I use the UTC calendar date as the meaning of today for new tasks. Dependencies belong to the same client. I also require dependencies to be done before marking a task done, and prevent reopening a prerequisite while an active or completed task relies on it. There is no public registration flow because the assignment only requires login.
- Options I considered, and why I picked this one: React components handle UI concerns, Express routes validate requests with Zod, and a task service handles graph rules in Prisma transactions. Cookie sessions allow immediate logout and expiry. Node's built-in scrypt avoids an extra password library. Cursor pagination avoids scanning past thousands of rows on later pages. Sorting by descending ID gives a stable order. I use a database row lock per agency for writes that affect task rules, which makes concurrent dependency edits safe without retry logic.
- How far I got (which level) and what stopped me: Levels 1–3 are implemented. After manual UI feedback, I added an archived view with restoration and a new-task due-date rule. Other optional Level 4 features remain outside scope.
- How I checked it works (tests, tricky inputs I tried): All 34 automated tests pass, including 13 PostgreSQL/Supertest tests for Problem 4. These cover CRUD, case-insensitive search, separate current and archived pagination, validation, cross-agency access and restore denial, dependencies and cycles, concurrent edits, archiving, restoration with preserved tasks, due today and rejected past dates, preservation of existing overdue work, sessions and login throttling. Both migrations applied successfully to an empty database in the submission audit. TypeScript checks and the Vite production build pass. Browser checks covered login, task creation, archive confirmation, restoration and task preservation. Earlier browser checks also covered API error recovery and the mobile layout. The browser scripts were temporary review tools, not part of the Vitest suite.
- Cost (Big-O) and where it would break at large scale: When PostgreSQL uses an appropriate index, client pagination takes O(log C + K) database work for C clients and page size K. A plan that scans many unrelated or archived rows can approach O(C). Substring search can also scan O(C) rows depending on selectivity and the query planner. Task dependency validation loads one client's graph and takes O(V + E) time and memory. Agency-level write serialization can limit throughput for a very busy agency. Task lists are not paginated.

#### Authentication and agency isolation

Passwords use salted scrypt with N=131072, r=8 and p=1, following the [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html). Only a hash of each random session token is stored in PostgreSQL. Sessions last eight hours. Cookies are HttpOnly and SameSite=Strict, with Secure enabled in production. Mutating requests require a custom header, and the server does not enable cross-origin access. Login attempts are limited to ten per IP per fifteen minutes within the API process.

The API derives agency identity from the session. Clients cannot supply an agency ID in validated request bodies. Every client lookup includes that agency, and every task lookup checks ownership through its parent client. A task ID guessed by another agency returns 404. Dependency IDs must resolve within the owned client's task graph. Client archiving and dependency/status changes use the same agency lock so competing writes cannot bypass the rules.

#### Indexes and the 50,000-client check

The composite client index covers agency, archive flag and ID. A GIN trigram index supports case-insensitive substring search. Task client/ID and dependency prerequisite indexes support related-record lookups. Session expiry has an index for cleanup.

The final benchmark inserted 50,000 clients into a temporary agency and used EXPLAIN ANALYZE. On the fresh setup used for the submission audit, the first page returned 21 rows in 0.031 ms and a middle page returned 21 rows in 0.036 ms. A selective substring query returned one row in 44.112 ms. PostgreSQL chose the primary-key index for the page queries and a sequential scan for the search in this freshly loaded fixture. The composite and trigram indexes were present, but this plan did not use them. These are single local measurements, not throughput guarantees. The fixture rolls back after the measurement.

#### Setup and limitations

The README uses one local PostgreSQL container and checked-in migrations. I verified those migrations on an empty database. Prisma was updated to version 7 after an audit flagged its tooling dependencies. The PostgreSQL adapter is required by that version, following the [Prisma upgrade documentation](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7). An override updates the transitive effect package to a patched compatible version. The subsequent npm audit reported zero vulnerabilities.

The login throttle is local to one API process. Accounts are provisioned by the seed, with no registration or password reset. UTC dates can differ from a user's local calendar date near midnight. Production deployment, load testing and ongoing session cleanup beyond login-time cleanup are outside the completed scope.

## How I used AI

- Tools used: OpenAI Codex for implementation, tests, and documentation.
- 2–3 important prompts I gave and what I did with the answer: I asked Codex to build and then review Problem 1 one level at a time, then implement Problem 2 with scale checks. I kept those algorithms after their tests passed. I asked for Problem 4 Levels 1–3 with agency isolation, dependencies and a 50,000-client check. After manual UI testing, I asked for archived clients, restoration and future due dates. I reviewed the resulting tests and browser workflow. Codex used the playwright-cli skill for browser checks.
- One thing the AI got wrong or that I changed, and how I noticed: An initial Problem 1 test expected an alert after only two new logins following expiry. The configured limit was three, so I corrected the test. In Problem 4, a restore regression test found that partial client validation inserted a default status. I made update fields truly optional and reran the suite.

## If I had one more week

- What I would improve first, and why: I would measure client search and pagination with more agencies, different archive rates and realistic names. The current 50,000-client fixture confirms fast page lookups but chose a sequential scan for its selective search. That result is the clearest performance limit to investigate.

## Time spent

- Roughly how many hours, per problem:
  - Problem 1: 45 minutes.
  - Problem 2: 55 minutes.
  - Problem 4: 3 hours 20 minutes.
  - Total: Approximately 5 hours.

These estimates include planning, implementation, testing, manual review, and documentation.