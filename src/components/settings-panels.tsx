"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, type ProjectView } from "@/lib/client";
import { Chip, Icon, Panel } from "./ui";

function Status({ msg }: { msg: { tone: string; text: string } | null }) {
  if (!msg) return null;
  return <span className={`text-[0.74rem] tone-${msg.tone} inline-flex items-center gap-1.5`}>{msg.text}</span>;
}

export function ProfileForm({ user }: { user: { name: string; email: string; company: string | null; role: string } }) {
  const router = useRouter();
  const [v, setV] = useState({ name: user.name, company: user.company ?? "", role: user.role });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: string; text: string } | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/api/account", { method: "PATCH", body: JSON.stringify(v) });
      setMsg({ tone: "mint", text: "Profile saved." });
      router.refresh();
    } catch (err) {
      setMsg({ tone: "toxic", text: err instanceof Error ? err.message : "Save failed" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="label">Name</span>
          <input className="field mt-1.5" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </label>
        <label className="block">
          <span className="label">Agency / client</span>
          <input className="field mt-1.5" value={v.company} onChange={(e) => setV({ ...v, company: e.target.value })} />
        </label>
        <label className="block">
          <span className="label">Email</span>
          <input className="field mt-1.5 opacity-60" value={user.email} readOnly />
        </label>
        <label className="block">
          <span className="label">Role</span>
          <select className="field mt-1.5" value={v.role} onChange={(e) => setV({ ...v, role: e.target.value })}>
            {[
              ["seo_specialist", "SEO Specialist"],
              ["seo_strategist", "SEO Strategist"],
              ["link_manager", "Link Manager"],
              ["agency_lead", "Agency Lead"],
            ].map(([val, label]) => (
              <option key={val} value={val}>{label}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex items-center gap-3">
        <button className="btn btn-primary text-[0.8rem]" disabled={busy}>
          {busy ? "Saving…" : "Save profile"}
        </button>
        <Status msg={msg} />
      </div>
    </form>
  );
}

export function PasswordForm() {
  const [v, setV] = useState({ current: "", next: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: string; text: string } | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (v.next !== v.confirm) {
      setMsg({ tone: "toxic", text: "New passwords do not match." });
      return;
    }
    setBusy(true);
    try {
      await api("/api/account", { method: "POST", body: JSON.stringify({ action: "password", current: v.current, next: v.next }) });
      setMsg({ tone: "mint", text: "Password changed. Sign in again on all devices." });
      setV({ current: "", next: "", confirm: "" });
    } catch (err) {
      setMsg({ tone: "toxic", text: err instanceof Error ? err.message : "Rotation failed" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="label">Current</span>
          <input className="field mt-1.5" type="password" required value={v.current} onChange={(e) => setV({ ...v, current: e.target.value })} />
        </label>
        <label className="block">
          <span className="label">New</span>
          <input className="field mt-1.5" type="password" minLength={12} required value={v.next} onChange={(e) => setV({ ...v, next: e.target.value })} />
        </label>
        <label className="block">
          <span className="label">Confirm</span>
          <input className="field mt-1.5" type="password" minLength={12} required value={v.confirm} onChange={(e) => setV({ ...v, confirm: e.target.value })} />
        </label>
      </div>
      <div className="flex items-center gap-3">
        <button className="btn text-[0.8rem]" disabled={busy}>
          <Icon name="shield" className="h-4 w-4 text-mint" /> {busy ? "Rotating…" : "Rotate password"}
        </button>
        <Status msg={msg} />
      </div>
    </form>
  );
}

export function ProjectManager({ projects }: { projects: ProjectView[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [seedDomain, setSeed] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: string; text: string } | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/api/projects", { method: "POST", body: JSON.stringify({ name, seedDomain }) });
      setName("");
      setSeed("");
      setMsg({ tone: "mint", text: "Project created." });
      router.refresh();
    } catch (err) {
      setMsg({ tone: "toxic", text: err instanceof Error ? err.message : "Create failed" });
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: number) {
    try {
      await api(`/api/projects?id=${id}`, { method: "DELETE" });
      setMsg({ tone: "amber", text: "Project removed; records kept and unassigned." });
      router.refresh();
    } catch (err) {
      setMsg({ tone: "toxic", text: err instanceof Error ? err.message : "Delete failed" });
    }
  }

  return (
    <Panel title="Projects" subtitle="Group audits by client or campaign" right={<Status msg={msg} />}>
      <ul className="space-y-2">
        {projects.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-3 border-b border-[rgba(31,47,66,0.5)] pb-2 last:border-0">
            <span className="font-medium text-[0.82rem] text-fog">{p.name}</span>
            {p.seedDomain && <Chip tone="cyan">{p.seedDomain}</Chip>}
            <span className="mono ml-auto text-[0.68rem] text-dim">{new Date(p.createdAt).toLocaleDateString()}</span>
            <button className="btn btn-danger !py-1 text-[0.7rem]" onClick={() => remove(p.id)}>
              <Icon name="trash" className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
        {!projects.length && <li className="text-[0.78rem] text-mute">No projects yet.</li>}
      </ul>
      <form onSubmit={create} className="mt-3 grid gap-2 sm:grid-cols-[1.4fr_1fr_auto]">
        <input className="field" placeholder="Project name" value={name} onChange={(e) => setName(e.target.value)} required />
        <input className="field mono" placeholder="seed-domain.com" value={seedDomain} onChange={(e) => setSeed(e.target.value)} />
        <button className="btn btn-primary text-[0.78rem]" disabled={busy}>
          <Icon name="plus" className="h-4 w-4" /> Add
        </button>
      </form>
    </Panel>
  );
}

export function DangerZone() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: string; text: string } | null>(null);

  async function purge() {
    setBusy(true);
    try {
      await api("/api/account", { method: "POST", body: JSON.stringify({ action: "purge", confirm: text }) });
      setMsg({ tone: "amber", text: "All parasite targets, backlinks, scans and MCP connections deleted." });
      setText("");
      router.refresh();
    } catch (err) {
      setMsg({ tone: "toxic", text: err instanceof Error ? err.message : "Purge rejected" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Danger zone" subtitle="Irreversible deletion of workspace data">
      <div className="flex flex-wrap items-center gap-3">
        <input className="field mono max-w-[200px]" placeholder="type PURGE" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn btn-danger text-[0.78rem]" onClick={purge} disabled={busy || text !== "PURGE"}>
          <Icon name="trash" className="h-4 w-4" /> {busy ? "Deleting…" : "Purge audit data"}
        </button>
        <Status msg={msg} />
      </div>
      <p className="mt-2 text-[0.72rem] leading-relaxed text-dim">
        Your account remains; project definitions, scored entities and their audit trails are removed. MCP bearer tokens are deleted alongside the
        connection rows.
      </p>
    </Panel>
  );
}
