-- Lines a guest is paying online right now, copied from the guest app by the
-- bridge every cycle. The till refuses to charge them (or, for a whole-bill /
-- even-share payment, anything on that order) until locked_until, so a
-- customer is never charged twice. No FK on purpose: a row for an order that
-- is gone simply expires.
create table qr_payment_locks (
  order_id     uuid primary key,
  item_ids     uuid[] not null default '{}',
  whole_bill   boolean not null default false,
  locked_until timestamptz not null,
  updated_at   timestamptz not null default now()
);
