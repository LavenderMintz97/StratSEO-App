import Link from "next/link";
import { Icon, Panel } from "@/components/ui";
import { ParasiteForm } from "@/components/forms";
import { requireUser } from "@/lib/page-helpers";

export const dynamic = "force-dynamic";
export const metadata = { title: "New parasite target" };

export default async function NewParasitePage() {
  await requireUser();
  return (
    <div className="space-y-4">
      <div>
        <div className="label">module 01 · create</div>
        <h1 className="mt-1 font-[family-name:var(--font-display)] text-[1.4rem] font-bold tracking-tight">Add a parasite SEO target</h1>
        <p className="mt-1 max-w-2xl text-[0.82rem] leading-relaxed text-mute">
          Enter the publisher you are evaluating. Leave the deep-crawl option on to fetch the live page and collect injection evidence; metrics can be empty and
          pulled later through the Ahrefs MCP sync.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Panel title="Target record" subtitle="Fields feed the 10-factor weighted parasite model">
          <ParasiteForm mode="create" backTo="/app/parasite" />
        </Panel>

        <div className="space-y-4">
          <Panel title="How the score is built" subtitle="Weighted evidence, not a black box">
            <ul className="space-y-2.5 text-[0.78rem] leading-relaxed text-mute">
              {[
                ["Manual spam indicator (w26)", "Optional legacy manual input; not an Ahrefs metric."],
                ["Deep crawl (w22)", "Hidden text, money-term density, dofollow ratios, contributor language."],
                ["Authority vs demand (w14)", "Traffic per DR point exposes bought authority."],
                ["Age integrity (w12)", "Young domain with high DR is a relocation or hijack signal."],
                ["Surface class (w12)", "Forums, web-2.0 and directories historically host parasite pages."],
                ["TF/CF balance (w12)", "Flow far above trust is a link-network signature."],
              ].map(([t, d]) => (
                <li key={t} className="flex gap-2">
                  <Icon name="check" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" />
                  <span>
                    <span className="text-fog">{t}</span> — {d}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Verdict thresholds">
            <ul className="space-y-2 text-[0.78rem]">
              {[
                ["0–24", "Clean", "mint", "Safe for editorial placement."],
                ["25–49", "Watch", "amber", "Use with guardrails + monitoring."],
                ["50–74", "Risky", "ember", "Limit money anchors, add sponsorship markup."],
                ["75–100", "Toxic", "toxic", "Do not pass equity. Disavow."],
              ].map(([range, label, tone, body]) => (
                <li key={label} className="flex items-start gap-3">
                  <span className="mono w-14 shrink-0 text-dim">{range}</span>
                  <span className={`chip tone-${tone}`}>{label}</span>
                  <span className="text-mute">{body}</span>
                </li>
              ))}
            </ul>
            <Link href="/app/parasite" className="btn mt-4 text-[0.78rem]">
              Back to checker
            </Link>
          </Panel>
        </div>
      </div>
    </div>
  );
}
