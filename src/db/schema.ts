import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/* ------------------------------------------------------------------ users */

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    name: text("name").notNull(),
    company: text("company"),
    role: text("role").notNull().default("seo_specialist"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("users_email_uidx").on(t.email)],
);

export const authSessions = pgTable("auth_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
export const authAttempts = pgTable("auth_attempts", {
  key: text("key").primaryKey(), attempts: integer("attempts").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const checkerResults = pgTable("checker_results", {
  id: text("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  result: jsonb("result").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const mfaSettings = pgTable("mfa_settings", {
  userId: integer("user_id").primaryKey().references(()=>users.id,{onDelete:"cascade"}),
  secret: text("secret").notNull(), enabled: boolean("enabled").notNull().default(false),
  setupExpiresAt: timestamp("setup_expires_at",{withTimezone:true}),
  lastCounter: integer("last_counter"), recoveryHashes: jsonb("recovery_hashes"),
});
export const mfaChallenges = pgTable("mfa_challenges", {
  tokenHash: text("token_hash").primaryKey(), userId: integer("user_id").notNull().references(()=>users.id,{onDelete:"cascade"}),
  expiresAt: timestamp("expires_at",{withTimezone:true}).notNull(),
});

/* --------------------------------------------------------------- projects */

export const projects = pgTable("projects", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  seedDomain: text("seed_domain"),
  description: text("description"),
  settings: jsonb("settings"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ------------------------------------------------------- parasite targets */



export const parasiteTargets = pgTable("parasite_targets", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  projectId: integer("project_id").references(() => projects.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  url: text("url").notNull(),
  rootDomain: text("root_domain").notNull(),
  category: text("category").notNull().default("blog"),
  status: text("status").notNull().default("active"),
  verdict: text("verdict").notNull().default("unscored"),

  dr: numeric("dr"),
  ur: numeric("ur"),
  spamScore: numeric("spam_score"),
  trustFlow: numeric("trust_flow"),
  citationFlow: numeric("citation_flow"),
  referringDomains: numeric("referring_domains"),
  monthlyTraffic: numeric("monthly_traffic"),
  metricProvenance: jsonb("metric_provenance"),
  trafficValue: numeric("traffic_value"),
  ageYears: numeric("age_years"),
  dofollowRatio: numeric("dofollow_ratio"),
  foreignTrafficPct: numeric("foreign_traffic_pct"),
  cms: text("cms"),
  guestPosts: boolean("guest_posts").default(false),
  commentsOpen: boolean("comments_open").default(false),

  score: integer("score").notNull().default(0),
  factors: jsonb("factors"),
  recommendations: jsonb("recommendations"),
  manualFlags: jsonb("manual_flags"),
  live: jsonb("live"),
  notes: text("notes"),
  tags: text("tags"),
  source: text("source").notNull().default("manual"),

  lastScannedAt: timestamp("last_scanned_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/* --------------------------------------------------------------- backlinks */

export const backlinks = pgTable("backlinks", {
  id: serial("id").primaryKey(),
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
  firstSeen: numeric("first_seen"),
  seenCount: numeric("seen_count"),

  dr: numeric("dr"),
  ur: numeric("ur"),
  ahrefsRank: numeric("ahrefs_rank"),
  spamScore: numeric("spam_score"),
  referringDomains: numeric("referring_domains"),
  monthlyTraffic: numeric("monthly_traffic"),
  metricProvenance: jsonb("metric_provenance"),
  dofollowPages: numeric("dofollow_pages"),
  siteWide: boolean("site_wide").default(false),
  indexed: boolean("indexed").default(true),

  cms: text("cms"),
  registrar: text("registrar"),
  ipBlock: text("ip_block"),
  asn: text("asn"),
  templateHash: text("template_hash"),
  price: numeric("price"),

  score: integer("score").notNull().default(0),
  verdict: text("verdict").notNull().default("unscored"),
  factors: jsonb("factors"),
  flags: jsonb("flags"),
  metrics: jsonb("metrics"),
  notes: text("notes"),
  status: text("status").notNull().default("candidate"),
  source: text("source").notNull().default("manual"),
  lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ------------------------------------------------------------------ scans */

export const scans = pgTable("scans", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  entityType: text("entity_type").notNull(),
  entityId: integer("entity_id").notNull(),
  entityLabel: text("entity_label").notNull(),
  kind: text("kind").notNull(),
  score: integer("score").notNull().default(0),
  verdict: text("verdict").notNull().default("unscored"),
  summary: text("summary"),
  findings: jsonb("findings"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/* -------------------------------------------------------- mcp connections */

export const mcpConnections = pgTable("mcp_connections", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  vendor: text("vendor").notNull().default("ahrefs"),
  transport: text("transport").notNull().default("streamable_http"),
  baseUrl: text("base_url").notNull(),
  authToken: text("auth_token"),
  headers: jsonb("headers"),
  enabled: boolean("enabled").notNull().default(true),
  lastStatus: text("last_status").notNull().default("never"),
  lastError: text("last_error"),
  tools: jsonb("tools"),
  toolCount: integer("tool_count").notNull().default(0),
  lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
