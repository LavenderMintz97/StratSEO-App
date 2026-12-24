import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { mcpConnections } from '@/db/schema';
import { bad, ok, readJson, requireApiUser } from '@/lib/api-helpers';
import { openToken } from '@/lib/secrets';
import { normalizeDomain, PROFILE_FIELDS } from '@/lib/profile';

export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const auth = await requireApiUser(); if ('error' in auth) return auth.error;
  const body = await readJson(req);
  let target: string;
  try { target = normalizeDomain(String(body.domain || '')); } catch { return bad('Enter a valid domain, such as example.com.'); }
  const [connection] = await db.select().from(mcpConnections).where(and(eq(mcpConnections.userId, auth.user.id), eq(mcpConnections.vendor, 'ahrefs_api'), eq(mcpConnections.enabled, true))).orderBy(desc(mcpConnections.id)).limit(1);
  const token = connection?.authToken ? openToken(connection.authToken) : undefined;
  if (!token) return bad('Connect an Ahrefs API v3 key in Integrations, or import an MCP result below.', 409);
  const url = new URL('https://api.ahrefs.com/v3/site-explorer/all-backlinks');
  url.search = new URLSearchParams({ target, mode: 'subdomains', protocol: 'both', history: 'live', aggregation: 'similar_links', limit: '100', select: PROFILE_FIELDS.join(','), output: 'json' }).toString();
  try {
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(30000) });
    if (!response.ok) return bad(`Ahrefs API returned HTTP ${response.status}. Check your API access, permissions and usage allowance.`, 502);
    const text = await response.text();
    if (text.length > 2_000_000) return bad('Ahrefs response exceeded the size limit.', 502);
    const data = JSON.parse(text);
    if (!Array.isArray(data.backlinks)) return bad('Ahrefs did not return a backlink list.', 502);
    return ok({ target, backlinks: data.backlinks, source: 'Ahrefs API v3' });
  } catch { return bad('Could not retrieve the Ahrefs backlink profile. Check the connection and try again.', 502); }
}
