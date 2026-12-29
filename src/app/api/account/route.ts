import { eq } from "drizzle-orm";
import { db } from "@/db";
import { backlinks, mcpConnections, parasiteTargets, projects, scans, users, authSessions, checkerResults, mfaChallenges } from "@/db/schema";
import { bad, ok, readJson, requireApiUser } from "@/lib/api-helpers";
import { allowAuthAttempt, hashPassword, verifyPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const body = await readJson(req);
  const patch: Partial<typeof users.$inferInsert> = {};
  if (typeof body.name === "string" && body.name.trim().length > 1) patch.name = body.name.trim().slice(0, 120);
  if (typeof body.company === "string") patch.company = body.company.trim().slice(0, 120) || null;
  if (typeof body.role === "string") patch.role = body.role.slice(0, 40);
  if (Object.keys(patch).length) await db.update(users).set(patch).where(eq(users.id, auth.user.id));
  return ok(patch);
}

/** body: { action: "password", current, next } | { action: "purge" } */
export async function POST(req: Request) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const body = await readJson(req);

  if (body.action === "password") {
    const current = String(body.current ?? "");
    const next = String(body.next ?? "");
    if (next.length < 12 || next.length > 256) return bad("New password must be 12 to 256 characters.");
    if (!(await allowAuthAttempt("password", String(auth.user.id)))) return bad("Too many attempts. Try again later.", 429);
    const row = (await db.select().from(users).where(eq(users.id, auth.user.id)).limit(1))[0];
    if (!row || !verifyPassword(current, row.passwordHash)) return bad("Current password is incorrect.", 403);
    await db.update(users).set({ passwordHash: hashPassword(next) }).where(eq(users.id, auth.user.id));
    await db.delete(authSessions).where(eq(authSessions.userId, auth.user.id));
    await db.delete(mfaChallenges).where(eq(mfaChallenges.userId, auth.user.id));
    return ok({ rotated: true, signInAgain: true });
  }

  if (body.action === "purge") {
    if (String(body.confirm ?? "") !== "PURGE") return bad("Type PURGE to confirm deletion of all audited data.");
    await Promise.all([
      db.delete(parasiteTargets).where(eq(parasiteTargets.userId, auth.user.id)),
      db.delete(backlinks).where(eq(backlinks.userId, auth.user.id)),
      db.delete(scans).where(eq(scans.userId, auth.user.id)),
      db.delete(checkerResults).where(eq(checkerResults.userId, auth.user.id)),
      db.delete(mcpConnections).where(eq(mcpConnections.userId, auth.user.id)),
      db.delete(projects).where(eq(projects.userId, auth.user.id)),
    ]);
    return ok({ purged: true });
  }

  return bad("Unknown account action.");
}
