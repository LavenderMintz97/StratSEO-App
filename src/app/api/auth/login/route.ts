import { eq } from "drizzle-orm";
import { db } from "@/db";
import { mfaSettings } from "@/db/schema";
import { startMfaChallenge } from "@/lib/mfa";
import { NextResponse } from "next/server";
import { allowAuthAttempt, setSessionCookie, toSafeUser, verifyPassword } from "@/lib/auth";
import { bad, readJson } from "@/lib/api-helpers";
import { userByEmail } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await readJson(req);
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return bad("Cross-origin request denied.", 403);
  if (process.env.VERCEL && !(await allowAuthAttempt("login-ip", req.headers.get("x-vercel-forwarded-for") || "unknown", 60))) return bad("Too many attempts. Try again later.", 429);
  if (!email || password.length > 256 || !(await allowAuthAttempt("login", email))) return bad("Too many attempts. Try again later.", 429);
  const user = await userByEmail(email);
  if (!user || user.role === "guest" || ["analyst@parasitecheck.io", "guest@parasitecheck.local"].includes(email) || !verifyPassword(password, user.passwordHash)) {
    return bad("Email or password is incorrect.", 401);
  }
  const [mfa] = await db.select({enabled:mfaSettings.enabled}).from(mfaSettings).where(eq(mfaSettings.userId,user.id)).limit(1);
  if(mfa?.enabled){await startMfaChallenge(user.id);return NextResponse.json({ok:true,mfaRequired:true});}
  await setSessionCookie(user.id);
  return NextResponse.json({ ok: true, user: toSafeUser(user) });
}
