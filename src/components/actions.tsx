"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import { Icon } from "./ui";

type Kind = "parasite" | "backlinks";

const base: Record<Kind, string> = { parasite: "/api/parasite", backlinks: "/api/backlinks" };

export function DeleteAction({ kind, id, backTo, label = "Delete" }: { kind: Kind; id: number; backTo: string; label?: string }) {
  const router = useRouter();
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setErr(null);
    try {
      await api(`${base[kind]}/${id}`, { method: "DELETE" });
      router.push(backTo);
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Delete failed");
      setArmed(false);
    } finally {
      setBusy(false);
    }
  }

  if (!armed)
    return (
      <button className="btn btn-danger !py-1.5 text-[0.75rem]" onClick={() => setArmed(true)}>
        <Icon name="trash" className="h-3.5 w-3.5" /> {label}
      </button>
    );

  return (
    <span className="inline-flex items-center gap-2">
      <span className="text-[0.74rem] text-toxic">Confirm?</span>
      <button className="btn btn-danger !py-1.5 text-[0.75rem]" onClick={run} disabled={busy}>
        {busy ? "Deleting…" : "Yes, delete"}
      </button>
      <button className="btn !py-1.5 text-[0.75rem]" onClick={() => setArmed(false)} disabled={busy}>
        Cancel
      </button>
      {err && <span className="text-[0.7rem] text-toxic">{err}</span>}
    </span>
  );
}

export function ScanAction({
  kind,
  id,
  label = "Thorough audit",
  small = false,
}: {
  kind: Kind;
  id: number;
  label?: string;
  small?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setStatus("crawling…");
    try {
      const path = kind === "parasite" ? `/api/parasite/${id}/scan` : `/api/backlinks/${id}/check`;
      const res = await api<{ result?: { score: number }; live?: { ok: boolean; error?: string } }>(path, {
        method: "POST",
        body: JSON.stringify({ mode: "thorough" }),
      });
      setStatus(
        res.live?.ok
          ? `crawled · score ${res.result?.score ?? "—"}`
          : `unreachable (${res.live?.error?.slice(0, 40) ?? "network blocked"}) · re-scored on stored metrics`,
      );
      router.refresh();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "scan failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button className={`btn ${small ? "!py-1.5 text-[0.74rem]" : "text-[0.8rem]"}`} onClick={run} disabled={busy}>
        <Icon name={busy ? "refresh" : "radar"} className={`h-3.5 w-3.5 ${busy ? "animate-spin" : "text-cyan"}`} />
        {busy ? "Auditing…" : label}
      </button>
      {status && <span className="mono text-[0.68rem] text-dim">{status}</span>}
    </span>
  );
}

export function SyncAction({ kind, id, small = false }: { kind: "parasite" | "backlink"; id: number; small?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setStatus("calling MCP…");
    try {
      const res = await api<{ mode: string; note: string; metrics: Record<string, number | string | null> }>("/api/mcp/sync", {
        method: "POST",
        body: JSON.stringify({ entity: kind, id }),
      });
      setStatus(`${res.mode === "api" ? "live API pull" : "imported"} · ${Object.keys(res.metrics).length} fields`);
      router.refresh();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "sync failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button className={`btn ${small ? "!py-1.5 text-[0.74rem]" : "text-[0.8rem]"}`} onClick={run} disabled={busy}>
        <Icon name="bolt" className={`h-3.5 w-3.5 ${busy ? "text-amber animate-spin" : "text-iris"}`} />
        {busy ? "Syncing…" : "Ahrefs sync"}
      </button>
      {status && <span className="mono text-[0.68rem] text-dim">{status}</span>}
    </span>
  );
}

/** Deep-crawl every tracked publisher, one request at a time, with progress. */
export function BulkCrawl({ rows, kind }: { rows: { id: number; rootDomain?: string; sourceDomain?: string }[]; kind: Kind }) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState(0);
  const path = kind === "parasite" ? "scan" : "check";

  async function run() {
    setRunning(true);
    setDone(0);
    setFailed(0);
    for (let i = 0; i < rows.length; i++) {
      try {
        await api(`${base[kind]}/${rows[i].id}/${path}`, { method: "POST", body: JSON.stringify({ mode: "thorough" }) });
      } catch {
        setFailed((f) => f + 1);
      }
      setDone(i + 1);
    }
    setRunning(false);
    router.refresh();
  }

  return (
    <span className="inline-flex items-center gap-3">
      <button className="btn text-[0.78rem]" onClick={run} disabled={running || !rows.length}>
        <Icon name={running ? "refresh" : "eye"} className={`h-3.5 w-3.5 ${running ? "animate-spin text-cyan" : "text-cyan"}`} />
        {running ? `Crawling ${done}/${rows.length}` : `Thorough crawl all (${rows.length})`}
      </button>
      {running && (
        <span className="hidden w-32 sm:block">
          <span className="block h-1.5 overflow-hidden rounded-full bg-[rgba(120,140,160,0.16)]">
            <span className="block h-full rounded-full bg-cyan transition-all" style={{ width: `${(done / Math.max(1, rows.length)) * 100}%` }} />
          </span>
        </span>
      )}
      {failed > 0 && !running && <span className="mono text-[0.68rem] text-toxic">{failed} unreachable</span>}
    </span>
  );
}

export function SeedAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    try {
      const res = await api<{ createdParasite: number; createdLinks: number }>("/api/seed", { method: "POST" });
      setMsg(`${res.createdParasite} publishers + ${res.createdLinks} backlinks loaded`);
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "seed failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button className="btn text-[0.78rem]" onClick={run} disabled={busy}>
        <Icon name="layers" className="h-3.5 w-3.5 text-mint" /> {busy ? "Loading…" : "Load synthetic examples"}
      </button>
      {msg && <span className="mono text-[0.68rem] text-dim">{msg}</span>}
    </span>
  );
}

export function RescoreAllAction({ count }: { count: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      await api<{ updated: number }>("/api/graph/rescore", { method: "POST" });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <button className="btn text-[0.78rem]" onClick={run} disabled={busy}>
      <Icon name="refresh" className={`h-3.5 w-3.5 ${busy ? "animate-spin" : "text-amber"}`} />
      {busy ? "Re-scoring…" : `Re-score graph (${count})`}
    </button>
  );
}
