-- Oya schema. Counts are one upserted row per form/day/source/kind,
-- so storage and reads stay tiny on the free tier.
CREATE TABLE users (
  id          TEXT PRIMARY KEY,
  google_sub  TEXT UNIQUE NOT NULL,
  email       TEXT NOT NULL,
  name        TEXT,
  created_at  INTEGER NOT NULL
);

CREATE TABLE forms (
  id               TEXT PRIMARY KEY,
  owner_id         TEXT NOT NULL REFERENCES users(id),
  slug             TEXT UNIQUE NOT NULL,
  title            TEXT NOT NULL,
  description      TEXT NOT NULL DEFAULT '',
  number           TEXT NOT NULL,          -- digits only, with country code
  fields_json      TEXT NOT NULL,
  message_intro    TEXT NOT NULL DEFAULT '',
  settings_json    TEXT NOT NULL DEFAULT '{}',
  status           TEXT NOT NULL DEFAULT 'active', -- active | disabled
  created_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL
);
CREATE INDEX idx_forms_owner ON forms(owner_id);

CREATE TABLE counts (
  form_id  TEXT NOT NULL,
  day      TEXT NOT NULL,                 -- YYYY-MM-DD (UTC)
  src      TEXT NOT NULL DEFAULT '',
  kind     TEXT NOT NULL,                 -- view (sampled 1 in 10) | wa (opened WhatsApp)
  n        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (form_id, day, src, kind)
);

CREATE TABLE responses (
  id            TEXT PRIMARY KEY,
  form_id       TEXT NOT NULL,
  answers_json  TEXT NOT NULL,
  created_at    INTEGER NOT NULL,
  delete_after  INTEGER NOT NULL
);
CREATE INDEX idx_responses_form ON responses(form_id, created_at DESC);
CREATE INDEX idx_responses_expiry ON responses(delete_after);

CREATE TABLE reports (
  id          TEXT PRIMARY KEY,
  form_id     TEXT,
  slug        TEXT NOT NULL,
  reason      TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  status      TEXT NOT NULL DEFAULT 'open'
);
