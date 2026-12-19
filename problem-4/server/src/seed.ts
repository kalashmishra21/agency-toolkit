import { db } from "./db";
import { hashPassword } from "./auth";
async function seed() {
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 12)
    throw new Error("Set SEED_PASSWORD to at least 12 characters");
  for (const [email, name] of [
    ["alex@studio.test", "North Studio"],
    ["sam@agency.test", "South Agency"],
  ]) {
    const existing = await db.user.findUnique({ where: { email } });
    if (existing) continue;
    await db.agency.create({
      data: {
        name,
        users: {
          create: { email, passwordHash: await hashPassword(password) },
        },
      },
    });
  }
  console.log("Demo agencies ready");
}
seed().finally(() => db.$disconnect());
