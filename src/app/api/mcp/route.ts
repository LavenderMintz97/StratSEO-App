import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { mcpConnections } from '@/db/schema';
import { bad, ok, readJson, requireApiUser } from '@/lib/api-helpers';
import { AHREFS_API_URL } from '@/lib/mcp';
import { redactConnection } from '@/lib/repo';
import { sealToken } from '@/lib/secrets';
export const dynamic = 'force-dynamic';
export async function GET() {
  const auth = await requireApiUser(); if ('error' in auth) return auth.error;
  const rows = await db.select().from(mcpConnections).where(and(eq(mcpConnections.userId, auth.user.id), eq(mcpConnections.vendor, 'ahrefs_api'))).orderBy(desc(mcpConnections.id));
  return ok(rows.map(redactConnection));
}
export async function POST(req: Request) {
  const auth = await requireApiUser(); if ('error' in auth) return auth.error;
  const body = await readJson(req);
  const name = String(body.name ?? '').trim().slice(0, 100);
  const token = String(body.authToken ?? '').trim();
  if (!name || !token || token.length > 4096) return bad('Provide a connection name and a valid Ahrefs API v3 key.');
  const [row] = await db.insert(mcpConnections).values({ userId: auth.user.id, name, vendor: 'ahrefs_api', transport: 'https_api', baseUrl: AHREFS_API_URL, authToken: sealToken(token), enabled: true }).returning();
  return ok(redactConnection(row));
}
