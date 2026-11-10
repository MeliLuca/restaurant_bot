-- Ordina dal tavolo (QR): guests order and pay from their own phone.
--
-- The guest-facing app runs on the internet with its own database and never
-- touches this one. A bridge process inside the restaurant connects OUT to it,
-- publishes what guests may see (menu, open tables, bills, settings) and pulls
-- back what they did (rounds, payments). Everything below is the local half of
-- that contract. Spec: docs/superpowers/specs/2026-11-10-qr-ordering-design.md

-- TABLES: a static, unguessable QR per table ---------------------------------
-- 32 hex chars from a v4 uuid (122 random bits). Not the table name: the name
-- is printed on the table, the token must not be derivable from it.
alter table tables
  add column qr_token text not null unique
    default replace(gen_random_uuid()::text, '-', '');

-- MENU: what the online menu shows -------------------------------------------
alter table menu_items
  add column description text
    check (description is null or btrim(description) <> ''),
  -- photos are planned; stored now, not shown yet
  add column photo_url text,
  add column visible_online boolean not null default true;

alter table categories
  add column visible_online boolean not null default true;

-- ORDER LINES: who put the line on the bill ----------------------------------
alter table order_items
  add column source text not null default 'staff'
    check (source in ('staff', 'qr'));

-- PAYMENTS: taken at the till or online --------------------------------------
-- external_id is the guest app's payment id: unique, so recording the same
-- online payment twice (a repeated bridge ack) is impossible by construction.
alter table order_payments
  add column method text not null default 'till'
    check (method in ('till', 'online')),
  add column provider text,
  add column provider_ref text,
  add column external_id uuid unique,
  add constraint order_payments_online_has_ref
    check (method = 'till' or (provider is not null and external_id is not null));

-- ROUNDS ALREADY APPLIED: idempotency for guest rounds ------------------------
-- The bridge writes the round's lines and this row in one go; a round id seen
-- here again is answered from `result` instead of being sent to the kitchen
-- twice.
create table qr_applied_rounds (
  round_id   uuid primary key,
  order_id   uuid references orders(id) on delete set null,
  result     jsonb not null,
  applied_at timestamptz not null default now()
);

-- SETTINGS: staff switches for the module (singleton) ------------------------
create table qr_ordering_settings (
  id               boolean primary key default true check (id),
  -- off: every QR shows "not available", no round is accepted
  enabled          boolean not null default false,
  -- off: guests cannot add/remove ingredients nor pick note rapide
  allow_variations boolean not null default true,
  -- which online payment modes guests may use; all off = no "Paga" button
  pay_full         boolean not null default false,
  pay_items        boolean not null default false,
  pay_even         boolean not null default false,
  -- where the guest app lives, e.g. https://ordina.example.com (QR base URL)
  public_url       text check (public_url is null or public_url ~ '^https?://'),
  updated_at       timestamptz not null default now()
);
insert into qr_ordering_settings (id) values (true);

-- BRIDGE STATUS: last contact, for Settings → Ordini QR (singleton) ----------
create table qr_bridge_status (
  id              boolean primary key default true check (id),
  last_contact_at timestamptz,
  last_error      text,
  updated_at      timestamptz not null default now()
);
insert into qr_bridge_status (id) values (true);

-- PERMISSION: who may change the module's switches ---------------------------
-- Same rule as override_price: whoever is already trusted with the menu.
update roles
set permissions = permissions || 'manage_qr_ordering'::text
where 'manage_menu' = any (permissions)
  and not ('manage_qr_ordering' = any (permissions));
