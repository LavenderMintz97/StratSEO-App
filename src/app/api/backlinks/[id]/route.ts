import { assessEvidence } from "@/lib/assessment";
import { mergeMetricProvenance } from "@/lib/provenance";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { backlinks, projects, scans } from "@/db/schema";
import { bad, ok, readJson, requireApiUser, validProjectAccess } from "@/lib/api-helpers";
import { buildBacklinkPatch, networkClusters, rescoreAllBacklinks, rescoreBacklink } from "@/lib/repo";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const find = async (id: number, userId: number) =>
  (await db.select().from(backlinks).where(and(eq(backlinks.id, id), eq(backlinks.userId, userId))).limit(1))[0] ?? null;

export async function GET(_req: Request, ctx: Ctx) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  const row = await find(Number(id), auth.user.id);
  if (!row) return bad("Backlink not found.", 404);
  const history = await db
    .select()
    .from(scans)
    .where(and(eq(scans.userId, auth.user.id), eq(scans.entityType, "backlink"), eq(scans.entityId, row.id)))
    .orderBy(desc(scans.createdAt))
    .limit(20);
  const clusters = await networkClusters(auth.user.id);
  const siblings = row.ipBlock ? clusters.byIp.get(row.ipBlock) ?? [] : [];
  const templateSiblings = row.templateHash ? clusters.byTemplate.get(row.templateHash) ?? [] : [];
  const project = row.projectId ? (await db.select().from(projects).where(eq(projects.id, row.projectId)).limit(1))[0] ?? null : null;
  return ok({ backlink: { ...row, ...assessEvidence((row.metrics as {live?:unknown}|null)?.live) }, history, siblings: Array.from(new Set(siblings)), templateSiblings: Array.from(new Set(templateSiblings)), project });
}

export async function PATCH(req: Request, ctx: Ctx) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  const existing = await find(Number(id), auth.user.id);
  if (!existing) return bad("Backlink not found.", 404);
  const body = await readJson(req);
  if (!(await validProjectAccess(body.projectId, auth.user.id))) return bad("Project is not in your workspace.", 403);
  const patch = buildBacklinkPatch(body);
  await db.update(backlinks).set({ ...patch, metricProvenance: mergeMetricProvenance(existing.metricProvenance, patch, "manual", "analyst-entered", new Date().toISOString(), existing), updatedAt: new Date() }).where(eq(backlinks.id, existing.id));
  const updated = await rescoreBacklink(existing.id, auth.user.id);
  await rescoreAllBacklinks(auth.user.id); // cluster topology may have changed
  return ok(updated);
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  const existing = await find(Number(id), auth.user.id);
  if (!existing) return bad("Backlink not found.", 404);
  await db.delete(backlinks).where(eq(backlinks.id, existing.id));
  await db.delete(scans).where(and(eq(scans.userId, auth.user.id), eq(scans.entityType, "backlink"), eq(scans.entityId, existing.id)));
  await rescoreAllBacklinks(auth.user.id);
  return ok({ deleted: existing.id });
}
