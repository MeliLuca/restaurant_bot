-- Guest app database (cloud). Holds only what guests may see or did:
-- no staff, no PINs, no till history, no customer records.
-- Shapes of the jsonb columns: packages/qr-contracts.

create extension if not exists pgcrypto;

-- PUBLISHED BY THE BRIDGE ----------------------------------------------------

-- singletons: the latest copy wins
create table menu_snapshot (
  id          boolean primary key default true check (id),
  version     text not null,
  data        jsonb not null,             -- MenuSnapshot
  received_at timestamptz not null default now()
);

create table settings_snapshot (
  id          boolean primary key default true check (id),
  data        jsonb not null,             -- SettingsSnapshot
  received_at timestamptz not null default now()
);

create table bridge_heartbeat (
  id           boolean primary key default true check (id),
  last_seen_at timestamptz not null default now()
);

-- one row per seating: a table re-opened for new guests is a NEW session
create table table_sessions (
  id          uuid primary key default gen_random_uuid(),
  qr_token    text not null check (qr_token ~ '^[0-9a-f]{32}$'),
  table_id    uuid not null,              -- local tables.id
  table_label text not null,
  order_id    uuid not null unique,       -- local orders.id
  covers      int,
  status      text not null default 'active' check (status in ('active', 'closed')),
  opened_at   timestamptz not null,
  closed_at   timestamptz
);
-- at most one active session per QR
create unique index table_sessions_one_active
  on table_sessions (qr_token) where status = 'active';

create table bill_snapshots (
  session_id  uuid primary key references table_sessions(id) on delete cascade,
  version     text not null,
  data        jsonb not null,             -- BillSnapshot
  received_at timestamptz not null default now()
);

-- GUESTS -----------------------------------------------------------------------

create table devices (
  id         uuid primary key default gen_random_uuid(),
  session_id uuid not null references table_sessions(id) on delete cascade,
  label      text not null,               -- "Telefono 2" or the name typed
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index devices_session on devices (session_id);

create table cart_lines (
  id                     uuid primary key default gen_random_uuid(),
  session_id             uuid not null references table_sessions(id) on delete cascade,
  device_id              uuid not null references devices(id) on delete cascade,
  menu_item_id           uuid not null,
  quantity               int not null check (quantity between 1 and 20),
  removed_ingredient_ids uuid[] not null default '{}',
  added_ingredient_ids   uuid[] not null default '{}',
  note_ids               uuid[] not null default '{}',
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index cart_lines_session on cart_lines (session_id);

create table rounds (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references table_sessions(id) on delete cascade,
  device_id   uuid references devices(id) on delete set null,  -- who pressed "Invia"
  status      text not null default 'pending'
                check (status in ('pending', 'accepted', 'rejected')),
  reason      text,                        -- RejectReason, whole round
  printed     boolean,
  created_at  timestamptz not null default now(),
  applied_at  timestamptz
);
create index rounds_pending on rounds (created_at) where status = 'pending';
create index rounds_session on rounds (session_id);

create table round_lines (
  id                     uuid primary key,  -- = the cart line id it came from
  round_id               uuid not null references rounds(id) on delete cascade,
  menu_item_id           uuid not null,
  name                   text not null,     -- as shown when sent
  quantity               int not null check (quantity between 1 and 20),
  removed_ingredient_ids uuid[] not null default '{}',
  added_ingredient_ids   uuid[] not null default '{}',
  note_ids               uuid[] not null default '{}',
  added_by               text not null,
  status                 text not null default 'pending'
                           check (status in ('pending', 'accepted', 'rejected')),
  reason                 text,
  order_item_id          uuid               -- local order_items.id once accepted
);
create index round_lines_round on round_lines (round_id);

-- PAYMENTS ---------------------------------------------------------------------

create table payments (
  id                  uuid primary key default gen_random_uuid(),
  session_id          uuid not null references table_sessions(id) on delete cascade,
  device_id           uuid references devices(id) on delete set null,
  mode                text not null check (mode in ('full', 'items', 'even')),
  item_ids            uuid[] not null default '{}',
  shares              int check (shares is null or shares between 2 and 50),
  amount_cents        int not null check (amount_cents > 0),
  currency            text not null,
  provider            text not null,
  provider_ref        text,
  status              text not null default 'created'
                        check (status in ('created', 'pending', 'succeeded', 'recorded',
                                          'failed', 'canceled', 'expired')),
  -- lines stay locked for other phones until this time (pending payments)
  locked_until        timestamptz not null,
  bill_version        text not null,        -- the bill the amount was computed on
  succeeded_at        timestamptz,
  recorded_at         timestamptz,
  record_status       text check (record_status in ('recorded', 'recorded_with_mismatch', 'failed')),
  record_message      text,
  local_payment_id    uuid,
  created_at          timestamptz not null default now()
);
create unique index payments_provider_ref on payments (provider, provider_ref)
  where provider_ref is not null;
create index payments_session on payments (session_id);
create index payments_to_record on payments (succeeded_at) where status = 'succeeded';

-- RATE LIMITS --------------------------------------------------------------------

-- fixed-window counters: key like 'ip:1.2.3.4:join' or 'session:<id>:rounds'
create table rate_limits (
  key          text not null,
  window_start timestamptz not null,
  hits         int not null default 0,
  primary key (key, window_start)
);

create table if not exists schema_migrations (
  name       text primary key,
  applied_at timestamptz not null default now()
);
