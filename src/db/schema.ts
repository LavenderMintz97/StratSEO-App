import { sql } from "drizzle-orm";
import { integer, text, sqliteTable, uniqueIndex } from "drizzle-orm/sqlite-core";

/* ------------------------------------------------------------------ users */

export const users = sqliteTable(
  "users",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    name: text("name").notNull(),
    company: text("company"),
    role: text("role").notNull().default("seo_specialist"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch() * 1000)`),
  },
  (t) => [uniqueIndex("users_email_uidx").on(t.email)],
);

export const authSessions = sqliteTable("auth_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});
export const authAttempts = sqliteTable("auth_attempts", {
  key: text("key").primaryKey(), attempts: integer("attempts").notNull().default(0),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});

export const checkerResults = sqliteTable("checker_results", {
  id: text("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  result: text("result", { mode: "json" }).notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});

export const mfaSettings = sqliteTable("mfa_settings", {
  userId: integer("user_id").primaryKey().references(()=>users.id,{onDelete:"cascade"}),
  secret: text("secret").notNull(), enabled: integer("enabled", { mode: "boolean" }).notNull().default(false),
  setupExpiresAt: integer("setup_expires_at", { mode: "timestamp_ms" }),
  lastCounter: integer("last_counter"), recoveryHashes: text("recovery_hashes", { mode: "json" }),
});
export const mfaChallenges = sqliteTable("mfa_challenges", {
  tokenHash: text("token_hash").primaryKey(), userId: integer("user_id").notNull().references(()=>users.id,{onDelete:"cascade"}),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});

/* --------------------------------------------------------------- projects */

export const projects = sqliteTable("projects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  seedDomain: text("seed_domain"),
  description: text("description"),
  settings: text("settings", { mode: "json" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch() * 1000)`),
});

/* ------------------------------------------------------- parasite targets */



export const parasiteTargets = sqliteTable("parasite_targets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  projectId: integer("project_id").references(() => projects.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  url: text("url").notNull(),
  rootDomain: text("root_domain").notNull(),
  category: text("category").notNull().default("blog"),
  status: text("status").notNull().default("active"),
  verdict: text("verdict").notNull().default("unscored"),

  dr: text("dr"),
  ur: text("ur"),
  spamScore: text("spam_score"),
  trustFlow: text("trust_flow"),
  citationFlow: text("citation_flow"),
  referringDomains: text("referring_domains"),
  monthlyTraffic: text("monthly_traffic"),
  metricProvenance: text("metric_provenance", { mode: "json" }),
  trafficValue: text("traffic_value"),
  ageYears: text("age_years"),
  dofollowRatio: text("dofollow_ratio"),
  foreignTrafficPct: text("foreign_traffic_pct"),
  cms: text("cms"),
  guestPosts: integer("guest_posts", { mode: "boolean" }).default(false),
  commentsOpen: integer("comments_open", { mode: "boolean" }).default(false),

  score: integer("score").notNull().default(0),
  factors: text("factors", { mode: "json" }),
  recommendations: text("recommendations", { mode: "json" }),
  manualFlags: text("manual_flags", { mode: "json" }),
  live: text("live", { mode: "json" }),
  notes: text("notes"),
  tags: text("tags"),
  source: text("source").notNull().default("manual"),

  lastScannedAt: integer("last_scanned_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch() * 1000)`),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch() * 1000)`),
});

/* --------------------------------------------------------------- backlinks */

export const backlinks = sqliteTable("backlinks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  projectId: integer("project_id").references(() => projects.id, { onDelete: "set null" }),
  sourceUrl: text("source_url").notNull(),
  sourceDomain: text("source_domain").notNull(),
  targetUrl: text("target_url").notNull(),
  targetDomain: text("target_domain").notNull(),
  anchorText: text("anchor_text").notNull().default(""),
  anchorType: text("anchor_type").notNull().default("unknown"),
  placement: text("placement").notNull().default("content"),
  rel: text("rel").notNull().default("dofollow"),
  firstSeen: text("first_seen"),
  seenCount: text("seen_count"),

  dr: text("dr"),
  ur: text("ur"),
  ahrefsRank: text("ahrefs_rank"),
  spamScore: text("spam_score"),
  referringDomains: text("referring_domains"),
  monthlyTraffic: text("monthly_traffic"),
  metricProvenance: text("metric_provenance", { mode: "json" }),
  dofollowPages: text("dofollow_pages"),
  siteWide: integer("site_wide", { mode: "boolean" }).default(false),
  indexed: integer("indexed", { mode: "boolean" }).default(true),

  cms: text("cms"),
  registrar: text("registrar"),
  ipBlock: text("ip_block"),
  asn: text("asn"),
  templateHash: text("template_hash"),
  price: text("price"),

  score: integer("score").notNull().default(0),
  verdict: text("verdict").notNull().default("unscored"),
  factors: text("factors", { mode: "json" }),
  flags: text("flags", { mode: "json" }),
  metrics: text("metrics", { mode: "json" }),
  notes: text("notes"),
  status: text("status").notNull().default("candidate"),
  source: text("source").notNull().default("manual"),
  lastCheckedAt: integer("last_checked_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch() * 1000)`),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch() * 1000)`),
});

/* ------------------------------------------------------------------ scans */

export const scans = sqliteTable("scans", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  entityType: text("entity_type").notNull(),
  entityId: integer("entity_id").notNull(),
  entityLabel: text("entity_label").notNull(),
  kind: text("kind").notNull(),
  score: integer("score").notNull().default(0),
  verdict: text("verdict").notNull().default("unscored"),
  summary: text("summary"),
  findings: text("findings", { mode: "json" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch() * 1000)`),
});

/* -------------------------------------------------------- mcp connections */

export const mcpConnections = sqliteTable("mcp_connections", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  vendor: text("vendor").notNull().default("ahrefs"),
  transport: text("transport").notNull().default("streamable_http"),
  baseUrl: text("base_url").notNull(),
  authToken: text("auth_token"),
  headers: text("headers", { mode: "json" }),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  lastStatus: text("last_status").notNull().default("never"),
  lastError: text("last_error"),
  tools: text("tools", { mode: "json" }),
  toolCount: integer("tool_count").notNull().default(0),
  lastCheckedAt: integer("last_checked_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch() * 1000)`),
});
