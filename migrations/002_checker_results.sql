CREATE TABLE IF NOT EXISTS checker_results (
  id text PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  result jsonb NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS checker_results_expires_idx ON checker_results(expires_at);
