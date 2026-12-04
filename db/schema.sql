-- =============================================================================
-- Restaurant Management System — Database Schema
-- Target: Supabase (PostgreSQL 15+)
-- Apply before db/seed.sql
-- =============================================================================

-- ENUMS -----------------------------------------------------------------------
create type table_status       as enum ('available', 'occupied', 'dirty');
create type order_status       as enum ('open', 'paid', 'cancelled');
create type reservation_status as enum ('booked', 'seated', 'cancelled', 'no_show');

-- TABLES (physical restaurant tables) -----------------------------------------
create table tables (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,                  -- e.g. 'T1', 'Patio 3'
  capacity   int  not null check (capacity > 0),
  status     table_status not null default 'available',
  created_at timestamptz not null default now()
);

-- RESERVATIONS -----------------------------------------------------------------
create table reservations (
  id            uuid primary key default gen_random_uuid(),
  table_id      uuid not null references tables(id) on delete cascade,
  customer_name text not null,
  party_size    int  not null check (party_size > 0),
  reserved_at   timestamptz not null,               -- date + time combined
  status        reservation_status not null default 'booked',
  notes         text,
  created_at    timestamptz not null default now()
);
create index idx_reservations_table_id    on reservations(table_id);
create index idx_reservations_reserved_at on reservations(reserved_at);

-- MENU ---------------------------------------------------------------------------
create table categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  sort_order int  not null default 0
);

create table menu_items (
  id           uuid primary key default gen_random_uuid(),
  category_id  uuid not null references categories(id) on delete restrict,
  name         text not null,
  price        numeric(10,2) not null check (price >= 0),
  is_available boolean not null default true,
  sort_order   int not null default 0
);
create index idx_menu_items_category_id on menu_items(category_id);

-- ORDERS ----------------------------------------------------------------------
create table orders (
  id         uuid primary key default gen_random_uuid(),
  table_id   uuid not null references tables(id) on delete restrict,
  status     order_status not null default 'open',
  tax_rate   numeric(5,4)  not null default 0.1000, -- snapshotted per order
  subtotal   numeric(10,2) not null default 0,
  tax        numeric(10,2) not null default 0,
  total      numeric(10,2) not null default 0,
  opened_at  timestamptz not null default now(),
  closed_at  timestamptz
);
create index idx_orders_table_id on orders(table_id);
-- POS invariant: at most ONE open order per table
create unique index uniq_open_order_per_table
  on orders(table_id) where (status = 'open');

create table order_items (
  id           uuid primary key default gen_random_uuid(),
-- lines 49.00 (IVA inclusa): imponibile 44.55 + IVA 10% 4.45 = total 49.00
  menu_item_id uuid not null references menu_items(id) on delete restrict,
  quantity     int  not null check (quantity > 0),
  unit_price   numeric(10,2) not null,              -- price snapshot at order time
  created_at   timestamptz not null default now()
);
create index idx_order_items_order_id on order_items(order_id);

-- RLS (deferred to Phase 2 — uncomment when wiring Supabase; v1 runs as a
-- single shared tablet identity, so policies are intentionally permissive):
--
-- alter table tables        enable row level security;
-- alter table reservations  enable row level security;
-- alter table categories    enable row level security;
-- alter table menu_items    enable row level security;
-- alter table orders        enable row level security;
-- alter table order_items   enable row level security;
--
-- create policy "allow all" on tables        for all using (true) with check (true);
-- create policy "allow all" on reservations  for all using (true) with check (true);
-- create policy "allow all" on categories    for all using (true) with check (true);
-- create policy "allow all" on menu_items    for all using (true) with check (true);
-- create policy "allow all" on orders        for all using (true) with check (true);
-- create policy "allow all" on order_items   for all using (true) with check (true);
-- Staff, roles & permissions -------------------------------------------------
-- Roles carry a free-form permission set (text[]) so admins can define custom
-- roles in the app. Known permission keys live in src/lib/auth/permissions.ts.

create extension if not exists pgcrypto;

create table roles (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  permissions text[] not null default '{}',
  created_at  timestamptz not null default now()
);

create table app_users (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  role_id    uuid not null references roles(id) on delete restrict,
  pin_hash   text not null,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);
create index idx_app_users_role_id on app_users(role_id);

-- Keep PIN hashes out of the REST API: column-level select grant omits pin_hash.
revoke select on app_users from anon, authenticated;
grant select (id, name, role_id, is_active, created_at) on app_users
  to anon, authenticated;

-- PINs are verified and written server-side only (bcrypt via pgcrypto).
create or replace function verify_user_pin(p_user_id uuid, p_pin text)
returns boolean
language sql stable security definer set search_path = public, extensions
as $$
  select exists (
    select 1 from app_users
    where id = p_user_id
      and is_active
      and pin_hash = crypt(p_pin, pin_hash)
  );
$$;

create or replace function create_app_user(p_name text, p_role_id uuid, p_pin text)
returns uuid
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_id uuid;
begin
  if p_pin !~ '^\d{4}$' then
    raise exception 'PIN must be exactly 4 digits';
  end if;
  insert into app_users (name, role_id, pin_hash)
  values (p_name, p_role_id, crypt(p_pin, gen_salt('bf')))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function set_user_pin(p_user_id uuid, p_pin text)
returns void
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if p_pin !~ '^\d{4}$' then
    raise exception 'PIN must be exactly 4 digits';
  end if;
  update app_users
  set pin_hash = crypt(p_pin, gen_salt('bf'))
  where id = p_user_id;
end;
$$;
-- Take-away orders: orders can now exist without a table. Dine-in keeps the
-- one-open-order-per-table invariant (the partial unique index ignores rows
-- with null table_id); take-away orders are keyed by customer name instead.

create type order_type as enum ('dine_in', 'takeaway');

alter table orders
  add column order_type order_type not null default 'dine_in',
  add column customer_name text,
  alter column table_id drop not null;

alter table orders add constraint orders_target_check check (
  (order_type = 'dine_in' and table_id is not null)
  or (order_type = 'takeaway' and customer_name is not null)
);

create index idx_orders_open_takeaway
  on orders(customer_name) where (status = 'open' and order_type = 'takeaway');
-- Table splits (sub-tables): a dine-in table can run several open orders at
-- once, one per split label (e.g. B2/1, B2/Gino). A null subtable is the
-- "whole table" tab. The open-order invariant becomes per (table, split).

alter table orders add column subtable text;

alter table orders add constraint orders_subtable_dine_in_check
  check (subtable is null or order_type = 'dine_in');

drop index uniq_open_order_per_table;
create unique index uniq_open_order_per_table_split
  on orders (table_id, coalesce(subtable, '')) where (status = 'open');
-- Menu & floor configuration: table feature tags, menu item ingredients, and
-- the "86 board" (mark an ingredient out of stock to pull every item using it).
-- New permission keys (src/lib/auth/permissions.ts): manage_menu, manage_floor,
-- manage_availability.

-- TABLE TAGS: features a table offers (TV screen, accessible, child friendly…)
create table table_tags (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  created_at timestamptz not null default now()
);

create table table_tag_links (
  table_id uuid not null references tables(id) on delete cascade,
  tag_id   uuid not null references table_tags(id) on delete cascade,
  primary key (table_id, tag_id)
);
create index idx_table_tag_links_tag_id on table_tag_links(tag_id);

-- INGREDIENTS: is_available = false means "out of stock tonight"; every menu
-- item containing that ingredient becomes unavailable in the POS.
create table ingredients (
  id           uuid primary key default gen_random_uuid(),
  name         text not null unique,
  is_available boolean not null default true,
  created_at   timestamptz not null default now()
);

create table menu_item_ingredients (
  menu_item_id  uuid not null references menu_items(id) on delete cascade,
  ingredient_id uuid not null references ingredients(id) on delete cascade,
  primary key (menu_item_id, ingredient_id)
);
create index idx_menu_item_ingredients_ingredient_id
  on menu_item_ingredients(ingredient_id);

-- Grant the new settings permissions to every role that can already manage
-- staff (i.e. admins keep access to everything).
update roles
set permissions = (
  select array_agg(distinct p)
  from unnest(
    permissions || array['manage_menu','manage_floor','manage_availability']
  ) as p
)
where 'manage_staff' = any(permissions);
-- Newer Supabase CLI stacks stopped granting data access on the public schema
-- to the API roles by default. v1 runs without RLS on the anon key (see the
-- deferred-RLS note in the initial schema), so grant table access explicitly.

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on all tables in schema public
  to anon, authenticated;

-- Future tables created by migrations get the same access automatically.
alter default privileges in schema public
  grant select, insert, update, delete on tables to anon, authenticated;

-- Re-apply the app_users column-level protection: pin_hash stays unreadable.
revoke select on app_users from anon, authenticated;
grant select (id, name, role_id, is_active, created_at) on app_users
  to anon, authenticated;
-- Staff chat: a shared team channel (recipient_id null) plus 1:1 direct
-- messages, delivered live over the local Supabase Realtime websocket.
-- Everything stays on the restaurant's own machine/LAN — no internet involved.

create table messages (
  id           uuid primary key default gen_random_uuid(),
  sender_id    uuid not null references app_users(id) on delete cascade,
  recipient_id uuid references app_users(id) on delete cascade, -- null = team channel
  body         text not null check (length(trim(body)) > 0),
  created_at   timestamptz not null default now()
);
create index idx_messages_created_at on messages(created_at);
create index idx_messages_recipient  on messages(recipient_id, created_at);

-- Per-user read markers; conversation is 'team' or the peer user's uuid.
create table chat_reads (
  user_id      uuid not null references app_users(id) on delete cascade,
  conversation text not null,
  last_read_at timestamptz not null default now(),
  primary key (user_id, conversation)
);

-- Stream INSERTs to clients (the publication is created empty by the stack).
alter publication supabase_realtime add table messages;
-- Stats module: nightly sales dashboard. No new tables — everything is
-- computed from orders/order_items. New permission key
-- (src/lib/auth/permissions.ts): view_stats.

-- Grant the new permission to every role that can already manage staff
-- (i.e. admins keep access to everything).
update roles
set permissions = (
  select array_agg(distinct p)
  from unnest(permissions || array['view_stats']) as p
)
where 'manage_staff' = any(permissions);
-- Thermal printing engine (ESC/POS over raw TCP on the local network).
-- Printers sit on static LAN IPs (e.g. 192.168.1.200:9100); each menu item
-- routes its production slip to one CUCINA/BAR printer, while CASSA prints the
-- full customer receipt. New permission key (src/lib/auth/permissions.ts):
-- manage_printers.

create type printer_type as enum ('CASSA', 'CUCINA', 'BAR');
create type paper_size   as enum ('80mm', '58mm');

create table printers (
  id           uuid primary key default gen_random_uuid(),
  name         text not null unique,
  local_ip     inet not null,
  port         int  not null default 9100 check (port between 1 and 65535),
  paper_size   paper_size   not null default '80mm',
  printer_type printer_type not null,
  is_active    boolean not null default true,
  -- Per-printer ticket options (admin checkboxes). Production layouts never
  -- print money regardless, so the price toggles only matter on CASSA.
  print_prices       boolean not null default true,
  print_grand_total  boolean not null default true,
  print_legal_footer boolean not null default false,
  header_text      text not null default '',
  footer_text      text not null default '',
  extra_feed_lines int  not null default 0 check (extra_feed_lines between 0 and 10),
  created_at   timestamptz not null default now()
);

-- Where an item's production slip goes; null = receipt-only (no slip), e.g. a
-- cover charge. Restrict-less on delete so removing a printer never blocks.
alter table menu_items
  add column target_printer_id uuid references printers(id) on delete set null;
create index idx_menu_items_target_printer_id on menu_items(target_printer_id);

-- Kitchen slips print modifiers ("NO BASILICO") stored per order line.
alter table order_items add column notes text;

-- Receipts and slips carry a short human-readable ticket number, and slips
-- show which server fired the order.
create sequence order_ticket_seq;
alter table orders
  add column ticket_number bigint not null unique default nextval('order_ticket_seq'),
  add column opened_by uuid references app_users(id) on delete set null;

-- The api_grants default privileges only cover tables; without this, POS
-- inserts fail with "permission denied for sequence order_ticket_seq".
grant usage, select on sequence order_ticket_seq to anon, authenticated;

-- Company identity for the CASSA receipt header/footer. Singleton row (the
-- boolean PK can only ever be true); created empty here, filled in Settings.
create table restaurant_settings (
  id               boolean primary key default true check (id),
  business_name    text not null default '',
  address          text not null default '',
  vat_number       text not null default '',   -- P.IVA
  phone            text not null default '',
  receipt_greeting text not null default 'Grazie e a presto!',
  legal_footer     text not null default '',
  updated_at       timestamptz not null default now()
);
insert into restaurant_settings default values;

-- Dispatch queue: every rendered ESC/POS buffer is persisted before the TCP
-- send so flaky printers can be retried and reprints replay the exact bytes.
create type print_job_status as enum ('queued', 'sent', 'failed');

create table print_jobs (
  id         uuid primary key default gen_random_uuid(),
  printer_id uuid not null references printers(id) on delete cascade,
  order_id   uuid references orders(id) on delete set null,
  payload    bytea not null,                    -- rendered ESC/POS buffer
  status     print_job_status not null default 'queued',
  attempts   int not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);
create index idx_print_jobs_status on print_jobs(status, created_at);

-- Grant the new settings permission to every role that can already manage
-- staff (i.e. admins keep access to everything).
update roles
set permissions = (
  select array_agg(distinct p)
  from unnest(permissions || array['manage_printers']) as p
)
where 'manage_staff' = any(permissions);
-- Split-bill module: one order can be settled by several partial payments —
-- "alla romana" even shares of the remaining balance, or payments covering
-- specific lines. The order closes when payments reach orders.total; every
-- transaction is kept for reconciliation.

create table order_payments (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references orders(id) on delete cascade,
  -- 'even' = alla-romana share of the remaining balance
  -- 'items' = payment covering specific order_items (linked below)
  kind       text not null check (kind in ('even', 'items')),
  amount     numeric(10,2) not null check (amount >= 0),
  created_by uuid references app_users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index idx_order_payments_order_id on order_payments(order_id);

alter table order_items
  -- set when this line was covered by a per-item partial payment
  add column paid_by_payment_id uuid references order_payments(id) on delete set null,
  -- a shared item split X ways: each share row is one 1/X part (quantity 1,
  -- unit_price = its cent-exact slice of the original line total)
  add column fraction_of int check (fraction_of is null or fraction_of >= 2);
-- Item modifiers (pizzeria-style variations): admin-defined modifier groups
-- ("Impasto" min:1 max:1, "Aggiunte" min:0 max:10) hold priced modifiers
-- ("Integrale" +1.50, "Bufala" +2.00, "No Basilico" +0.00). Menu items link to
-- the groups they offer; the POS forces a valid selection before the item can
-- join the ticket.
--
-- Accounting: order_items.unit_price keeps snapshotting the FULL price charged
-- per unit (base price + sum of modifier adjustments), so totals, split
-- payments and stats stay correct with no changes. order_item_modifiers rows
-- are per-line detail — name + adjustment frozen at order time — consumed by
-- the ticket UI and the print engine.

create table modifier_groups (
  id             uuid primary key default gen_random_uuid(),
  name           text not null unique,
  min_selections int  not null default 0 check (min_selections >= 0),
  max_selections int  not null default 1 check (max_selections >= 1),
  sort_order     int  not null default 0,
  created_at     timestamptz not null default now(),
  check (max_selections >= min_selections)
);

create table modifiers (
  id               uuid primary key default gen_random_uuid(),
  group_id         uuid not null references modifier_groups(id) on delete cascade,
  name             text not null,
  price_adjustment numeric(10,2) not null default 0,
  sort_order       int  not null default 0,
  created_at       timestamptz not null default now(),
  unique (group_id, name)
);
create index idx_modifiers_group_id on modifiers(group_id);

-- Which groups a menu item offers (the POS opens the picker when any exist).
create table menu_item_modifier_groups (
  menu_item_id uuid not null references menu_items(id) on delete cascade,
  group_id     uuid not null references modifier_groups(id) on delete cascade,
  primary key (menu_item_id, group_id)
);
create index idx_menu_item_modifier_groups_group_id
  on menu_item_modifier_groups(group_id);

-- Modifiers picked on one cart line. modifier_id is set-null so editing the
-- menu never breaks order history — the snapshotted name/price are what count.
create table order_item_modifiers (
  id               uuid primary key default gen_random_uuid(),
  order_item_id    uuid not null references order_items(id) on delete cascade,
  modifier_id      uuid references modifiers(id) on delete set null,
  name             text not null,
  price_adjustment numeric(10,2) not null,
  created_at       timestamptz not null default now()
);
create index idx_order_item_modifiers_order_item_id
  on order_item_modifiers(order_item_id);

-- Floor-plan & delivery rework (2026-06-15) --------------------------------

-- Per-night delivery counter: take-away orders restart numbering from 1 each
-- night, derived app-side from orders opened since this reset marker.
create table delivery_counter (
  singleton    boolean primary key default true check (singleton),
  last_reset_at timestamptz not null default '-infinity'
);
insert into delivery_counter (singleton) values (true);

alter table orders add column delivery_number integer;

-- Reusable customer-name labels, auto-saved from each delivery order.
create table delivery_labels (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  created_at timestamptz not null default now()
);
