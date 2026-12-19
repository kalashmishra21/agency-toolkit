import { afterAll, beforeAll, expect, it } from "vitest";
import request from "supertest";
import { app, db } from "./app";
import { hashPassword } from "./auth";
const a = request.agent(app),
  b = request.agent(app);
const header = { "X-Requested-With": "agency-toolkit" };
const futureDate = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
const agencies: number[] = [];
let clientId: number;
let otherClientId: number;
let taskId: number;
beforeAll(async () => {
  const passwordHash = await hashPassword("IntegrationPassword123!");
  for (let index = 0; index < 2; index++) {
    const agency = await db.agency.create({
      data: {
        name: "Test agency",
        users: {
          create: {
            email: "integration-" + Date.now() + "-" + index + "@test.local",
            passwordHash,
          },
        },
      },
      include: { users: true },
    });
    agencies.push(agency.id);
    const login = await [a, b][index]
      .post("/api/auth/login")
      .set(header)
      .send({
        email: agency.users[0].email,
        password: "IntegrationPassword123!",
      });
    expect(login.status).toBe(200);
    expect(login.headers["set-cookie"][0]).toContain("HttpOnly");
    expect(login.headers["set-cookie"][0]).toContain("SameSite=Strict");
  }
}, 20000);
afterAll(async () => {
  await db.client.deleteMany({ where: { agencyId: { in: agencies } } });
  await db.user.deleteMany({ where: { agencyId: { in: agencies } } });
  await db.agency.deleteMany({ where: { id: { in: agencies } } });
  await db.$disconnect();
});
it("requires login and the CSRF request header", async () => {
  expect((await request(app).get("/api/clients")).status).toBe(401);
  expect(
    (await a.post("/api/clients").send({ name: "Missing header" })).status,
  ).toBe(403);
});
it("creates and edits clients and tasks", async () => {
  const created = await a
    .post("/api/clients")
    .set(header)
    .send({ name: "Test client" });
  expect(created.status).toBe(201);
  clientId = created.body.id;
  const edited = await a
    .patch("/api/clients/" + clientId)
    .set(header)
    .send({ name: "Edited client", status: "paused" });
  expect(edited.body.name).toBe("Edited client");
  expect(
    (await a.get("/api/clients?search=EDITED")).body.items.some(
      (c: { id: number }) => c.id === clientId,
    ),
  ).toBe(true);
  const task = await a
    .post("/api/clients/" + clientId + "/tasks")
    .set(header)
    .send({ title: "Deliver work", dueDate: futureDate });
  expect(task.status).toBe(201);
  taskId = task.body.id;
  expect(
    (await a.get("/api/clients/" + clientId + "/tasks")).body,
  ).toHaveLength(1);
});
it("validates names, dates, statuses, IDs and page limits", async () => {
  expect(
    (await a.post("/api/clients").set(header).send({ name: "  " })).status,
  ).toBe(400);
  expect(
    (
      await a
        .post("/api/clients/" + clientId + "/tasks")
        .set(header)
        .send({ title: "Task", dueDate: "2026-02-30" })
    ).status,
  ).toBe(400);
  expect(
    (
      await a
        .patch("/api/tasks/" + taskId)
        .set(header)
        .send({ status: "invalid" })
    ).status,
  ).toBe(400);
  expect((await a.get("/api/clients/NaN/tasks")).status).toBe(400);
  expect((await a.get("/api/clients?limit=1000")).status).toBe(400);
});
it("accepts today in UTC and rejects a past due date without changing old tasks", async () => {
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const accepted = await a.post("/api/clients/" + clientId + "/tasks")
    .set(header).send({ title: "Due today", dueDate: today });
  expect(accepted.status).toBe(201);
  expect(accepted.body.dueDate.slice(0, 10)).toBe(today);
  const rejected = await a.post("/api/clients/" + clientId + "/tasks")
    .set(header).send({ title: "Past task", dueDate: yesterday });
  expect(rejected.status).toBe(400);
  expect(rejected.body.error).toContain("Due date must be today or later");
  const old = await db.task.create({ data: {
    clientId, title: "Existing overdue work", dueDate: new Date(yesterday),
  } });
  expect((await a.get("/api/clients/" + clientId + "/tasks")).body.some(
    (task: { id: number }) => task.id === old.id,
  )).toBe(true);
  expect((await a.patch("/api/tasks/" + old.id).set(header).send({ status: "done" })).status).toBe(200);
});
it("isolates every client and task operation between agencies", async () => {
  expect((await b.get("/api/clients")).body.items).toEqual([]);
  expect((await b.get("/api/clients/" + clientId + "/tasks")).status).toBe(404);
  expect(
    (
      await b
        .patch("/api/clients/" + clientId)
        .set(header)
        .send({ archived: true })
    ).status,
  ).toBe(404);
  expect(
    (
      await b
        .post("/api/clients/" + clientId + "/tasks")
        .set(header)
        .send({ title: "Foreign", dueDate: futureDate })
    ).status,
  ).toBe(404);
  expect(
    (
      await b
        .patch("/api/tasks/" + taskId)
        .set(header)
        .send({ status: "done" })
    ).status,
  ).toBe(404);
  expect(
    (
      await b
        .post("/api/clients")
        .set(header)
        .send({ name: "Forged", agencyId: agencies[0] })
    ).status,
  ).toBe(400);
});
it("paginates without duplicated clients", async () => {
  for (let i = 0; i < 3; i++)
    await a
      .post("/api/clients")
      .set(header)
      .send({ name: "Page " + i });
  const first = (await a.get("/api/clients?limit=2")).body;
  const next = (await a.get("/api/clients?limit=2&cursor=" + first.nextCursor))
    .body;
  expect(first.items).toHaveLength(2);
  expect(next.items).toHaveLength(2);
  expect(new Set([...first.items, ...next.items].map((c) => c.id)).size).toBe(
    4,
  );
  expect(next.nextCursor).toBeNull();
  otherClientId = first.items[0].id;
});
it("rejects self, foreign-client and cyclic dependencies and enforces completion", async () => {
  const second = (
    await a
      .post("/api/clients/" + clientId + "/tasks")
      .set(header)
      .send({ title: "Second", dueDate: futureDate })
  ).body.id;
  const foreign = (
    await a
      .post("/api/clients/" + otherClientId + "/tasks")
      .set(header)
      .send({ title: "Other", dueDate: futureDate })
  ).body.id;
    const patch = (id: number, data: object) =>
    a
      .patch("/api/tasks/" + id)
      .set(header)
      .send(data);
  expect((await patch(taskId, { dependencyIds: [taskId] })).status).toBe(409);
  expect((await patch(taskId, { dependencyIds: [foreign] })).status).toBe(400);
  expect(
    (await patch(second, { dependencyIds: [taskId, taskId] })).status,
  ).toBe(400);
  expect((await patch(second, { dependencyIds: [taskId] })).status).toBe(200);
  expect((await patch(taskId, { dependencyIds: [second] })).status).toBe(409);
  expect((await patch(second, { status: "in_progress" })).status).toBe(409);
  expect((await patch(second, { status: "done" })).status).toBe(409);
  expect((await patch(taskId, { status: "done" })).status).toBe(200);
  expect((await patch(second, { status: "in_progress" })).status).toBe(200);
  expect((await patch(taskId, { status: "todo" })).status).toBe(409);
});
it("prevents a cycle created by simultaneous updates", async () => {
  const ids: number[] = [];
  for (const title of ["Concurrent A", "Concurrent B"])
    ids.push(
      (
        await a
          .post("/api/clients/" + clientId + "/tasks")
          .set(header)
          .send({ title, dueDate: futureDate })
      ).body.id,
    );
  const results = await Promise.all(
    ids.map((id, i) =>
      a
        .patch("/api/tasks/" + id)
        .set(header)
        .send({ dependencyIds: [ids[1 - i]] }),
    ),
  );
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
});
it("archives without deleting and blocks access to archived work", async () => {
  expect(
    (
      await a
        .patch("/api/clients/" + clientId)
        .set(header)
        .send({ archived: true })
    ).status,
  ).toBe(200);
  expect(
    (await a.get("/api/clients")).body.items.some(
      (c: { id: number }) => c.id === clientId,
    ),
  ).toBe(false);
  expect(
    await db.client.findUnique({ where: { id: clientId } }),
  ).not.toBeNull();
  expect((await a.get("/api/clients/" + clientId + "/tasks")).status).toBe(404);
  expect(
    (
      await a
        .patch("/api/tasks/" + taskId)
        .set(header)
        .send({ status: "todo" })
    ).status,
  ).toBe(404);
  const archivedPage = (await a.get("/api/clients?archived=true&search=EDITED&limit=1")).body;
  expect(archivedPage.items.map((client: { id: number }) => client.id)).toEqual([clientId]);
  expect(archivedPage.nextCursor).toBeNull();
  expect((await b.get("/api/clients?archived=true")).body.items).toEqual([]);
  expect((await b.patch("/api/clients/" + clientId).set(header).send({ archived: false })).status).toBe(404);
  expect((await a.patch("/api/clients/" + clientId).set(header).send({ name: "Hidden edit" })).status).toBe(404);
  expect((await a.patch("/api/clients/" + clientId).set(header).send({ archived: false, name: "Hidden edit" })).status).toBe(400);
  expect((await a.patch("/api/clients/" + clientId).set(header).send({ archived: false })).status).toBe(200);
  expect((await a.get("/api/clients?archived=true")).body.items.some((client: { id: number }) => client.id === clientId)).toBe(false);
  expect((await a.get("/api/clients?search=EDITED")).body.items.some((client: { id: number }) => client.id === clientId)).toBe(true);
  expect((await a.get("/api/clients/" + clientId + "/tasks")).body.some((task: { id: number }) => task.id === taskId)).toBe(true);
});
it("paginates archived clients separately from current clients", async () => {
  const ids: number[] = [];
  for (const name of ["Archived page A", "Archived page B"]) {
    const created = await a.post("/api/clients").set(header).send({ name });
    ids.push(created.body.id);
    expect((await a.patch("/api/clients/" + created.body.id).set(header)
      .send({ archived: true })).status).toBe(200);
  }
  const first = (await a.get("/api/clients?archived=true&search=Archived%20page&limit=1")).body;
  const second = (await a.get("/api/clients?archived=true&search=Archived%20page&limit=1&cursor=" + first.nextCursor)).body;
  expect(first.items).toHaveLength(1);
  expect(second.items).toHaveLength(1);
  expect(new Set([first.items[0].id, second.items[0].id])).toEqual(new Set(ids));
  expect(second.nextCursor).toBeNull();
  expect((await a.get("/api/clients?search=Archived%20page")).body.items).toEqual([]);
  expect((await a.get("/api/clients?archived=maybe")).status).toBe(400);
});
it("rejects expired sessions", async () => {
  await db.session.updateMany({
    where: { user: { agencyId: agencies[1] } },
    data: { expiresAt: new Date(0) },
  });
  expect((await b.get("/api/clients")).status).toBe(401);
});

it("rejects incorrect credentials and revokes sessions on logout", async () => {
  expect(
    (
      await request(app)
        .post("/api/auth/login")
        .set(header)
        .send({ email: "nobody@test.local", password: "incorrect" })
    ).status,
  ).toBe(401);
  expect((await a.post("/api/auth/logout").set(header)).status).toBe(200);
  expect((await a.get("/api/clients")).status).toBe(401);
});

it("throttles repeated login attempts", async () => {
  let status = 0;
  for (let index = 0; index < 11; index++) {
    status = (await request(app).post("/api/auth/login").set(header)
      .send({ email: "invalid", password: "invalid" })).status;
  }
  expect(status).toBe(429);
});
