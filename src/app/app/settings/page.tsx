import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { backlinks, mcpConnections, parasiteTargets, projects, scans, users } from "@/db/schema";
import { KV, Panel, Metric, Chip } from "@/components/ui";
import { DangerZone, ProjectManager } from "@/components/settings-panels";
import { toProject } from "@/lib/client";
import { MfaSettings } from "@/components/mfa-settings";
import { requireUser } from "@/lib/page-helpers";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const [me, counts, projs] = await Promise.all([
    db.select().from(users).where(eq(users.id, user.id)).limit(1),
    Promise.all([
      db.select({ n: sql<number>`count(*)::int` }).from(parasiteTargets).where(eq(parasiteTargets.userId, user.id)),
      db.select({ n: sql<number>`count(*)::int` }).from(backlinks).where(eq(backlinks.userId, user.id)),
      db.select({ n: sql<number>`count(*)::int` }).from(scans).where(eq(scans.userId, user.id)),
      db.select({ n: sql<number>`count(*)::int` }).from(mcpConnections).where(eq(mcpConnections.userId, user.id)),
    ]),
    db.select().from(projects).where(eq(projects.userId, user.id)).orderBy(desc(projects.createdAt)),
  ]);

  const row = me[0];
  const [targets, links, log, conns] = counts.map((c) => c[0]?.n ?? 0);

  return (
    <div className="space-y-4">
      <div>
        <div className="label">workspace</div>
        <h1 className="mt-1 font-[family-name:var(--font-display)] text-[1.4rem] font-bold tracking-tight">Settings &amp; data controls</h1>
        <p className="mt-1 max-w-2xl text-[0.82rem] leading-relaxed text-mute">
          Manage your private account, workspace and security settings.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Parasite targets" value={targets} tone="cyan" />
        <Metric label="Backlinks" value={links} tone="ember" />
        <Metric label="Audit runs logged" value={log} tone="iris" />
        <Metric label="MCP connections" value={conns} tone="mint" />
      </div>

      <ProjectManager projects={projs.map(toProject)} />
      <MfaSettings />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Workspace details">
          <KV k="Workspace" v={user.name} />
          <KV k="Access" v={<Chip tone="mint">Private account</Chip>} />
          <KV k="Role" v={<Chip tone="iris">{user.role.replace(/_/g, " ")}</Chip>} />
          <KV k="Created" v={row ? new Date(row.createdAt).toLocaleDateString() : "—"} />
          <KV k="Storage" v="PostgreSQL via Drizzle ORM" />
        </Panel>
        <DangerZone />
      </div>
    </div>
  );
}
