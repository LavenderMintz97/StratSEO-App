import type { LiveScan, Verdict } from "./scoring";

export type CheckerMode = "parasite" | "backlink";
export type FindingStatus = "pass" | "review" | "info";
export type Finding = { id: string; title: string; status: FindingStatus; detail: string; points: number; evidence?: string[] };
export type CheckedLink = { href: string; anchor: string; rel: string; placement: string; external: boolean; hidden: boolean; matchesTarget: boolean };
export type CheckerResult = {
  id: string;
  mode: CheckerMode;
  url: string;
  targetUrl: string | null;
  domain: string;
  checkedAt: string;
  durationMs: number;
  score: number;
  verdict: Verdict;
  summary: string;
  checks: Finding[];
  links: CheckedLink[];
  live: LiveScan;
  page: { canonical: string | null; robotsMeta: string | null; noindex: boolean; https: boolean };
  network: { ip: string; ipBlock: string | null; sharedDomains: string[]; comparedSources: number; scope: "workspace" | "page-only" };
  backlink: { targetUrl: string; found: boolean; matches: CheckedLink[] } | null;
  limitations: string[];
  saved?: { id: number; href: string };
};

export const CHECKER_GRADES: Record<Verdict, { label: string; color: string }> = {
  clean: { label: "Low observed risk", color: "#4fe3b0" },
  watch: { label: "Review recommended", color: "#ffc24b" },
  risky: { label: "Elevated risk signals", color: "#ff7a45" },
  toxic: { label: "High risk signals", color: "#ff4d7e" },
  unscored: { label: "Not enough evidence", color: "#8398ad" },
};
