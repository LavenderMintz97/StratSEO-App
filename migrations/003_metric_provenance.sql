ALTER TABLE parasite_targets ADD COLUMN IF NOT EXISTS metric_provenance jsonb;
ALTER TABLE backlinks ADD COLUMN IF NOT EXISTS metric_provenance jsonb;
