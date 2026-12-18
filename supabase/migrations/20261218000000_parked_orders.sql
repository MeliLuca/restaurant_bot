-- Ordine in pausa: unsent ticket lines parked in the database, so any device
-- can see and resume them (docs/superpowers/specs/2026-12-18-ordine-in-pausa-design.md).
-- Kitchen, printing, totals and stats never read this table.
create table parked_orders (
  id             uuid primary key default gen_random_uuid(),
  table_id       uuid references tables(id) on delete cascade,
  subtable       text,
  order_id       uuid references orders(id) on delete cascade,
  lines          jsonb not null,
  covers         int,
  parked_by      uuid references app_users(id) on delete set null,
  parked_name    text,
  parked_at      timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  claimed_by     text,
  claimed_name   text,
  seated_by_park boolean not null default false,
  constraint parked_orders_target check (num_nonnulls(table_id, order_id) = 1)
);
create unique index parked_orders_table_key
  on parked_orders (table_id, coalesce(subtable, '')) where table_id is not null;
create unique index parked_orders_order_key
  on parked_orders (order_id) where order_id is not null;

-- b appended to a; b's coperto lines are dropped when a already has one, or
-- two pauses of the same table would charge the cover twice
create function parked_merge_lines(a jsonb, b jsonb) returns jsonb
language sql stable as $$
  select a || coalesce((
    select jsonb_agg(l order by n)
    from jsonb_array_elements(b) with ordinality as x(l, n)
    where not exists (
      select 1 from menu_items m
      where m.is_coperto and m.id::text = l->>'menuItemId'
        and exists (select 1 from jsonb_array_elements(a) as y(k)
                    where y.k->>'menuItemId' = m.id::text))
  ), '[]'::jsonb)
$$;

create function park_order(
  p_table uuid, p_sub text, p_order uuid, p_lines jsonb, p_covers int,
  p_by uuid, p_device text, p_name text, p_keep boolean
) returns parked_orders
language plpgsql as $$
declare
  sub_   text := nullif(btrim(p_sub), '');
  r      parked_orders%rowtype;
  seated boolean := false;
  mine   boolean;
begin
  -- two first pauses of one target must queue up, not collide on the index
  perform pg_advisory_xact_lock(hashtext(
    coalesce(p_table::text || '|' || coalesce(sub_, ''), p_order::text)));

  select * into r from parked_orders
    where (p_table is not null and table_id = p_table
           and coalesce(subtable, '') = coalesce(sub_, ''))
       or (p_order is not null and order_id = p_order)
    for update;

  mine := r.id is not null and r.claimed_by is not distinct from p_device;
  -- a background checkpoint never writes over someone else's row
  if r.id is not null and not mine and p_keep then
    return r;
  end if;

  if p_table is not null then
    select status <> 'occupied' into seated from tables where id = p_table for update;
    update tables set status = 'occupied' where id = p_table and status <> 'occupied';
  end if;

  if r.id is null then
    insert into parked_orders (table_id, subtable, order_id, lines, covers,
        parked_by, parked_name, claimed_by, claimed_name, seated_by_park)
      values (p_table, sub_, p_order, p_lines, p_covers, p_by, p_name,
        case when p_keep then p_device end,
        case when p_keep then p_name end,
        coalesce(seated, false))
      returning * into r;
  else
    update parked_orders set
        lines = case when mine then p_lines else parked_merge_lines(lines, p_lines) end,
        covers = case when mine then p_covers else coalesce(covers, p_covers) end,
        parked_by = p_by, parked_name = p_name, updated_at = now(),
        claimed_by = case when p_keep then p_device end,
        claimed_name = case when p_keep then p_name end
      where id = r.id
      returning * into r;
  end if;
  return r;
end;
$$;

-- empty result: someone else holds it and p_force is false
create function claim_parked_order(p_id uuid, p_device text, p_name text, p_force boolean)
returns setof parked_orders
language sql as $$
  update parked_orders
     set claimed_by = p_device, claimed_name = p_name, updated_at = now()
   where id = p_id and (p_force or claimed_by is null or claimed_by = p_device)
  returning *
$$;

-- "Elimina": unlike a send (a plain delete), it gives the table back when it
-- was the pause that seated it and nothing else is on it
create function discard_parked(p_id uuid) returns void
language plpgsql as $$
declare r parked_orders%rowtype;
begin
  delete from parked_orders where id = p_id returning * into r;
  if r.table_id is null or not r.seated_by_park then
    return;
  end if;
  if not exists (select 1 from orders where table_id = r.table_id and status = 'open')
     and not exists (select 1 from parked_orders where table_id = r.table_id) then
    update tables set status = 'available' where id = r.table_id and status = 'occupied';
  end if;
end;
$$;

-- Payment, QR payment, split, move, last line removed: many paths free a
-- table, so the rule lives here. "aa" sorts it before the other triggers.
create function parked_keeps_table() returns trigger
language plpgsql as $$
begin
  if new.status <> 'occupied'
     and exists (select 1 from parked_orders where table_id = new.id) then
    new.status := 'occupied';
  end if;
  return new;
end;
$$;
create trigger trg_aa_parked_keeps_table
  before update of status on tables
  for each row execute function parked_keeps_table();

create function parked_drop_on_order_closed() returns trigger
language plpgsql as $$
begin
  if old.status = 'open' and new.status <> 'open' then
    delete from parked_orders where order_id = new.id;
  end if;
  return new;
end;
$$;
create trigger trg_parked_order_closed
  after update of status on orders
  for each row execute function parked_drop_on_order_closed();

-- cambio tavolo of a whole bill: the parked lines follow it
create function parked_move(p_from uuid, p_from_sub text, p_to uuid, p_to_sub text)
returns void language plpgsql as $$
declare
  src parked_orders%rowtype;
  dst parked_orders%rowtype;
begin
  select * into src from parked_orders
    where table_id = p_from and coalesce(subtable, '') = coalesce(p_from_sub, '') for update;
  if not found then return; end if;
  select * into dst from parked_orders
    where table_id = p_to and coalesce(subtable, '') = coalesce(p_to_sub, '') for update;
  if found then
    delete from parked_orders where id = src.id;
    update parked_orders set
        lines = parked_merge_lines(dst.lines, src.lines),
        claimed_by = null, claimed_name = null, updated_at = now()
      where id = dst.id;
  else
    update parked_orders set table_id = p_to, subtable = p_to_sub,
        claimed_by = null, claimed_name = null, seated_by_park = false, updated_at = now()
      where id = src.id;
  end if;
end;
$$;

create or replace function move_order_items(
  p_from_order uuid,
  p_items      jsonb,
  p_to_table   uuid,
  p_to_sub     text,
  p_user       uuid
) returns jsonb
language plpgsql as $$
declare
  to_sub    text := nullif(btrim(p_to_sub), '');
  src       orders%rowtype;
  dst       orders%rowtype;
  coperto   uuid;
  sel       record;
  row_      order_items%rowtype;
  new_id    uuid;
  moved     uuid[] := '{}';
  whole     boolean;
  has_pay   boolean;
  sel_count int;
  sel_items jsonb;
begin
  select * into src from orders where id = p_from_order for update;
  if not found or src.status <> 'open' then
    raise exception 'Il conto non è più aperto';
  end if;
  if src.order_type <> 'dine_in' or src.table_id is null then
    raise exception 'Solo i conti ai tavoli si possono spostare';
  end if;
  if src.table_id = p_to_table
     and coalesce(src.subtable, '') = coalesce(to_sub, '') then
    raise exception 'Il conto è già su questo tavolo';
  end if;
  if not exists (select 1 from tables where id = p_to_table) then
    raise exception 'Tavolo di destinazione inesistente';
  end if;

  select id into coperto from menu_items where is_coperto limit 1;

  -- the selection (duplicates summed, zero rows dropped), validated against
  -- the source's own unpaid, real lines
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'quantity', x.quantity)), '[]')
    into sel_items
    from (
      select r.id, sum(r.quantity)::int as quantity
      from jsonb_to_recordset(coalesce(p_items, '[]'::jsonb)) as r(id uuid, quantity int)
      where r.quantity > 0
      group by r.id
    ) x;
  sel_count := jsonb_array_length(sel_items);
  if sel_count = 0 then
    raise exception 'Nessun piatto selezionato';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(sel_items) as s(id uuid, quantity int)
    left join order_items i on i.id = s.id and i.order_id = src.id
    where i.id is null
       or i.paid_by_payment_id is not null
       or i.menu_item_id is not distinct from coperto
       or s.quantity > i.quantity
  ) then
    raise exception 'Selezione non valida: righe pagate, coperti o quantità errate';
  end if;

  whole := not exists (
    select 1 from order_items i
    left join jsonb_to_recordset(sel_items) as s(id uuid, quantity int) on s.id = i.id
    where i.order_id = src.id
      and i.menu_item_id is distinct from coperto
      and (i.paid_by_payment_id is not null or s.id is null or s.quantity < i.quantity)
  );
  has_pay := exists (select 1 from order_payments where order_id = src.id);

  select * into dst from orders
    where table_id = p_to_table
      and coalesce(subtable, '') = coalesce(to_sub, '')
      and status = 'open'
    for update;

  if has_pay and (not whole or dst.id is not null) then
    raise exception 'Il conto ha pagamenti parziali: si può solo spostare tutto su un tavolo libero';
  end if;

  update tables set status = 'occupied' where id = p_to_table;

  -- Whole bill onto a free target: the order simply changes table.
  if whole and dst.id is null then
    update orders set table_id = p_to_table, subtable = to_sub where id = src.id;
    perform parked_move(src.table_id, src.subtable, p_to_table, to_sub);
    select coalesce(array_agg(id), '{}') into moved from order_items
      where order_id = src.id and menu_item_id is distinct from coperto;
    return jsonb_build_object(
      'order_id', src.id, 'moved_item_ids', to_jsonb(moved),
      'merged', false, 'source_closed', true, 'covers', null);
  end if;

  if dst.id is null then
    insert into orders (table_id, subtable, tax_rate, opened_by, covers)
      values (p_to_table, to_sub, src.tax_rate, p_user, 0)
      returning * into dst;
  end if;

  for sel in select s.* from jsonb_to_recordset(sel_items) as s(id uuid, quantity int) loop
    select * into row_ from order_items where id = sel.id for update;
    if sel.quantity = row_.quantity then
      update order_items set order_id = dst.id where id = row_.id;
      moved := moved || row_.id;
    else
      update order_items set quantity = quantity - sel.quantity where id = row_.id;
      insert into order_items (order_id, menu_item_id, quantity, unit_price,
                               notes, fraction_of, ready_at, created_at,
                               custom_name, custom_spec)
        values (dst.id, row_.menu_item_id, sel.quantity, row_.unit_price,
                row_.notes, row_.fraction_of, row_.ready_at, row_.created_at,
                row_.custom_name, row_.custom_spec)
        returning id into new_id;
      insert into order_item_modifiers (order_item_id, ingredient_id, name,
                                        price_adjustment, is_removal)
        select new_id, ingredient_id, name, price_adjustment, is_removal
        from order_item_modifiers where order_item_id = row_.id;
      moved := moved || new_id;
    end if;
  end loop;

  if whole then
    -- merged into an open bill: the guests come along, the source is empty
    update orders set covers = coalesce(dst.covers, 0) + coalesce(src.covers, 0)
      where id = dst.id
      returning * into dst;
    delete from order_items where order_id = src.id;
    update orders set status = 'cancelled', closed_at = now(),
                      subtotal = 0, tax = 0, total = 0
      where id = src.id;
    perform parked_move(src.table_id, src.subtable, p_to_table, to_sub);
    return jsonb_build_object(
      'order_id', dst.id, 'moved_item_ids', to_jsonb(moved),
      'merged', true, 'source_closed', true, 'covers', dst.covers);
  end if;

  return jsonb_build_object(
    'order_id', dst.id, 'moved_item_ids', to_jsonb(moved),
    'merged', false, 'source_closed', false, 'covers', null);
end;
$$;

grant execute on function move_order_items(uuid, jsonb, uuid, text, uuid)
  to anon, authenticated;

grant select, insert, update, delete on parked_orders to anon, authenticated;
grant execute on function
  park_order(uuid, text, uuid, jsonb, int, uuid, text, text, boolean),
  claim_parked_order(uuid, text, text, boolean),
  discard_parked(uuid),
  parked_merge_lines(jsonb, jsonb),
  parked_move(uuid, text, uuid, text)
  to anon, authenticated;

alter publication supabase_realtime add table parked_orders;
-- deletes carry the whole old row, so subscribers can tell which one went
alter table parked_orders replica identity full;
