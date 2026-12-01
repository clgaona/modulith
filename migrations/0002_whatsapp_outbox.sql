CREATE TABLE whatsapp_outbox (
  incoming_id TEXT PRIMARY KEY NOT NULL,
  channel TEXT NOT NULL DEFAULT 'whatsapp' CHECK (channel = 'whatsapp'),
  waba_id TEXT NOT NULL,
  phone_number_id TEXT NOT NULL,
  sender_key TEXT NOT NULL CHECK (length(sender_key) = 64),
  received_at INTEGER NOT NULL,
  reply_until INTEGER NOT NULL,
  message_type TEXT NOT NULL CHECK (message_type = 'text'),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'sending', 'accepted', 'ambiguous', 'failed', 'expired')),
  reply_id TEXT UNIQUE,
  delivery_status TEXT CHECK (delivery_status IN ('sent', 'failed', 'delivered', 'read')),
  correlation_id TEXT NOT NULL UNIQUE,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
  next_attempt_at INTEGER NOT NULL,
  attempted_at INTEGER,
  updated_at INTEGER NOT NULL,
  error_code TEXT
) STRICT;

CREATE INDEX whatsapp_due ON whatsapp_outbox (waba_id, phone_number_id, status, next_attempt_at);
CREATE INDEX whatsapp_received_at ON whatsapp_outbox (received_at);
