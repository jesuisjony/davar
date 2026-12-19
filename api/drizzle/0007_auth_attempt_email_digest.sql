ALTER TABLE auth_attempts ADD COLUMN IF NOT EXISTS email_digest text;
CREATE INDEX IF NOT EXISTS auth_attempts_email_digest_idx ON auth_attempts (email_digest);
