import { eq } from "drizzle-orm";
import { db } from "@/db";
import { backlinks, parasiteTargets } from "@/db/schema";
import { requireApiUser } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (rows: Record<string, unknown>[]) => {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  return [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\n");
};

const download = (body: string, filename: string, type: string) =>
  new Response(body, {
    headers: {
      "content-type": type,
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
    },
  });

export async function GET(req: Request) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const sp = new URL(req.url).searchParams;
  const format = sp.get("format") ?? "json";
  const uid = auth.user.id;

  const targets = await db.select().from(parasiteTargets).where(eq(parasiteTargets.userId, uid));
  const links = await db.select().from(backlinks).where(eq(backlinks.userId, uid));

  if (format === "disavow") {
    const rows = links.filter((l) => l.score >= 60).map((l) => `domain:${l.sourceDomain}`);
    const domains = targets.filter((t) => t.score >= 75).map((t) => `domain:${t.rootDomain}`);
    const header = [
      "# ParasiteCheck disavow export",
      `# generated=${new Date().toISOString()}`,
      "# rule: backlink PBN score >= 60 OR parasite risk >= 75",
      `# rows=${rows.length + domains.length}`,
    ];
    return download([...header, ...rows, ...domains].join("\n"), "parasitecheck-disavow.txt", "text/plain");
  }

  if (format === "csv") {
    const parasiteCsv = toCsv(
      targets.map((t) => ({
        domain: t.rootDomain,
        name: t.name,
        category: t.category,
        risk_score: t.score,
        verdict: t.verdict,
        dr: t.dr,
        spam_score: t.spamScore,
        traffic: t.monthlyTraffic,
        age_years: t.ageYears,
        deep_crawled: t.live ? "yes" : "no",
        top_signals: (Array.isArray(t.factors) ? (t.factors as { label: string }[]) : []).slice(0, 3).map((f) => f.label).join(" | "),
        notes: t.notes,
      })),
    );
    const linkCsv = toCsv(
      links.map((l) => ({
        source_url: l.sourceUrl,
        source_domain: l.sourceDomain,
        target_url: l.targetUrl,
        anchor: l.anchorText,
        anchor_type: l.anchorType,
        placement: l.placement,
        rel: l.rel,
        ip_block: l.ipBlock,
        registrar: l.registrar,
        template: l.templateHash,
        dr: l.dr,
        spam_score: l.spamScore,
        pbn_score: l.score,
        verdict: l.verdict,
        status: l.status,
        price: l.price,
      })),
    );
    return download(
      `## PARASITE TARGETS\n${parasiteCsv}\n\n## PBN BACKLINKS\n${linkCsv}\n`,
      "parasitecheck-audit.csv",
      "text/csv",
    );
  }

  return download(
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        summary: {
          parasiteTargets: targets.length,
          backlinks: links.length,
          toxicLinks: links.filter((l) => l.score >= 60).length,
          riskyPublishers: targets.filter((t) => t.score >= 50).length,
        },
        parasiteTargets: targets.map((t) => ({
          id: t.id,
          rootDomain: t.rootDomain,
          name: t.name,
          url: t.url,
          category: t.category,
          score: t.score,
          verdict: t.verdict,
          metrics: { dr: t.dr, spamScore: t.spamScore, traffic: t.monthlyTraffic, ageYears: t.ageYears },
          factors: t.factors,
          recommendations: t.recommendations,
          live: t.live,
        })),
        backlinks: links.map((l) => ({
          id: l.id,
          sourceUrl: l.sourceUrl,
          targetUrl: l.targetUrl,
          anchor: l.anchorText,
          score: l.score,
          verdict: l.verdict,
          factors: l.factors,
          metrics: l.metrics,
        })),
      },
      null,
      2,
    ),
    "parasitecheck-audit.json",
    "application/json",
  );
}
