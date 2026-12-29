import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { backlinks, mcpConnections, parasiteTargets } from '@/db/schema';
import { bad, ok, readJson, requireApiUser } from '@/lib/api-helpers';
import { buildToolPlan, extractMetrics, fetchAhrefsMetrics } from '@/lib/mcp';
import { openToken } from '@/lib/secrets';
import { rescoreBacklink, rescoreParasite, recordScan } from '@/lib/repo';
import { ipBlockOf } from '@/lib/scoring';
import { mergeMetricProvenance } from '@/lib/provenance';
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const auth = await requireApiUser(); if ('error' in auth) return auth.error;
  const body = await readJson(req);
  const id = Number(body.id);
  if (!Number.isSafeInteger(id) || id < 1 || !['parasite', 'backlink'].includes(String(body.entity))) return bad('Select a saved publisher or backlink.');
  const isParasite = body.entity === 'parasite';
  const row = isParasite
    ? (await db.select().from(parasiteTargets).where(and(eq(parasiteTargets.id, id), eq(parasiteTargets.userId, auth.user.id))).limit(1))[0]
    : (await db.select().from(backlinks).where(and(eq(backlinks.id, id), eq(backlinks.userId, auth.user.id))).limit(1))[0];
  if (!row) return bad('Record not found in your workspace.', 404);
  const domain = 'rootDomain' in row ? row.rootDomain : row.sourceDomain;
  try {
    const isImport = body.metrics !== undefined;
    let metrics;
    if (isImport) {
      if (JSON.stringify(body.metrics).length > 500_000) return bad('Import is too large. Paste the single-domain JSON result.');
      metrics = extractMetrics(body.metrics, domain);
    } else {
      const [connection] = await db.select().from(mcpConnections).where(and(eq(mcpConnections.userId, auth.user.id), eq(mcpConnections.vendor, 'ahrefs_api'), eq(mcpConnections.enabled, true))).orderBy(desc(mcpConnections.id)).limit(1);
      const token = connection?.authToken ? openToken(connection.authToken) : undefined;
      if (!token) return bad('No Ahrefs API key connected. Configure a v3 key under Ahrefs integration, or import metrics from your MCP client. No simulated metrics will be written.', 409);
      metrics = await fetchAhrefsMetrics(token, domain);
    }
    const source = isImport ? 'ahrefs-import' : 'ahrefs-api';
    const patch = { dr: metrics.dr === undefined ? undefined : String(metrics.dr), ur: metrics.ur === undefined ? undefined : String(metrics.ur), referringDomains: metrics.refdomains === undefined ? undefined : String(metrics.refdomains), monthlyTraffic: metrics.traffic === undefined ? undefined : String(metrics.traffic), source, updatedAt: new Date() };
    const metricProvenance = mergeMetricProvenance(row.metricProvenance, patch, source, 'domain and subdomains');
    if (isParasite) await db.update(parasiteTargets).set({ ...patch, metricProvenance }).where(eq(parasiteTargets.id, id));
    else await db.update(backlinks).set({ ...patch, metricProvenance, ...(metrics.ip ? { ipBlock: ipBlockOf(metrics.ip) } : {}) }).where(eq(backlinks.id, id));
    const updated = isParasite ? await rescoreParasite(id, auth.user.id) : await rescoreBacklink(id, auth.user.id);
    const note = isImport ? 'User-imported Ahrefs MCP/API metrics applied. Import provenance is not independently verified.' : 'Live Ahrefs API v3 metrics applied.';
    await recordScan({ userId: auth.user.id, entityType: isParasite ? 'parasite' : 'backlink', entityId: id, entityLabel: domain, kind: 'ahrefs', score: updated?.score ?? 0, verdict: updated?.verdict ?? 'unscored', summary: note, findings: { metrics, source } });
    return ok({ entity: body.entity, record: updated, metrics, mode: isImport ? 'import' : 'api', note });
  } catch (error) { return bad(error instanceof Error ? error.message : 'Metric sync failed. No simulated data was written.', 422); }
}
export async function GET(req: Request) {
  const auth = await requireApiUser(); if ('error' in auth) return auth.error;
  const domain = new URL(req.url).searchParams.get('domain') || 'example.com';
  return ok({ domain, calls: buildToolPlan(domain) });
}
