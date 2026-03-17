-- Web Push subscription storage
CREATE TABLE IF NOT EXISTS push_subscription (
  subscription_id SERIAL PRIMARY KEY,
  user_id         INTEGER NOT NULL REFERENCES "User"(user_id) ON DELETE CASCADE,
  endpoint        TEXT    NOT NULL,
  p256dh          TEXT    NOT NULL,
  auth            TEXT    NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, endpoint)
);

CREATE INDEX IF NOT EXISTS idx_push_subscription_user ON push_subscription(user_id);
