import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { backlinks } from '@/db/schema';
import { bad, ok, requireApiUser } from '@/lib/api-helpers';
import { runChecker } from '@/lib/checker-engine';
import { saveCheckedResult } from '@/lib/checker-store';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if ('error' in auth) return auth.error;
  const { id } = await ctx.params;
  if (!Number.isInteger(Number(id))) return bad('Invalid backlink ID.');
  const [row] = await db.select().from(backlinks).where(and(eq(backlinks.id, Number(id)), eq(backlinks.userId, auth.user.id))).limit(1);
  if (!row) return bad('Backlink not found.', 404);
  try {
    const peers = await db.select({ sourceDomain: backlinks.sourceDomain, ipBlock: backlinks.ipBlock }).from(backlinks).where(eq(backlinks.userId, auth.user.id));
    const result = await runChecker(row.sourceUrl, 'backlink', row.targetUrl, peers);
    const saved = await saveCheckedResult(result, auth.user.id);
    const [backlink] = await db.select().from(backlinks).where(eq(backlinks.id, saved.id));
    return ok({ backlink, result, live: result.live, linkState: result.backlink });
  } catch (error) { return bad(error instanceof Error ? error.message : 'Check failed. Stored evidence has not been replaced.', 422); }
}
