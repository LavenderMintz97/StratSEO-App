import { mergeMetricProvenance } from "@/lib/provenance";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { parasiteTargets } from "@/db/schema";
import { bad, ok, readJson, requireApiUser, validProjectAccess } from "@/lib/api-helpers";
import { buildParasitePatch, listParasite, parasiteInputsFromRow, recordScan, type ParasiteRow } from "@/lib/repo";
import { parasiteVerdict, runThoroughScan, scoreParasite } from "@/lib/scoring";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const sp = new URL(req.url).searchParams;
  const rows = await listParasite(auth.user.id, {
    q: sp.get("q") ?? undefined,
    status: sp.get("status") ?? undefined,
    verdict: sp.get("verdict") ?? undefined,
    category: sp.get("category") ?? undefined,
  });
  return ok(rows);
}

export async function POST(req: Request) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const body = await readJson(req);
  if (!(await validProjectAccess(body.projectId, auth.user.id))) return bad("Project is not in your workspace.", 403);
  if (typeof body.url !== "string" || !body.url.trim()) return bad("A public URL is required.");
  const patch = buildParasitePatch(body);
  if (!patch.url) return bad("A target URL or root domain is required.");

  const existing = await db
    .select({ id: parasiteTargets.id })
    .from(parasiteTargets)
    .where(and(eq(parasiteTargets.userId, auth.user.id), eq(parasiteTargets.rootDomain, patch.rootDomain)))
    .limit(1);
  if (existing.length) return bad(`${patch.rootDomain} is already tracked in this workspace.`);

  let live = null;
  try {
    live = body.deepScan === true ? await runThoroughScan(patch.url as string) : null;
  } catch (error) {
    return bad(error instanceof Error ? error.message : "Crawl failed. No record was created.", 422);
  }
  const values = { ...patch, metricProvenance: mergeMetricProvenance(null, patch, "manual", "analyst-entered"), userId: auth.user.id, source: "manual" } as typeof parasiteTargets.$inferInsert;
  const res = scoreParasite(parasiteInputsFromRow(values as unknown as ParasiteRow, live));

  const created = await db
    .insert(parasiteTargets)
    .values({
      ...values,
      score: res.score,
      verdict: res.verdict,
      factors: res.factors,
      recommendations: res.recommendations,
      live: live ?? null,
      lastScannedAt: live ? new Date() : null,
    })
    .returning();

  const row = created[0];
  await recordScan({
    userId: auth.user.id,
    entityType: "parasite",
    entityId: row.id,
    entityLabel: row.rootDomain,
    kind: live ? "thorough" : "quick",
    score: res.score,
    verdict: res.verdict,
    summary: live
      ? `Created with deep crawl of ${live.finalUrl} (${live.status ?? "n/a"}, ${live.wordCount} words).`
      : "Created from manual metric entry — deep crawl pending.",
    findings: { factors: res.factors, recommendations: res.recommendations },
  });

  return NextResponse.json({ ok: true, data: row }, { status: 201 });
}
