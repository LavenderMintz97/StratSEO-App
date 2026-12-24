import { bad, ok, readJson, requireApiUser } from '@/lib/api-helpers';
import { saveCachedCheck } from '@/lib/checker-store';
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
 const auth=await requireApiUser(); if ('error' in auth) return auth.error;
 const body=await readJson(req); const id=String(body.scanId??'');
 if (!/^[0-9a-f-]{36}$/i.test(id)) return bad('Invalid scan ID.');
 try { const saved=await saveCachedCheck(id,auth.user.id); return saved ? ok(saved) : bad('This scan was not found or expired. Run the check again.',410); }
 catch { return bad('Could not save this check. Please try again.',500); }
}
