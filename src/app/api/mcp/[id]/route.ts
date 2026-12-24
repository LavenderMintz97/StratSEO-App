import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { mcpConnections } from '@/db/schema';
import { bad, ok, readJson, requireApiUser } from '@/lib/api-helpers';
import { fetchAhrefsMetrics } from '@/lib/mcp';
import { redactConnection } from '@/lib/repo';
import { openToken, sealToken } from '@/lib/secrets';
export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };
async function owned(ctx: Ctx, userId: number) {
  const { id } = await ctx.params;
  if (!/^\d+$/.test(id)) return null;
  return (await db.select().from(mcpConnections).where(and(eq(mcpConnections.id, Number(id)), eq(mcpConnections.userId, userId), eq(mcpConnections.vendor, 'ahrefs_api'))).limit(1))[0] ?? null;
}
export async function GET(_req: Request, ctx: Ctx) {
  const auth = await requireApiUser(); if ('error' in auth) return auth.error;
  const row = await owned(ctx, auth.user.id);
  return row ? ok(redactConnection(row)) : bad('Connection not found.', 404);
}
export async function PATCH(req: Request, ctx: Ctx) {
  const auth = await requireApiUser(); if ('error' in auth) return auth.error;
  const row = await owned(ctx, auth.user.id); if (!row) return bad('Connection not found.', 404);
  const body = await readJson(req);
  const patch: Partial<typeof mcpConnections.$inferInsert> = {};
  if (typeof body.name === 'string' && body.name.trim()) patch.name = body.name.trim().slice(0, 100);
  if (typeof body.enabled === 'boolean') patch.enabled = body.enabled;
  if (typeof body.authToken === 'string' && body.authToken.trim()) {
    if (body.authToken.length > 4096) return bad('API key is too long.');
    patch.authToken = sealToken(body.authToken.trim());
  }
  if (!Object.keys(patch).length) return bad('No valid changes provided.');
  const [updated] = await db.update(mcpConnections).set(patch).where(eq(mcpConnections.id, row.id)).returning();
  return ok(redactConnection(updated));
}
export async function DELETE(_req: Request, ctx: Ctx) {
  const auth = await requireApiUser(); if ('error' in auth) return auth.error;
  const row = await owned(ctx, auth.user.id); if (!row) return bad('Connection not found.', 404);
  await db.delete(mcpConnections).where(eq(mcpConnections.id, row.id));
  return ok({ deleted: row.id });
}
export async function POST(_req: Request, ctx: Ctx) {
  const auth = await requireApiUser(); if ('error' in auth) return auth.error;
  const row = await owned(ctx, auth.user.id); if (!row) return bad('Connection not found.', 404);
  if (row.vendor !== 'ahrefs_api') return bad('Reconnect using an Ahrefs API v3 key. The hosted MCP endpoint is configured in supported AI clients, not called by this application.', 409);
  if (!row.authToken) return bad('No API key stored for this connection.');
  try {
    const metrics = await fetchAhrefsMetrics(openToken(row.authToken), 'ahrefs.com');
    await db.update(mcpConnections).set({ lastStatus: 'connected', lastError: null, lastCheckedAt: new Date() }).where(eq(mcpConnections.id, row.id));
    return ok({ connected: true, metricCount: Object.keys(metrics).length });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Connection test failed.';
    await db.update(mcpConnections).set({ lastStatus: 'error', lastError: message, lastCheckedAt: new Date() }).where(eq(mcpConnections.id, row.id));
    return bad(message, 502);
  }
}
