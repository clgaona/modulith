CREATE TABLE lead_storage (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  environment TEXT NOT NULL CHECK (environment IN ('test', 'production'))
) STRICT;

CREATE TABLE leads (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(id) = 36),
  received_at TEXT NOT NULL,
  last_interaction_at TEXT NOT NULL CHECK (last_interaction_at >= received_at),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  email_key TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  municipality TEXT NOT NULL,
  department TEXT NOT NULL,
  collection TEXT NOT NULL,
  answers_json TEXT NOT NULL CHECK (json_valid(answers_json) AND json_type(answers_json) = 'object'),
  brief_json TEXT NOT NULL CHECK (json_valid(brief_json) AND json_type(brief_json) = 'object'),
  status TEXT NOT NULL DEFAULT 'nuevo',
  consent_authorized INTEGER NOT NULL CHECK (consent_authorized = 1),
  consent_text TEXT NOT NULL,
  consent_method TEXT NOT NULL,
  policy_path TEXT NOT NULL,
  policy_version TEXT NOT NULL,
  policy_sha256 TEXT NOT NULL CHECK (length(policy_sha256) = 64 AND policy_sha256 NOT GLOB '*[^0-9a-f]*'),
  content_sha256 TEXT NOT NULL CHECK (length(content_sha256) = 64 AND content_sha256 NOT GLOB '*[^0-9a-f]*')
) STRICT;

CREATE INDEX leads_received_at ON leads (received_at);
CREATE INDEX leads_email_received_at ON leads (email_key, received_at);
CREATE INDEX leads_whatsapp_received_at ON leads (whatsapp, received_at);
CREATE INDEX leads_last_interaction_at ON leads (last_interaction_at);
