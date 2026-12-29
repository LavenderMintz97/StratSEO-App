import { assessEvidence } from "@/lib/assessment";
import { mergeMetricProvenance } from "@/lib/provenance";
import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { parasiteTargets, projects, scans } from "@/db/schema";
import { bad, ok, readJson, requireApiUser, validProjectAccess } from "@/lib/api-helpers";
import { buildParasitePatch, rescoreParasite } from "@/lib/repo";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const find = async (id: number, userId: number) =>
  (await db.select().from(parasiteTargets).where(and(eq(parasiteTargets.id, id), eq(parasiteTargets.userId, userId))).limit(1))[0] ?? null;

export async function GET(_req: Request, ctx: Ctx) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  const row = await find(Number(id), auth.user.id);
  if (!row) return bad("Target not found.", 404);
  const history = await db
    .select()
    .from(scans)
    .where(and(eq(scans.userId, auth.user.id), eq(scans.entityType, "parasite"), eq(scans.entityId, row.id)))
    .orderBy(desc(scans.createdAt))
    .limit(20);
  const project = row.projectId
    ? (await db.select().from(projects).where(eq(projects.id, row.projectId)).limit(1))[0] ?? null
    : null;
  return ok({ target: { ...row, ...assessEvidence(row.live) }, history, project });
}

export async function PATCH(req: Request, ctx: Ctx) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  const existing = await find(Number(id), auth.user.id);
  if (!existing) return bad("Target not found.", 404);

  const body = await readJson(req);
  if (!(await validProjectAccess(body.projectId, auth.user.id))) return bad("Project is not in your workspace.", 403);
  const patch = buildParasitePatch(body, existing);
  const merged = { ...existing, ...patch } as typeof parasiteTargets.$inferSelect;
  await db
    .update(parasiteTargets)
    .set({ ...patch, metricProvenance: mergeMetricProvenance(existing.metricProvenance, patch, "manual", "analyst-entered", new Date().toISOString(), existing), updatedAt: new Date() })
    .where(eq(parasiteTargets.id, existing.id));

  const updated = await rescoreParasite(existing.id, auth.user.id);
  return ok(updated ?? merged);
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  const existing = await find(Number(id), auth.user.id);
  if (!existing) return bad("Target not found.", 404);
  await db.delete(parasiteTargets).where(eq(parasiteTargets.id, existing.id));
  await db.delete(scans).where(and(eq(scans.userId, auth.user.id), eq(scans.entityType, "parasite"), eq(scans.entityId, existing.id)));
  return NextResponse.json({ ok: true, deleted: existing.id });
}
