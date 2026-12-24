import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { parasiteTargets } from '@/db/schema';
import { bad, ok, requireApiUser } from '@/lib/api-helpers';
import { runChecker } from '@/lib/checker-engine';
import { saveCheckedResult } from '@/lib/checker-store';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if ('error' in auth) return auth.error;
  const { id } = await ctx.params;
  if (!Number.isInteger(Number(id))) return bad('Invalid target ID.');
  const [row] = await db.select().from(parasiteTargets).where(and(eq(parasiteTargets.id, Number(id)), eq(parasiteTargets.userId, auth.user.id))).limit(1);
  if (!row) return bad('Target not found.', 404);
  try {
    const result = await runChecker(row.url, 'parasite');
    const saved = await saveCheckedResult(result, auth.user.id);
    const [target] = await db.select().from(parasiteTargets).where(eq(parasiteTargets.id, saved.id));
    return ok({ target, result, live: result.live });
  } catch (error) { return bad(error instanceof Error ? error.message : 'Crawl failed. Stored evidence has not been replaced.', 422); }
}
