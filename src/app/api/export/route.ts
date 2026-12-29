import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { backlinks, parasiteTargets } from "@/db/schema";
import { bad, readJson, requireApiUser } from "@/lib/api-helpers";
import { assessEvidence } from "@/lib/assessment";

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

  const targets = (await db.select().from(parasiteTargets).where(eq(parasiteTargets.userId, uid))).map(r=>({...r,...assessEvidence(r.live)}));
  const links = (await db.select().from(backlinks).where(eq(backlinks.userId, uid))).map(r=>({...r,...assessEvidence((r.metrics as {live?:unknown}|null)?.live)}));

  if (format === "disavow") return bad("Automatic disavow exports are disabled. Select reviewed backlinks for one site in Reports.", 410);

  if (format === "csv") {
    const parasiteCsv = toCsv(
      targets.map((t) => ({
        domain: t.rootDomain,
        name: t.name,
        category: t.category,
        review_score: t.verdict === "unscored" ? "" : t.score,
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
        review_score: l.verdict === "unscored" ? "" : l.score,
        verdict: l.verdict,
        status: l.status,
        price: l.price,
      })),
    );
    return download(
      `## PARASITE TARGETS\n${parasiteCsv}\n\n## BACKLINKS\n${linkCsv}\n`,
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
          linksWithMoreSignals: links.filter((l) => l.score >= 60).length,
          publishersWithMoreSignals: targets.filter((t) => t.score >= 50).length,
        },
        parasiteTargets: targets.map((t) => ({
          id: t.id,
          rootDomain: t.rootDomain,
          name: t.name,
          url: t.url,
          category: t.category,
          score: t.verdict === "unscored" ? null : t.score,
          verdict: t.verdict,
          metrics: { dr: t.dr, spamScore: t.spamScore, traffic: t.monthlyTraffic, ageYears: t.ageYears },
          metricProvenance: t.metricProvenance,
          factors: t.factors,
          recommendations: t.recommendations,
          live: t.live,
        })),
        backlinks: links.map((l) => ({
          id: l.id,
          sourceUrl: l.sourceUrl,
          targetUrl: l.targetUrl,
          anchor: l.anchorText,
          score: l.verdict === "unscored" ? null : l.score,
          verdict: l.verdict,
          factors: l.factors,
          metrics: l.metrics,
          metricProvenance: l.metricProvenance,
        })),
      },
      null,
      2,
    ),
    "parasitecheck-audit.json",
    "application/json",
  );
}

/** A human-selected page-level list for one exact URL-prefix property. */
export async function POST(req: Request) {
  const auth=await requireApiUser(); if ("error" in auth) return auth.error;
  const body=await readJson(req);
  if(body.acknowledged!==true || body.format!=="disavow") return bad("Confirm the manual review before exporting.");
  const ids=Array.isArray(body.ids)?body.ids.map(Number):[];
  if(!ids.length||ids.length>500||ids.some((id:number)=>!Number.isSafeInteger(id)||id<1)||new Set(ids).size!==ids.length) return bad("Select between 1 and 500 distinct backlinks.");
  let origin:string;
  try { const u=new URL(String(body.targetOrigin)); if(!["http:","https:"].includes(u.protocol)||u.username||u.password||u.pathname!=="/"||u.search||u.hash) throw new Error(); origin=u.origin; }
  catch { return bad("Select one valid site origin."); }
  const rows=await db.select().from(backlinks).where(and(eq(backlinks.userId,auth.user.id),inArray(backlinks.id,ids)));
  if(rows.length!==ids.length) return bad("One or more selected backlinks are unavailable.",403);
  const urls:string[]=[];
  for(const row of rows) {
    try {
      const target=new URL(row.targetUrl), source=new URL(row.sourceUrl);
      if(target.origin!==origin||!["http:","https:"].includes(source.protocol)||source.username||source.password||/[\r\n]/.test(row.sourceUrl)) throw new Error();
      source.hash=""; urls.push(source.href);
    } catch { return bad("Each selected backlink must belong to the selected site and have a valid source URL."); }
  }
  const lines=["# Manually selected source page URLs", "# Verify the correct Search Console URL-prefix property before upload.", ...new Set(urls)];
  return download(lines.join("\n")+"\n", "stratseo-reviewed-links.txt", "text/plain; charset=utf-8");
}
