import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { db, HttpError } from "./db";
function derive(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = await derive(password, salt);
  return salt + ":" + hash.toString("hex");
}
async function checkPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  const candidate = await derive(password, salt);
  return timingSafeEqual(candidate, Buffer.from(hash, "hex"));
}
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const cookieOptions = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};
function tokenFrom(cookie = "") {
  return cookie
    .split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith("session="))
    ?.slice(8);
}
export const requireSession: RequestHandler = async (req, res, next) => {
  const token = tokenFrom(req.headers.cookie);
  const session = token
    ? await db.session.findUnique({
        where: { tokenHash: digest(token) },
        include: { user: { include: { agency: true } } },
      })
    : null;
  if (!session || session.expiresAt <= new Date())
    throw new HttpError(401, "Please sign in");
  res.locals.user = session.user;
  next();
};
export const auth = Router();
const attempts = new Map<string, { count: number; until: number }>();
auth.post("/login", async (req, res) => {
  const key = req.ip ?? "local";
  const now = Date.now();
  for (const [ip, entry] of attempts)
    if (entry.until <= now) attempts.delete(ip);
  const entry = attempts.get(key) ?? { count: 0, until: now + 15 * 60_000 };
  if (entry.count >= 10)
    throw new HttpError(
      429,
      "Too many login attempts. Try again in 15 minutes.",
    );
  entry.count++;
  attempts.set(key, entry);
  const { email, password } = z
    .object({ email: z.email().max(254), password: z.string().min(1).max(200) })
    .parse(req.body);
  const user = await db.user.findUnique({
    where: { email: email.toLowerCase() },
    include: { agency: true },
  });
  const fallback = "00000000000000000000000000000000:" + "00".repeat(64);
  const valid = await checkPassword(password, user?.passwordHash ?? fallback);
  if (!user || !valid)
    throw new HttpError(401, "Email or password is incorrect");
  attempts.delete(key);
  await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  const token = randomBytes(32).toString("hex");
  await db.session.create({
    data: {
      tokenHash: digest(token),
      userId: user.id,
      expiresAt: new Date(now + 8 * 60 * 60_000),
    },
  });
  res.cookie("session", token, { ...cookieOptions, maxAge: 8 * 60 * 60_000 });
  res.json({ email: user.email, agency: user.agency.name });
});
auth.get("/me", requireSession, (_req, res) =>
  res.json({
    email: res.locals.user.email,
    agency: res.locals.user.agency.name,
  }),
);
auth.post("/logout", async (req, res) => {
  const token = tokenFrom(req.headers.cookie);
  if (token)
    await db.session.deleteMany({ where: { tokenHash: digest(token) } });
  res.clearCookie("session", cookieOptions).json({ ok: true });
});
