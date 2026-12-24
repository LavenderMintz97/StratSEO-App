import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { getCurrentUser, type SessionUser } from "./auth";

export async function requireApiUser(): Promise<{ user: SessionUser } | { error: NextResponse }> {
  const h = await headers(); const origin = h.get("origin");
  if (origin) { try { if (new URL(origin).host !== h.get("host")) return { error: NextResponse.json({ error: "Cross-origin request denied." }, { status: 403 }) }; } catch { return { error: NextResponse.json({ error: "Invalid origin." }, { status: 403 }) }; } }
  const user = await getCurrentUser();
  if (!user) return { error: NextResponse.json({ error: "Authentication required." }, { status: 401 }) };
  return { user };
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = (await req.json()) as unknown;
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
export const ok = (data: unknown) => NextResponse.json({ ok: true, data });

export async function validProjectAccess(value: unknown, userId: number): Promise<boolean> {
  if (value === null || value === undefined || value === "") return true;
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) return false;
  const rows = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.id, id), eq(projects.userId, userId))).limit(1);
  return rows.length === 1;
}
