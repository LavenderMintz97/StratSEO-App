import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { backlinks } from '@/db/schema';
import { bad, ok, readJson, requireApiUser } from '@/lib/api-helpers';
import { runChecker } from '@/lib/checker-engine';
import { allowCheck, rememberCheck, saveCheckedResult } from '@/lib/checker-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request) {
  if (!(req.headers.get('content-type') ?? '').includes('application/json')) return bad('Send the URL as JSON.', 415);
  const body = await readJson(req);
  if (typeof body.url !== 'string' || !body.url.trim()) return bad('Enter a public URL to check.');
  if (body.mode !== 'parasite' && body.mode !== 'backlink') return bad('Choose the parasite or backlink checker.');
  const auth = await requireApiUser();
  if ('error' in auth) return auth.error;
  const user = auth.user;
  if (!(await allowCheck(`checker:user:${user.id}`, 60))) return bad('Scan limit reached. Please wait 10 minutes before starting another check.', 429);
  try {
    const peers = await db.select({ sourceDomain: backlinks.sourceDomain, ipBlock: backlinks.ipBlock }).from(backlinks).where(eq(backlinks.userId, user.id));
    const result = await runChecker(body.url, body.mode, typeof body.targetUrl === 'string' ? body.targetUrl : undefined, peers);
    if (body.save === true) result.saved = await saveCheckedResult(result, user.id);
    await rememberCheck(result, user.id);
    return ok(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The scan could not be completed.';
    if (/ENOTFOUND|EAI_AGAIN/.test(message)) return bad('That domain could not be resolved. Check its spelling and try again.', 422);
    if (/certificate|CERT_|SSL|TLS/i.test(message)) return bad('The site’s TLS certificate could not be verified. The checker will not bypass certificate validation.', 422);
    return bad(message, 422);
  }
}
