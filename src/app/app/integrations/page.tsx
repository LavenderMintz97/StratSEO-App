import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { backlinks, mcpConnections, parasiteTargets } from '@/db/schema';
import { ConnectionManager } from '@/components/integrations';
import { toConn } from '@/lib/client';
import { requireUser } from '@/lib/page-helpers';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Ahrefs MCP & API integration' };
export default async function IntegrationsPage() {
  const user = await requireUser();
  const [connections, publishers, links] = await Promise.all([
    db.select().from(mcpConnections).where(and(eq(mcpConnections.userId, user.id), eq(mcpConnections.vendor, 'ahrefs_api'))).orderBy(desc(mcpConnections.id)),
    db.select({ id: parasiteTargets.id, rootDomain: parasiteTargets.rootDomain }).from(parasiteTargets).where(eq(parasiteTargets.userId, user.id)),
    db.select({ id: backlinks.id, sourceDomain: backlinks.sourceDomain }).from(backlinks).where(eq(backlinks.userId, user.id)),
  ]);
  const records = [...publishers.map(p => ({ id: p.id, entity: 'parasite' as const, label: p.rootDomain, domain: p.rootDomain })), ...links.map(l => ({ id: l.id, entity: 'backlink' as const, label: l.sourceDomain, domain: l.sourceDomain }))];
  return <div className="space-y-5"><div><p className="label">Data sources</p><h1 className="mt-2 font-[family-name:var(--font-display)] text-2xl font-semibold">Ahrefs MCP & API integration</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-mute">Enrich real page checks with external SEO metrics. Live programmatic requests use API v3; MCP results can be imported from your supported AI client. Missing metrics are never simulated.</p></div><p className="rounded border border-amber-500 p-3 text-sm">Previously saved Ahrefs API credentials cannot be decrypted in this preview. Use Edit to enter the API key again if you want to test a connection.</p><ConnectionManager connections={connections.map(toConn)} records={records} envConfigured={false} /></div>;
}
