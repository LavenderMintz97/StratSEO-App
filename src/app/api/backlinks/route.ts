import { mergeMetricProvenance } from "@/lib/provenance";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { backlinks } from "@/db/schema";
import { bad, ok, readJson, requireApiUser, validProjectAccess } from "@/lib/api-helpers";
import {
  buildBacklinkPatch,
  clusterFor,
  listBacklinks,
  networkClusters,
  pbnInputsFromRow,
  recordScan,
  rescoreAllBacklinks,
  type BacklinkRow,
} from "@/lib/repo";
import { scoreBacklink } from "@/lib/scoring";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const sp = new URL(req.url).searchParams;
  const rows = await listBacklinks(auth.user.id, {
    q: sp.get("q") ?? undefined,
    status: sp.get("status") ?? undefined,
    verdict: sp.get("verdict") ?? undefined,
    rel: sp.get("rel") ?? undefined,
  });
  return ok(rows);
}

export async function POST(req: Request) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const body = await readJson(req);
  if (!(await validProjectAccess(body.projectId, auth.user.id))) return bad("Project is not in your workspace.", 403);
  const patch = buildBacklinkPatch(body);
  if (!patch.sourceUrl) return bad("Source URL of the referring page is required.");
  if (!patch.targetUrl) return bad("Target URL (the page receiving the link) is required.");

  const dup = await db
    .select({ id: backlinks.id })
    .from(backlinks)
    .where(and(eq(backlinks.userId, auth.user.id), eq(backlinks.sourceUrl, patch.sourceUrl), eq(backlinks.targetUrl, patch.targetUrl)))
    .limit(1);
  if (dup.length) return bad("That source → target pair is already tracked.");

  const values = { ...patch, metricProvenance: mergeMetricProvenance(null, patch, "manual", "analyst-entered"), userId: auth.user.id, source: "manual" } as unknown as BacklinkRow;
  const clusters = await networkClusters(auth.user.id);
  const res = scoreBacklink(pbnInputsFromRow(values, clusterFor(values, clusters), null));

  const created = await db
    .insert(backlinks)
    .values({
      ...(values as typeof backlinks.$inferInsert),
      score: res.score,
      verdict: res.verdict,
      factors: res.factors,
      flags: res.factors.filter((f) => f.severity === "high").map((f) => f.label),
    })
    .returning();

  const row = created[0];
  await recordScan({
    userId: auth.user.id,
    entityType: "backlink",
    entityId: row.id,
    entityLabel: row.sourceDomain,
    kind: "quick",
    score: res.score,
    verdict: res.verdict,
    summary: `Backlink logged from ${row.sourceDomain} → ${row.targetDomain} across ${res.factors.length} scored signals.`,
    findings: { factors: res.factors, recommendations: res.recommendations },
  });

  // A new row changes network topology — the whole graph gets re-scored.
  await rescoreAllBacklinks(auth.user.id);
  return ok(row);
}

export async function DELETE(req: Request) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const body = await readJson(req);
  if (!(await validProjectAccess(body.projectId, auth.user.id))) return bad("Project is not in your workspace.", 403);
  const ids = Array.isArray(body.ids) ? (body.ids as unknown[]).map(Number).filter((n) => Number.isFinite(n)) : [];
  if (!ids.length) return bad("Provide an array of ids to delete.");
  let count = 0;
  for (const id of ids) {
    const deleted = await db
      .delete(backlinks)
      .where(and(eq(backlinks.id, id), eq(backlinks.userId, auth.user.id)))
      .returning({ id: backlinks.id });
    count += deleted.length;
  }
  await rescoreAllBacklinks(auth.user.id);
  return ok({ deleted: count });
}


