-- Ordine in pausa, review fixes: a device that holds a claim writes that row
-- or nothing; a pause never merges into a row being edited; no parking on a
-- closed order; "Elimina" can be conditional; a moved bill adds its guests.
drop function park_order(uuid, text, uuid, jsonb, int, uuid, text, text, boolean);
drop function discard_parked(uuid);

create function park_order(
  p_table uuid, p_sub text, p_order uuid, p_lines jsonb, p_covers int,
  p_by uuid, p_device text, p_name text, p_keep boolean,
  p_claim uuid default null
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

  if p_order is not null
     and not exists (select 1 from orders where id = p_order and status = 'open') then
    raise exception 'ORDER_CLOSED';
  end if;

  if p_claim is not null then
    -- the caller says it holds this row: write that row or nothing, never a
    -- new one (it was sent, deleted or taken over in the meantime)
    select * into r from parked_orders where id = p_claim for update;
    if r.id is null or r.claimed_by is distinct from p_device then
      return null;
    end if;
    mine := true;
  else
    select * into r from parked_orders
      where (p_table is not null and table_id = p_table
             and coalesce(subtable, '') = coalesce(sub_, ''))
         or (p_order is not null and order_id = p_order)
      for update;
    -- a checkpoint without a claim only ever creates
    if r.id is not null and p_keep then
      return null;
    end if;
    -- merging would clear the editor's claim and lose what they are adding
    if r.claimed_by is not null and r.claimed_by <> p_device then
      raise exception 'PARKED_HELD';
    end if;
    mine := false;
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

create function discard_parked(p_id uuid, p_device text default null) returns void
language plpgsql as $$
declare r parked_orders%rowtype;
begin
  delete from parked_orders
    where id = p_id and (p_device is null or claimed_by = p_device)
    returning * into r;
  if r.table_id is null or not r.seated_by_park then
    return;
  end if;
  if not exists (select 1 from orders where table_id = r.table_id and status = 'open')
     and not exists (select 1 from parked_orders where table_id = r.table_id) then
    update tables set status = 'available' where id = r.table_id and status = 'occupied';
  end if;
end;
$$;

-- the parked rounds of two tables become one: every line, the coperto ones
-- included, or the moved guests would not be charged
create or replace function parked_move(p_from uuid, p_from_sub text, p_to uuid, p_to_sub text)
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
        lines = dst.lines || src.lines,
        covers = case when dst.covers is null and src.covers is null then null
                      else coalesce(dst.covers, 0) + coalesce(src.covers, 0) end,
        claimed_by = null, claimed_name = null, updated_at = now()
      where id = dst.id;
  else
    update parked_orders set table_id = p_to, subtable = p_to_sub,
        claimed_by = null, claimed_name = null, seated_by_park = false, updated_at = now()
      where id = src.id;
  end if;
end;
$$;

grant execute on function
  park_order(uuid, text, uuid, jsonb, int, uuid, text, text, boolean, uuid),
  discard_parked(uuid, text)
  to anon, authenticated;
