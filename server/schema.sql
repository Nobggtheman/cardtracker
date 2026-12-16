-- Safe to run again: every statement only creates what is missing, so
-- `npm run db:init` also upgrades an existing database.

-- A shop is one business using CardTracker. Every card belongs to one shop.
CREATE TABLE IF NOT EXISTS shops (
  id         SERIAL PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- People who can sign in. role: 'owner' (full access), 'staff' and 'customer'
-- are reserved for later steps.
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  shop_id       INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  email         TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'staff', 'customer')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One account per email address, ignoring upper/lower case.
CREATE UNIQUE INDEX IF NOT EXISTS users_email_idx ON users (lower(email));

-- Signed-in browsers. Only a hash of the cookie's token is stored, so a leaked
-- database can't be used to sign in.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cards (
  id                  SERIAL PRIMARY KEY,
  player              TEXT NOT NULL,
  year                INTEGER,
  brand               TEXT,            -- Topps, Panini, Bowman...
  set_name            TEXT,            -- Chrome, Prizm, Select...
  card_number         TEXT,
  parallel            TEXT,            -- Purple Refractor, Silver...
  serial_number       TEXT,            -- e.g. 12/75
  sport               TEXT,
  grade               TEXT,            -- Raw, PSA 10, BGS 9.5...
  quantity            INTEGER NOT NULL DEFAULT 1,
  purchase_price      NUMERIC(10, 2),
  current_price       NUMERIC(10, 2),
  price_updated_at    TIMESTAMPTZ,
  location            TEXT,            -- which box / binder it is physically in
  personal_collection BOOLEAN NOT NULL DEFAULT false,  -- PC cards never trigger sell alerts
  alert_threshold_pct NUMERIC(6, 2),   -- per-card override of ALERT_THRESHOLD_PCT
  photo_path          TEXT,
  notes               TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cards_player_idx ON cards (lower(player));

CREATE TABLE IF NOT EXISTS price_history (
  id          SERIAL PRIMARY KEY,
  card_id     INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  price       NUMERIC(10, 2) NOT NULL,
  source      TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS price_history_card_idx ON price_history (card_id, recorded_at);

CREATE TABLE IF NOT EXISTS alerts (
  id         SERIAL PRIMARY KEY,
  card_id    INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  old_price  NUMERIC(10, 2) NOT NULL,
  new_price  NUMERIC(10, 2) NOT NULL,
  pct_change NUMERIC(8, 2) NOT NULL,
  read       BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id         SERIAL PRIMARY KEY,
  endpoint   TEXT NOT NULL UNIQUE,
  keys       JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Added with logins: which shop owns each card, and which user each browser
-- subscription belongs to. Existing rows are claimed by the first account
-- created on the setup screen.
ALTER TABLE cards ADD COLUMN IF NOT EXISTS shop_id INTEGER REFERENCES shops(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS cards_shop_idx ON cards (shop_id);
ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;

-- Which shops each customer has joined. A customer can belong to many shops;
-- users.shop_id is the one they're currently looking at.
CREATE TABLE IF NOT EXISTS shop_customers (
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shop_id   INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, shop_id)
);
-- Customers who signed up before this table existed joined their current shop.
INSERT INTO shop_customers (user_id, shop_id)
SELECT id, shop_id FROM users WHERE role = 'customer'
ON CONFLICT DO NOTHING;

-- Sealed product a shop sells: hobby boxes, blasters, packs, cases...
-- `cost` is what the shop paid and is never shown to customers.
-- Hidden boxes (visible = false) only show in the shop's own list.
CREATE TABLE IF NOT EXISTS products (
  id           SERIAL PRIMARY KEY,
  shop_id      INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,           -- "2025 Bowman Chrome Baseball Hobby Box"
  sport        TEXT,
  year         INTEGER,
  brand        TEXT,                    -- Topps, Panini...
  product_type TEXT,                    -- Hobby box, Blaster, Mega, Pack, Case...
  price        NUMERIC(10, 2),          -- what customers pay
  cost         NUMERIC(10, 2),          -- what the shop paid (private)
  quantity     INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  description  TEXT,                    -- shown to customers: what's inside, odds...
  photo_path   TEXT,
  visible      BOOLEAN NOT NULL DEFAULT true,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS products_shop_idx ON products (shop_id);

-- Pick-your-team breaks. A break opens one or more sealed boxes; each spot is
-- one team that a customer reserves (and pays for at the shop). Spots are
-- never assigned at random.
-- status: 'open' (taking reservations), 'closed' (no new reservations),
-- 'done' (boxes opened), 'cancelled' (boxes go back into stock).
CREATE TABLE IF NOT EXISTS breaks (
  id           SERIAL PRIMARY KEY,
  shop_id      INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  sport        TEXT,
  product_id   INTEGER REFERENCES products(id) ON DELETE SET NULL,  -- the box being opened
  box_count    INTEGER NOT NULL DEFAULT 0 CHECK (box_count >= 0),   -- taken out of that box's stock
  scheduled_at TIMESTAMPTZ,
  description  TEXT,                                                -- rules, shipping, what's included
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'done', 'cancelled')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS breaks_shop_idx ON breaks (shop_id);

-- One team in a break. A spot is held by a customer account or a walk-in name.
CREATE TABLE IF NOT EXISTS break_spots (
  id           SERIAL PRIMARY KEY,
  break_id     INTEGER NOT NULL REFERENCES breaks(id) ON DELETE CASCADE,
  team         TEXT NOT NULL,
  price        NUMERIC(10, 2),
  sort_order   INTEGER NOT NULL DEFAULT 0,
  customer_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  walk_in_name TEXT,
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reserved', 'paid')),
  reserved_at  TIMESTAMPTZ,
  paid_at      TIMESTAMPTZ,
  UNIQUE (break_id, team)
);
CREATE INDEX IF NOT EXISTS break_spots_customer_idx ON break_spots (customer_id);

-- Pokémon cards live in the same inventory as sports cards. `game` says which
-- kind a card is; for Pokémon, `player` holds the card name (e.g. "Charizard"),
-- `parallel` the variant (Holo, Reverse Holo, 1st Edition...), and `rarity` and
-- `language` are Pokémon-only. Only sports cards get automatic price checks.
ALTER TABLE cards ADD COLUMN IF NOT EXISTS game TEXT NOT NULL DEFAULT 'sports' CHECK (game IN ('sports', 'pokemon'));
ALTER TABLE cards ADD COLUMN IF NOT EXISTS rarity TEXT;
ALTER TABLE cards ADD COLUMN IF NOT EXISTS language TEXT;
CREATE INDEX IF NOT EXISTS cards_shop_game_idx ON cards (shop_id, game);
