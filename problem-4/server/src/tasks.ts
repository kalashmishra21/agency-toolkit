import { Prisma } from "@prisma/client";
import { db, HttpError } from "./db";
export async function withAgencyWrite<T>(
  agencyId: number,
  operation: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  return db.$transaction(async (tx) => {
    // Serializing writes per agency prevents concurrent dependency edits from creating cycles.
    await tx.$queryRaw`SELECT id FROM "Agency" WHERE id = ${agencyId} FOR UPDATE`;
    return operation(tx);
  });
}
export async function requireClient(
  tx: Prisma.TransactionClient,
  agencyId: number,
  clientId: number,
) {
  const client = await tx.client.findFirst({
    where: { id: clientId, agencyId, archived: false },
  });
  if (!client) throw new HttpError(404, "Client not found");
  return client;
}
export async function updateTask(
  agencyId: number,
  id: number,
  data: { status?: string; dependencyIds?: number[] },
) {
  return withAgencyWrite(agencyId, async (tx) => {
    const task = await tx.task.findFirst({
      where: { id, client: { agencyId, archived: false } },
    });
    if (!task) throw new HttpError(404, "Task not found");
    const tasks = await tx.task.findMany({
      where: { clientId: task.clientId },
      include: { dependencies: true },
    });
    const byId = new Map(tasks.map((t) => [t.id, t]));
    const dependencies =
      data.dependencyIds ??
      byId.get(id)!.dependencies.map((d) => d.prerequisiteId);
    if (new Set(dependencies).size !== dependencies.length)
      throw new HttpError(400, "Dependencies must be unique");
    if (dependencies.some((dep) => !byId.has(dep)))
      throw new HttpError(400, "Dependencies must belong to this client");
    const pending = [...dependencies];
    const visited = new Set<number>();
    while (pending.length) {
      const current = pending.pop()!;
      if (current === id)
        throw new HttpError(409, "Dependencies cannot form a cycle");
      if (visited.has(current)) continue;
      visited.add(current);
      pending.push(
        ...byId.get(current)!.dependencies.map((d) => d.prerequisiteId),
      );
    }
    const status = data.status ?? task.status;
    if (
      status !== "todo" &&
      dependencies.some((dep) => byId.get(dep)!.status !== "done")
    )
      throw new HttpError(
        409,
        "Complete all dependencies before starting or completing this task",
      );
    if (
      status !== "done" &&
      tasks.some(
        (t) =>
          t.status !== "todo" &&
          t.dependencies.some((d) => d.prerequisiteId === id),
      )
    )
      throw new HttpError(
        409,
        "An active or completed task depends on this task",
      );
    if (data.dependencyIds) {
      await tx.dependency.deleteMany({ where: { taskId: id } });
      await tx.dependency.createMany({
        data: dependencies.map((prerequisiteId) => ({
          taskId: id,
          prerequisiteId,
        })),
      });
    }
    return tx.task.update({
      where: { id },
      data: { status },
      include: { dependencies: true },
    });
  });
}
