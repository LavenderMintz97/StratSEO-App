CREATE TABLE IF NOT EXISTS mfa_settings (user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, secret text NOT NULL, enabled boolean NOT NULL DEFAULT false, setup_expires_at timestamptz, last_counter integer, recovery_hashes jsonb);
CREATE TABLE IF NOT EXISTS mfa_challenges (token_hash text PRIMARY KEY, user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at timestamptz NOT NULL);
CREATE INDEX IF NOT EXISTS mfa_challenges_user_idx ON mfa_challenges(user_id);
