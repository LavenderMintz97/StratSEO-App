import { and, asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { bad, ok, readJson, requireApiUser } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const rows = await db.select().from(projects).where(eq(projects.userId, auth.user.id)).orderBy(asc(projects.createdAt));
  return ok(rows);
}

export async function POST(req: Request) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const body = await readJson(req);
  const name = String(body.name ?? "").trim();
  if (name.length < 2) return bad("Project needs a name.");
  const created = await db
    .insert(projects)
    .values({
      userId: auth.user.id,
      name: name.slice(0, 140),
      seedDomain: String(body.seedDomain ?? "").trim() || null,
      description: String(body.description ?? "").slice(0, 2000) || null,
    })
    .returning();
  return NextResponse.json({ ok: true, data: created[0] }, { status: 201 });
}

export async function DELETE(req: Request) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isFinite(id)) return bad("Missing project id.");
  const deleted = await db.delete(projects).where(and(eq(projects.id, id), eq(projects.userId, auth.user.id))).returning({ id: projects.id });
  return ok({ deleted: deleted.length });
}
