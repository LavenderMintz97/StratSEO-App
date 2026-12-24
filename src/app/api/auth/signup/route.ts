import { NextResponse } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { allowAuthAttempt, hashPassword, setSessionCookie, toSafeUser } from "@/lib/auth";
import { bad, readJson } from "@/lib/api-helpers";
import { userByEmail } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await readJson(req);
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const name = String(body.name ?? "").trim();
  const company = String(body.company ?? "").trim();

  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return bad("Cross-origin request denied.", 403);
  if (process.env.VERCEL && !(await allowAuthAttempt("signup-ip", req.headers.get("x-vercel-forwarded-for") || "unknown", 8))) return bad("Too many attempts. Try again later.", 429);
  if (!(await allowAuthAttempt("signup", email))) return bad("Too many attempts. Try again later.", 429);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) return bad("Enter a valid work email address.");
  if (password.length < 12 || password.length > 256) return bad("Password must be at least 12 characters.");
  if (name.length < 2) return bad("Tell us who is running the audit.");

  if (["analyst@parasitecheck.io", "guest@parasitecheck.local"].includes(email)) return bad("This email cannot be used.");
  if (await userByEmail(email)) return bad("That email is already registered. Sign in instead.");

  const created = await db
    .insert(users)
    .values({
      email,
      name,
      company: company || null,
      role: "seo_specialist",
      passwordHash: hashPassword(password),
    })
    .returning();

  await setSessionCookie(created[0].id);
  return NextResponse.json({ ok: true, user: toSafeUser(created[0]) }, { status: 201 });
}
