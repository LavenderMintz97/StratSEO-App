import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import { and, eq, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { authSessions, users } from "@/db/schema";

const COOKIE = "pc_session";
const MAX_AGE = 60 * 60 * 24 * 7;

export type SessionUser = {
  id: number;
  email: string;
  name: string;
  company: string | null;
  role: string;
};

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const derived = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export async function setSessionCookie(userId: number) {
  const token = randomBytes(32).toString("base64url");
  await db.insert(authSessions).values({ tokenHash: digest(token), userId, expiresAt: new Date(Date.now() + MAX_AGE * 1000) });
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/", maxAge: MAX_AGE });
}
export async function clearSessionCookie() {
  const store = await cookies(); const token = store.get(COOKIE)?.value;
  if (token) await db.delete(authSessions).where(eq(authSessions.tokenHash, digest(token)));
  store.set(COOKIE, "", { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 0 });
}
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || !/^[a-zA-Z0-9_-]{43}$/.test(token)) return null;
  const [row] = await db.select({ id: users.id, email: users.email, name: users.name, company: users.company, role: users.role })
    .from(authSessions).innerJoin(users, eq(users.id, authSessions.userId))
    .where(and(eq(authSessions.tokenHash, digest(token)), gt(authSessions.expiresAt, new Date()))).limit(1);
  if (!row || row.role === "guest" || row.email === "analyst@parasitecheck.io" || row.email === "guest@parasitecheck.local") return null;
  return row;
});
export async function allowAuthAttempt(scope: string, identity: string, max = 8): Promise<boolean> {
  const key = digest(scope + ':' + identity);
  const now = Date.now(), expires = now + 15 * 60_000;
  const rows = await db.all<{attempts:number}>(sql`INSERT INTO auth_attempts (key, attempts, expires_at) VALUES (${key}, 1, ${expires})
    ON CONFLICT (key) DO UPDATE SET attempts = CASE WHEN auth_attempts.expires_at < ${now} THEN 1 ELSE auth_attempts.attempts + 1 END,
    expires_at = CASE WHEN auth_attempts.expires_at < ${now} THEN ${expires} ELSE auth_attempts.expires_at END RETURNING attempts`);
  return Number(rows[0]?.attempts) <= max;
}

/** Public user record for API responses (never includes the hash). */
export type SafeUser = SessionUser & { createdAt: Date };

export function toSafeUser(u: typeof users.$inferSelect): SafeUser {
  return { id: u.id, email: u.email, name: u.name, company: u.company, role: u.role, createdAt: u.createdAt };
}

