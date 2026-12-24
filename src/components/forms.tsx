"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ANCHOR_TYPES, CATEGORIES, LINK_STATUSES, PLACEMENTS, TARGET_STATUSES, type BacklinkView, type ParasiteView } from "@/lib/client";
import { Icon } from "./ui";

function Row({ children, cols = 3 }: { children: React.ReactNode; cols?: number }) {
  return <div className={`grid gap-3 sm:gap-4 ${cols === 1 ? "" : cols === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"}`}>{children}</div>;
}

function F({
  label,
  hint,
  children,
  wide,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={`block ${wide ? "sm:col-span-2 lg:col-span-3" : ""}`}>
      <span className="label">{label}</span>
      <div className="mt-1.5">{children}</div>
      {hint && <span className="mt-1 block text-[0.68rem] text-dim">{hint}</span>}
    </label>
  );
}

const numVal = (v: number | null) => (v === null || v === undefined ? "" : String(v));

/* ------------------------------------------------------- parasite form */

export function ParasiteForm({ initial, mode, backTo }: { initial?: ParasiteView; mode: "create" | "edit"; backTo: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>(() => {
    const i = initial;
    return {
      name: i?.name ?? "",
      url: i?.url ?? "",
      category: i?.category ?? "blog",
      status: i?.status ?? "active",
      dr: numVal(i?.dr ?? null),
      ur: numVal(i?.ur ?? null),
      spamScore: numVal(i?.spamScore ?? null),
      trustFlow: numVal(i?.trustFlow ?? null),
      citationFlow: numVal(i?.citationFlow ?? null),
      referringDomains: numVal(i?.referringDomains ?? null),
      monthlyTraffic: numVal(i?.monthlyTraffic ?? null),
      trafficValue: numVal(i?.trafficValue ?? null),
      ageYears: numVal(i?.ageYears ?? null),
      dofollowRatio: numVal(i?.dofollowRatio ?? null),
      foreignTrafficPct: numVal(i?.foreignTrafficPct ?? null),
      cms: i?.cms ?? "",
      guestPosts: i?.guestPosts ? "1" : "0",
      commentsOpen: i?.commentsOpen ? "1" : "0",
      manualFlags: (i?.manualFlags ?? []).join("\n"),
      tags: i?.tags ?? "",
      notes: i?.notes ?? "",
      deepScan: "1",
    };
  });

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setValues((v) => ({ ...v, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const body: Record<string, unknown> = {
      ...values,
      dr: values.dr,
      ur: values.ur,
      spamScore: values.spamScore,
      trustFlow: values.trustFlow,
      citationFlow: values.citationFlow,
      referringDomains: values.referringDomains,
      monthlyTraffic: values.monthlyTraffic,
      trafficValue: values.trafficValue,
      ageYears: values.ageYears,
      dofollowRatio: values.dofollowRatio,
      foreignTrafficPct: values.foreignTrafficPct,
      guestPosts: values.guestPosts === "1",
      commentsOpen: values.commentsOpen === "1",
      manualFlags: values.manualFlags.split("\n").map((x) => x.trim()).filter(Boolean),
      deepScan: mode === "create" ? values.deepScan === "1" : false,
    };
    try {
      await api(mode === "create" ? "/api/parasite" : `/api/parasite/${initial?.id}`, {
        method: mode === "create" ? "POST" : "PATCH",
        body: JSON.stringify(body),
      });
      router.push(backTo);
      router.refresh();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Save failed");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Row cols={3}>
        <F label="Target domain or URL" wide>
          <input className="field" required placeholder="example.com / https://example.com/spam-page" value={values.url} onChange={set("url")} />
        </F>
      </Row>
      <Row>
        <F label="Publisher label">
          <input className="field" placeholder="Auto-filled from domain" value={values.name} onChange={set("name")} />
        </F>
        <F label="Surface class" hint="Open-injection classes weigh heavier in the parasite model.">
          <select className="field" value={values.category} onChange={set("category")}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </F>
        <F label="Workflow status">
          <select className="field" value={values.status} onChange={set("status")}>
            {TARGET_STATUSES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </F>
      </Row>

      <div className="rounded-lg border border-[color:var(--color-line)] p-3">
        <div className="label mb-3">Optional metrics — import from a provider or enter manually</div>
        <Row>
          <F label="DR"><input className="field mono" inputMode="numeric" value={values.dr} onChange={set("dr")} placeholder="0–100" /></F>
          <F label="UR"><input className="field mono" inputMode="numeric" value={values.ur} onChange={set("ur")} /></F>
          <F label="Manual spam indicator (0–30)"><input className="field mono" inputMode="numeric" value={values.spamScore} onChange={set("spamScore")} /></F>
          <F label="Trust Flow"><input className="field mono" inputMode="numeric" value={values.trustFlow} onChange={set("trustFlow")} /></F>
          <F label="Citation Flow"><input className="field mono" inputMode="numeric" value={values.citationFlow} onChange={set("citationFlow")} /></F>
          <F label="Referring domains"><input className="field mono" inputMode="numeric" value={values.referringDomains} onChange={set("referringDomains")} /></F>
          <F label="Monthly organic traffic"><input className="field mono" inputMode="numeric" value={values.monthlyTraffic} onChange={set("monthlyTraffic")} /></F>
          <F label="Traffic value ($/mo)"><input className="field mono" inputMode="numeric" value={values.trafficValue} onChange={set("trafficValue")} /></F>
          <F label="Domain age (years)"><input className="field mono" inputMode="decimal" value={values.ageYears} onChange={set("ageYears")} /></F>
          <F label="Dofollow outbound %"><input className="field mono" inputMode="numeric" value={values.dofollowRatio} onChange={set("dofollowRatio")} /></F>
          <F label="Foreign traffic %"><input className="field mono" inputMode="numeric" value={values.foreignTrafficPct} onChange={set("foreignTrafficPct")} /></F>
          <F label="CMS / platform"><input className="field" value={values.cms} onChange={set("cms")} placeholder="WordPress" /></F>
        </Row>
        <Row cols={2}>
          <F label="Editorial gates">
            <div className="flex flex-wrap gap-2 pt-1">
              {[
                { k: "guestPosts", t: "Accepts guest / paid contributors" },
                { k: "commentsOpen", t: "Comment forms open" },
              ].map((c) => (
                <label key={c.k} className="flex cursor-pointer items-center gap-2 rounded-lg border border-[color:var(--color-line)] px-3 py-2 text-[0.78rem] text-fog">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 accent-[#4fe3b0]"
                    checked={values[c.k] === "1"}
                    onChange={(e) => setValues((v) => ({ ...v, [c.k]: e.target.checked ? "1" : "0" }))}
                  />
                  {c.t}
                </label>
              ))}
            </div>
          </F>
          {mode === "create" && (
            <F label="Deep crawl">
              <label className="mt-1 flex cursor-pointer items-center gap-2 rounded-lg border border-[rgba(72,200,255,0.35)] bg-[rgba(72,200,255,0.06)] px-3 py-2 text-[0.78rem] text-fog">
                <input type="checkbox" className="h-3.5 w-3.5 accent-[#48c8ff]" checked={values.deepScan === "1"} onChange={(e) => setValues((v) => ({ ...v, deepScan: e.target.checked ? "1" : "0" }))} />
                Crawl the page now for injection &amp; cloaking signals
              </label>
            </F>
          )}
        </Row>
      </div>

      <Row cols={2}>
        <F label="Manual analyst flags" hint="One per line — each flag adds weighted risk evidence.">
          <textarea className="field" placeholder={"Hacked subfolder reported by webmaster\nSite-wide sponsored block in footer"} value={values.manualFlags} onChange={set("manualFlags")} />
        </F>
        <F label="Analyst notes">
          <textarea className="field" placeholder="Editorial policy, outreach history, pricing…" value={values.notes} onChange={set("notes")} />
        </F>
      </Row>

      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-primary" disabled={busy}>
          <Icon name={busy ? "refresh" : "check"} className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
          {busy ? "Scoring…" : mode === "create" ? "Create & audit target" : "Save & re-score"}
        </button>
        <button type="button" className="btn" onClick={() => router.back()}>
          Cancel
        </button>
        {err && <span className="text-[0.78rem] text-toxic">{err}</span>}
      </div>
    </form>
  );
}

/* ------------------------------------------------------- backlink form */

export function BacklinkForm({ initial, mode, backTo }: { initial?: BacklinkView; mode: "create" | "edit"; backTo: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [v, setV] = useState<Record<string, string>>(() => {
    const i = initial;
    return {
      sourceUrl: i?.sourceUrl ?? "",
      targetUrl: i?.targetUrl ?? "",
      anchorText: i?.anchorText ?? "",
      anchorType: i?.anchorType ?? "unknown",
      placement: i?.placement ?? "content",
      rel: i?.rel ?? "dofollow",
      status: i?.status ?? "candidate",
      dr: numVal(i?.dr ?? null),
      ur: numVal(i?.ur ?? null),
      spamScore: numVal(i?.spamScore ?? null),
      ahrefsRank: numVal(i?.ahrefsRank ?? null),
      referringDomains: numVal(i?.referringDomains ?? null),
      monthlyTraffic: numVal(i?.monthlyTraffic ?? null),
      seenCount: numVal(i?.seenCount ?? null),
      firstSeen: i?.firstSeen ?? "",
      price: numVal(i?.price ?? null),
      cms: i?.cms ?? "",
      registrar: i?.registrar ?? "",
      ip: i?.ipBlock ?? "",
      asn: i?.asn ?? "",
      templateHash: i?.templateHash ?? "",
      siteWide: i?.siteWide ? "1" : "0",
      indexed: i?.indexed == null ? "" : i.indexed ? "1" : "0",
      notes: i?.notes ?? "",
    };
  });
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV((s) => ({ ...s, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const body = { ...v, siteWide: v.siteWide === "1", indexed: v.indexed === "" ? null : v.indexed === "1" };
    try {
      await api(mode === "create" ? "/api/backlinks" : `/api/backlinks/${initial?.id}`, {
        method: mode === "create" ? "POST" : "PATCH",
        body: JSON.stringify(body),
      });
      router.push(backTo);
      router.refresh();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Save failed");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Row cols={2}>
        <F label="Source URL (referring page)" wide>
          <input className="field" required placeholder="https://blog-seo-tools.xyz/post/88" value={v.sourceUrl} onChange={set("sourceUrl")} />
        </F>
        <F label="Target URL (your page)" wide>
          <input className="field" required placeholder="https://client-store.com/collections/footwear" value={v.targetUrl} onChange={set("targetUrl")} />
        </F>
      </Row>
      <Row>
        <F label="Anchor text">
          <input className="field" value={v.anchorText} onChange={set("anchorText")} placeholder="best running shoes 2026" />
        </F>
        <F label="Anchor classification">
          <select className="field" value={v.anchorType} onChange={set("anchorType")}>
            {ANCHOR_TYPES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </F>
        <F label="Placement">
          <select className="field" value={v.placement} onChange={set("placement")}>
            {PLACEMENTS.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </F>
        <F label="Rel attribute">
          <select className="field" value={v.rel} onChange={set("rel")}>
            {["dofollow", "nofollow", "sponsored", "ugc", "none"].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </F>
        <F label="Pipeline status">
          <select className="field" value={v.status} onChange={set("status")}>
            {LINK_STATUSES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </F>
        <F label="Price paid ($)">
          <input className="field mono" inputMode="numeric" value={v.price} onChange={set("price")} />
        </F>
      </Row>

      <div className="rounded-lg border border-[color:var(--color-line)] p-3">
        <div className="label mb-3">Source metrics &amp; footprint</div>
        <Row>
          <F label="DR"><input className="field mono" inputMode="numeric" value={v.dr} onChange={set("dr")} /></F>
          <F label="UR"><input className="field mono" inputMode="numeric" value={v.ur} onChange={set("ur")} /></F>
          <F label="Manual spam indicator (0–30)"><input className="field mono" inputMode="numeric" value={v.spamScore} onChange={set("spamScore")} /></F>
          <F label="Ahrefs Rank"><input className="field mono" inputMode="numeric" value={v.ahrefsRank} onChange={set("ahrefsRank")} /></F>
          <F label="Ref domains"><input className="field mono" inputMode="numeric" value={v.referringDomains} onChange={set("referringDomains")} /></F>
          <F label="Source traffic"><input className="field mono" inputMode="numeric" value={v.monthlyTraffic} onChange={set("monthlyTraffic")} /></F>
          <F label="Times seen in index"><input className="field mono" inputMode="numeric" value={v.seenCount} onChange={set("seenCount")} /></F>
          <F label="First seen"><input className="field mono" placeholder="2026-01-04" value={v.firstSeen} onChange={set("firstSeen")} /></F>
          <F label="CMS"><input className="field" value={v.cms} onChange={set("cms")} placeholder="WordPress" /></F>
          <F label="Registrar"><input className="field" value={v.registrar} onChange={set("registrar")} placeholder="Namecheap" /></F>
          <F label="IP or C-block" hint="Normalised to /24 for cluster analysis.">
            <input className="field mono" value={v.ip} onChange={set("ip")} placeholder="203.0.113.77" />
          </F>
          <F label="ASN / host"><input className="field mono" value={v.asn} onChange={set("asn")} placeholder="AS49877" /></F>
          <F label="Template hash" hint="Same hash across sources = same theme build.">
            <input className="field mono" value={v.templateHash} onChange={set("templateHash")} placeholder="tpl-a19" />
          </F>
        </Row>
        <div className="mt-2 flex flex-wrap gap-2">
          {[
            { k: "siteWide", t: "Site-wide / sitelink" },
          ].map((c) => (
            <label key={c.k} className="flex cursor-pointer items-center gap-2 rounded-lg border border-[color:var(--color-line)] px-3 py-2 text-[0.78rem] text-fog">
              <input type="checkbox" className="h-3.5 w-3.5 accent-[#4fe3b0]" checked={v[c.k] === "1"} onChange={(e) => setV((s) => ({ ...s, [c.k]: e.target.checked ? "1" : "0" }))} />
              {c.t}
            </label>
          ))}
        </div>
      </div>

      <F label="Search indexation (manual verification)">
        <select className="field" value={v.indexed} onChange={set("indexed")}>
          <option value="">Not verified</option>
          <option value="1">Confirmed indexed</option>
          <option value="0">Confirmed not indexed</option>
        </select>
      </F>
      <F label="Notes">
        <textarea className="field" value={v.notes} onChange={set("notes")} placeholder="Negotiation state, repurchase risk, contact…" />
      </F>

      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-primary" disabled={busy}>
          <Icon name={busy ? "refresh" : "check"} className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
          {busy ? "Scoring…" : mode === "create" ? "Add & score backlink" : "Save & re-score"}
        </button>
        <button type="button" className="btn" onClick={() => router.back()}>Cancel</button>
        {err && <span className="text-[0.78rem] text-toxic">{err}</span>}
      </div>
    </form>
  );
}
