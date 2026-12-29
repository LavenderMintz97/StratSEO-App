CREATE TABLE `auth_attempts` (
	`key` text PRIMARY KEY NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `auth_sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `backlinks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`project_id` integer,
	`source_url` text NOT NULL,
	`source_domain` text NOT NULL,
	`target_url` text NOT NULL,
	`target_domain` text NOT NULL,
	`anchor_text` text DEFAULT '' NOT NULL,
	`anchor_type` text DEFAULT 'unknown' NOT NULL,
	`placement` text DEFAULT 'content' NOT NULL,
	`rel` text DEFAULT 'dofollow' NOT NULL,
	`first_seen` text,
	`seen_count` text,
	`dr` text,
	`ur` text,
	`ahrefs_rank` text,
	`spam_score` text,
	`referring_domains` text,
	`monthly_traffic` text,
	`metric_provenance` text,
	`dofollow_pages` text,
	`site_wide` integer DEFAULT false,
	`indexed` integer DEFAULT true,
	`cms` text,
	`registrar` text,
	`ip_block` text,
	`asn` text,
	`template_hash` text,
	`price` text,
	`score` integer DEFAULT 0 NOT NULL,
	`verdict` text DEFAULT 'unscored' NOT NULL,
	`factors` text,
	`flags` text,
	`metrics` text,
	`notes` text,
	`status` text DEFAULT 'candidate' NOT NULL,
	`source` text DEFAULT 'manual' NOT NULL,
	`last_checked_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `checker_results` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`result` text NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `mcp_connections` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`name` text NOT NULL,
	`vendor` text DEFAULT 'ahrefs' NOT NULL,
	`transport` text DEFAULT 'streamable_http' NOT NULL,
	`base_url` text NOT NULL,
	`auth_token` text,
	`headers` text,
	`enabled` integer DEFAULT true NOT NULL,
	`last_status` text DEFAULT 'never' NOT NULL,
	`last_error` text,
	`tools` text,
	`tool_count` integer DEFAULT 0 NOT NULL,
	`last_checked_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `mfa_challenges` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `mfa_settings` (
	`user_id` integer PRIMARY KEY NOT NULL,
	`secret` text NOT NULL,
	`enabled` integer DEFAULT false NOT NULL,
	`setup_expires_at` integer,
	`last_counter` integer,
	`recovery_hashes` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `parasite_targets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`project_id` integer,
	`name` text NOT NULL,
	`url` text NOT NULL,
	`root_domain` text NOT NULL,
	`category` text DEFAULT 'blog' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`verdict` text DEFAULT 'unscored' NOT NULL,
	`dr` text,
	`ur` text,
	`spam_score` text,
	`trust_flow` text,
	`citation_flow` text,
	`referring_domains` text,
	`monthly_traffic` text,
	`metric_provenance` text,
	`traffic_value` text,
	`age_years` text,
	`dofollow_ratio` text,
	`foreign_traffic_pct` text,
	`cms` text,
	`guest_posts` integer DEFAULT false,
	`comments_open` integer DEFAULT false,
	`score` integer DEFAULT 0 NOT NULL,
	`factors` text,
	`recommendations` text,
	`manual_flags` text,
	`live` text,
	`notes` text,
	`tags` text,
	`source` text DEFAULT 'manual' NOT NULL,
	`last_scanned_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `projects` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`name` text NOT NULL,
	`seed_domain` text,
	`description` text,
	`settings` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `scans` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` integer NOT NULL,
	`entity_label` text NOT NULL,
	`kind` text NOT NULL,
	`score` integer DEFAULT 0 NOT NULL,
	`verdict` text DEFAULT 'unscored' NOT NULL,
	`summary` text,
	`findings` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email` text NOT NULL,
	`password_hash` text NOT NULL,
	`name` text NOT NULL,
	`company` text,
	`role` text DEFAULT 'seo_specialist' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_uidx` ON `users` (`email`);