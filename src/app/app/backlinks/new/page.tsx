import Link from "next/link";
import { Icon, Panel } from "@/components/ui";
import { BacklinkForm } from "@/components/forms";
import { requireUser } from "@/lib/page-helpers";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add backlink" };

export default async function NewBacklinkPage() {
  await requireUser();
  return (
    <div className="space-y-4">
      <div>
        <div className="label">module 02 · create</div>
        <h1 className="mt-1 font-[family-name:var(--font-display)] text-[1.4rem] font-bold tracking-tight">Add a backlink to the PBN checker</h1>
        <p className="mt-1 max-w-2xl text-[0.82rem] leading-relaxed text-mute">
          Record the referring page, anchor and placement. Filling the infrastructure fields (IP, registrar, ASN, template hash) unlocks footprint clustering —
          a link that shares a /24 or template with two others is scored as part of a network, not as an isolated page.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Panel title="Link record" subtitle="Scored immediately against your existing graph">
          <BacklinkForm mode="create" backTo="/app/backlinks" />
        </Panel>
        <div className="space-y-4">
          <Panel title="Cluster amplification" subtitle="Why infrastructure fields matter">
            <ul className="space-y-3 text-[0.78rem] leading-relaxed text-mute">
              <li className="flex gap-2">
                <Icon name="network" className="mt-0.5 h-4 w-4 shrink-0 text-iris" />
                <span>Same <span className="mono text-fog">/24</span> block with 3+ sources adds up to 22 weight points to each link in the block.</span>
              </li>
              <li className="flex gap-2">
                <Icon name="layers" className="mt-0.5 h-4 w-4 shrink-0 text-cyan" />
                <span>Identical <span className="mono text-fog">template hash</span> is the strongest single PBN signal in the model (w20).</span>
              </li>
              <li className="flex gap-2">
                <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0 text-amber" />
                <span>DR above 25 with fewer than 25 referring domains triggers the thin-graph contradiction test.</span>
              </li>
            </ul>
          </Panel>
          <Panel title="Need bulk data?">
            <p className="text-[0.78rem] leading-relaxed text-mute">
              Sync the Ahrefs MCP connection after creating the link — <span className="mono text-cyan">batch-analysis</span> writes DR, UR, Spam Score,
              refdomains, traffic and subnet counts onto the record, then the model re-scores.
            </p>
            <Link href="/app/integrations" className="btn mt-3 text-[0.78rem]">
              <Icon name="plug" className="h-4 w-4 text-iris" /> Ahrefs MCP setup
            </Link>
          </Panel>
        </div>
      </div>
    </div>
  );
}
