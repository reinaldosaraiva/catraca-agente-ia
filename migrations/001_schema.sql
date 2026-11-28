-- 001_schema.sql: schema completo do produto (F01, D5/D6). Única migração do workstream.

CREATE TABLE users (
  id            text PRIMARY KEY CHECK (id ~ '^usr_[a-z0-9]{8}$'),
  name          text NOT NULL CHECK (length(btrim(name)) > 0),
  email         text NOT NULL,
  password_hash text NOT NULL,
  role          text NOT NULL CHECK (role IN ('participant','organizer')),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_lower_uq ON users (lower(email));

CREATE TABLE sessions (
  id         text PRIMARY KEY,                       -- 32 bytes aleatórios em base64url
  user_id    text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE events (
  id           text PRIMARY KEY CHECK (id ~ '^evt_[a-z0-9]{8}$'),
  organizer_id text NOT NULL REFERENCES users(id),
  name         text NOT NULL CHECK (length(btrim(name)) > 0),
  venue        text NOT NULL CHECK (length(btrim(venue)) > 0),
  starts_at    timestamptz NOT NULL,
  capacity     integer NOT NULL CHECK (capacity >= 1),
  price_cents  integer NOT NULL CHECK (price_cents > 0),
  status       text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','cancelled')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz NULL,
  cancelled_at timestamptz NULL
);
CREATE INDEX events_organizer_idx ON events (organizer_id);
CREATE INDEX events_status_idx ON events (status);

CREATE TABLE tickets (
  id                 text PRIMARY KEY CHECK (id ~ '^tkt_[a-z0-9]{8}$'),
  code               char(8) NOT NULL UNIQUE CHECK (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  event_id           text NOT NULL REFERENCES events(id),
  user_id            text NULL REFERENCES users(id),
  buyer_email        text NOT NULL,
  channel            text NOT NULL CHECK (channel IN ('web','partner')),
  price_cents        integer NOT NULL CHECK (price_cents > 0),
  status             text NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending','confirmed','declined','cancelled','refunded')),
  checked_in_at      timestamptz NULL,
  card_last4         char(4) NOT NULL CHECK (card_last4 ~ '^[0-9]{4}$'),
  gateway_outcome    text NOT NULL CHECK (gateway_outcome IN ('approved','declined')),
  gateway_respond_at timestamptz NOT NULL,
  resolved_at        timestamptz NULL,
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tickets_event_status_idx ON tickets (event_id, status);
CREATE INDEX tickets_user_idx ON tickets (user_id);
CREATE INDEX tickets_pending_due_idx ON tickets (gateway_respond_at) WHERE status = 'pending';

CREATE VIEW event_stats AS
SELECT e.id                                                                  AS event_id,
       e.capacity                                                            AS capacity,
       e.status                                                              AS event_status,
       count(t.id) FILTER (WHERE t.status = 'pending')::int                  AS pending,
       count(t.id) FILTER (WHERE t.status = 'confirmed')::int                AS confirmed,
       count(t.id) FILTER (WHERE t.status = 'declined')::int                 AS declined,
       count(t.id) FILTER (WHERE t.status = 'cancelled')::int                AS cancelled,
       count(t.id) FILTER (WHERE t.status = 'refunded')::int                 AS refunded,
       count(t.id) FILTER (WHERE t.status = 'confirmed'
                             AND t.checked_in_at IS NOT NULL)::int           AS checkins,
       count(t.id) FILTER (WHERE t.status IN ('pending','confirmed'))::int   AS occupied,
       CASE WHEN e.status = 'cancelled' THEN 0
            ELSE e.capacity - count(t.id) FILTER (WHERE t.status IN ('pending','confirmed'))::int
       END                                                                   AS available,
       coalesce(sum(t.price_cents) FILTER (WHERE t.status = 'confirmed'), 0)::int AS revenue_cents
FROM events e
LEFT JOIN tickets t ON t.event_id = e.id
GROUP BY e.id;
