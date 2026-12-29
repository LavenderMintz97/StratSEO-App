import { compareObservation, type Observation } from "./monitoring";
import { and, eq, gt, sql } from 'drizzle-orm';
import { db } from '@/db';
import { backlinks, checkerResults, parasiteTargets, scans } from '@/db/schema';
import type { CheckerResult } from './checker-types';

// Shared storage keeps checks and rate limits available across serverless instances.
export async function allowCheck(key: string, max = 15) {
  const result = await db.execute(sql`INSERT INTO auth_attempts (key, attempts, expires_at) VALUES (${key}, 1, now() + interval '10 minutes')
    ON CONFLICT (key) DO UPDATE SET attempts = CASE WHEN auth_attempts.expires_at < now() THEN 1 ELSE auth_attempts.attempts + 1 END,
    expires_at = CASE WHEN auth_attempts.expires_at < now() THEN now() + interval '10 minutes' ELSE auth_attempts.expires_at END RETURNING attempts`);
  return Number(result.rows[0]?.attempts) <= max;
}
export async function rememberCheck(result: CheckerResult, userId: number) {
  await db.insert(checkerResults).values({id:result.id,userId,result,expiresAt:new Date(Date.now()+30*60_000)});
}
export async function saveCachedCheck(id:string,userId:number) {
  return db.transaction(async tx => {
    const [row] = await tx.select().from(checkerResults).where(and(eq(checkerResults.id,id),eq(checkerResults.userId,userId),gt(checkerResults.expiresAt,new Date()))).for('update').limit(1);
    if (!row) return null;
    const result = row.result as CheckerResult;
    if (result.saved) return result.saved;
    const saved = await persistCheckedResult(tx,result,userId);
    await tx.update(checkerResults).set({result:{...result,saved}}).where(eq(checkerResults.id,id));
    return saved;
  });
}
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Only server-created evidence is accepted. Client-submitted scores are never trusted. */
export async function saveCheckedResult(result: CheckerResult, userId: number): Promise<NonNullable<CheckerResult['saved']>> {
  return db.transaction(tx => persistCheckedResult(tx,result,userId));
}
async function persistCheckedResult(tx: Transaction, result: CheckerResult, userId: number): Promise<NonNullable<CheckerResult['saved']>> {
  const factors = result.checks.map(c => ({ key: c.id, label: c.title, impact: c.points > 0 ? 100 : 0, weight: c.points, points: c.points, detail: c.detail, severity: c.status === 'review' ? 'medium' : c.status === 'pass' ? 'low' : 'info' }));
  const recommendations = result.checks.filter(c => c.status === 'review').map(c => c.detail);
  if (!recommendations.length) recommendations.push('No elevated on-page signals observed. Validate domain history and editorial relevance before approving a placement.');
    let entityId: number;
    if (result.mode === 'parasite') {
      const [existing] = await tx.select().from(parasiteTargets).where(and(eq(parasiteTargets.userId, userId), eq(parasiteTargets.rootDomain, result.domain))).limit(1);
      const values = { name: result.live.title?.slice(0, 150) || result.domain, url: result.url, rootDomain: result.domain, cms: result.live.cmsGuess, commentsOpen: result.live.hasCommentForm, guestPosts: result.live.clusterHits.length > 0, score: result.score, verdict: result.verdict, factors, recommendations, live: result.live, source: 'live-crawl', lastScannedAt: new Date(), updatedAt: new Date() };
      const [row] = existing
        ? await tx.update(parasiteTargets).set(values).where(eq(parasiteTargets.id, existing.id)).returning({ id: parasiteTargets.id })
        : await tx.insert(parasiteTargets).values({ ...values, userId, category: 'website' }).returning({ id: parasiteTargets.id });
      entityId = row.id;
    } else {
      const targetUrl = result.targetUrl!;
      const [existing] = await tx.select().from(backlinks).where(and(eq(backlinks.userId, userId), eq(backlinks.sourceUrl, result.url), eq(backlinks.targetUrl, targetUrl))).limit(1);
      const link = result.backlink?.matches[0];
      const priorMetrics = (existing?.metrics ?? {}) as {monitoring?:{last?:Observation}};
      const monitoring = compareObservation(result, priorMetrics.monitoring?.last ?? null, existing?.anchorText ?? "");
      const values = { sourceUrl: result.url, sourceDomain: result.domain, targetUrl, targetDomain: new URL(targetUrl).hostname.replace(/^www\./, ''), anchorText: link?.anchor ?? '', anchorType: 'unknown', placement: link?.placement ?? 'unknown', rel: link?.rel ?? 'unknown', cms: result.live.cmsGuess, ipBlock: result.network.ipBlock, indexed: null, siteWide: null, score: result.score, verdict: result.verdict, factors, flags: result.checks.filter(c => c.status === 'review').map(c => c.title), source: 'live-crawl', metrics: { ...priorMetrics, monitoring, live: result.live, recommendations, checker: result, linkState: { found: result.backlink?.found ?? false, inAnchorCount: result.backlink?.matches.length ?? 0, context: result.live.title } }, lastCheckedAt: new Date(), updatedAt: new Date() };
      const [row] = existing
        ? await tx.update(backlinks).set(values).where(eq(backlinks.id, existing.id)).returning({ id: backlinks.id })
        : await tx.insert(backlinks).values({ ...values, userId, status: result.backlink?.found ? 'live' : 'candidate' }).returning({ id: backlinks.id });
      entityId = row.id;
    }
    await tx.insert(scans).values({ userId, entityType: result.mode === 'parasite' ? 'parasite' : 'backlink', entityId, entityLabel: result.domain, kind: 'thorough', score: result.score, verdict: result.verdict, summary: `Live HTML check: HTTP ${result.live.status}; ${result.checks.length} evidence checks; ${result.live.wordCount} visible words. ${result.backlink ? (result.backlink.found ? 'Target link verified.' : 'Target link not found in HTML.') : 'Page-level heuristic, not a domain-wide guarantee.'}`, findings: result });
    return { id: entityId, href: `/app/${result.mode === 'parasite' ? 'parasite' : 'backlinks'}/${entityId}` };
}
