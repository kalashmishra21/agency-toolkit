import { db } from "./db";
async function benchmark() {
  const rollback = new Error("Rollback benchmark data");
  try {
    await db.$transaction(
      async (tx) => {
        const agency = await tx.agency.create({
          data: { name: "Pagination benchmark" },
        });
        await tx.$executeRaw`INSERT INTO "Client" ("agencyId",name,status,archived)
    SELECT ${agency.id}, 'Scale client ' || i, 'active', false FROM generate_series(1,50000) i`;
        await tx.$executeRawUnsafe('ANALYZE "Client"');
        const middle = await tx.client.findFirstOrThrow({
          where: { agencyId: agency.id },
          orderBy: { id: "asc" },
          skip: 25000,
        });
        const first =
          await tx.$queryRaw`EXPLAIN (ANALYZE, FORMAT JSON) SELECT * FROM "Client"
    WHERE "agencyId"=${agency.id} AND archived=false ORDER BY id DESC LIMIT 21`;
        const deep =
          await tx.$queryRaw`EXPLAIN (ANALYZE, FORMAT JSON) SELECT * FROM "Client"
    WHERE "agencyId"=${agency.id} AND archived=false AND id < ${middle.id} ORDER BY id DESC LIMIT 21`;
        const search =
          await tx.$queryRaw`EXPLAIN (ANALYZE, FORMAT JSON) SELECT * FROM "Client"
    WHERE "agencyId"=${agency.id} AND archived=false AND name ILIKE '%49999%' ORDER BY id DESC LIMIT 21`;
        console.log(
          JSON.stringify(
            { clients: 50000, first, middle: deep, search },
            null,
            2,
          ),
        );
        throw rollback;
      },
      { timeout: 60000 },
    );
  } catch (error) {
    if (error !== rollback) throw error;
  }
}
benchmark().finally(() => db.$disconnect());
