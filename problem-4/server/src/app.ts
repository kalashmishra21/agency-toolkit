import express, { type ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { db, HttpError } from "./db";
import { auth, requireSession } from "./auth";
import { requireClient, updateTask, withAgencyWrite } from "./tasks";
import {
  clientInput,
  clientUpdate,
  taskInput,
  taskStatus,
  listInput,
  idInput,
} from "./validation";
export { db };
export const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "16kb" }));
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    req.get("X-Requested-With") !== "agency-toolkit"
  ) {
    res.status(403).json({ error: "Missing request header" });
    return;
  }
  next();
});
app.use("/api/auth", auth);
app.use("/api", requireSession);
app.get("/api/clients", async (req, res) => {
  const { search, archived, cursor, limit } = listInput.parse(req.query);
  const items = await db.client.findMany({
    where: {
      agencyId: res.locals.user.agencyId,
      archived: archived === "true",
      name: { contains: search, mode: "insensitive" },
      ...(cursor ? { id: { lt: cursor } } : {}),
    },
    orderBy: { id: "desc" },
    take: limit + 1,
  });
  const hasMore = items.length > limit;
  if (hasMore) items.pop();
  res.json({ items, nextCursor: hasMore ? items.at(-1)!.id : null });
});
app.post("/api/clients", async (req, res) => {
  res.status(201).json(
    await db.client.create({
      data: {
        ...clientInput.parse(req.body),
        agencyId: res.locals.user.agencyId,
      },
    }),
  );
});
app.patch("/api/clients/:id", async (req, res) => {
  const agencyId = res.locals.user.agencyId;
  const id = idInput.parse(req.params.id);
  const data = clientUpdate.parse(req.body);
  res.json(
    await withAgencyWrite(agencyId, async (tx) => {
      if (data.archived === false) {
        const archivedClient = await tx.client.findFirst({
          where: { id, agencyId, archived: true },
        });
        if (!archivedClient)
          throw new HttpError(404, "Archived client not found");
        if (data.name !== undefined || data.status !== undefined)
          throw new HttpError(400, "Restore the client before editing it");
      } else {
        await requireClient(tx, agencyId, id);
      }
      return tx.client.update({ where: { id }, data });
    }),
  );
});
app.get("/api/clients/:id/tasks", async (req, res) => {
  const clientId = idInput.parse(req.params.id);
  await requireClient(db, res.locals.user.agencyId, clientId);
  res.json(
    await db.task.findMany({
      where: { clientId },
      orderBy: { id: "asc" },
      include: { dependencies: true },
    }),
  );
});
app.post("/api/clients/:id/tasks", async (req, res) => {
  const clientId = idInput.parse(req.params.id);
  const agencyId = res.locals.user.agencyId;
  const data = taskInput.parse(req.body);
  res.status(201).json(
    await withAgencyWrite(agencyId, async (tx) => {
      await requireClient(tx, agencyId, clientId);
      return tx.task.create({
        data: { ...data, dueDate: new Date(data.dueDate), clientId },
        include: { dependencies: true },
      });
    }),
  );
});
app.patch("/api/tasks/:id", async (req, res) => {
  res.json(
    await updateTask(
      res.locals.user.agencyId,
      idInput.parse(req.params.id),
      taskStatus.parse(req.body),
    ),
  );
});
app.use((_req, res) => res.status(404).json({ error: "Route not found" }));
const errors: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({
      error: error.issues
        .map((i) => i.path.join(".") + ": " + i.message)
        .join("; "),
    });
    return;
  }
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  if (error instanceof SyntaxError) {
    res.status(400).json({ error: "Invalid JSON" });
    return;
  }
  if (error.type === "entity.too.large") {
    res.status(413).json({ error: "Request is too large" });
    return;
  }
  console.error(error);
  res.status(500).json({ error: "Unable to complete request" });
};
app.use(errors);
