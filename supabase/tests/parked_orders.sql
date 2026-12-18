-- psql <dev db> -v ON_ERROR_STOP=1 -f supabase/tests/parked_orders.sql
-- Everything rolls back: nothing is left in the database.
begin;
do $$
declare
  t1 uuid; t2 uuid; t3 uuid; cop uuid; dish uuid; o uuid; item uuid;
  r parked_orders; n int; st table_status;
  c_line jsonb; d_line jsonb;
begin
  insert into tables (name, capacity) values ('zz-p1', 2) returning id into t1;
  insert into tables (name, capacity) values ('zz-p2', 2) returning id into t2;
  insert into tables (name, capacity, status) values ('zz-p3', 2, 'occupied') returning id into t3;
  select id into cop from menu_items where is_coperto limit 1;
  select id into dish from menu_items where not is_coperto and not is_custom limit 1;
  c_line := jsonb_build_object('lineId','c','menuItemId',cop,'quantity',2);
  d_line := jsonb_build_object('lineId','d','menuItemId',dish,'quantity',1);

  r := park_order(t1, null, null, jsonb_build_array(c_line, d_line), 2, null, 'A', 'Anna', false);
  select status into st from tables where id = t1;
  assert r.claimed_by is null, 'pause releases the claim';
  assert r.parked_name = 'Anna', 'name snapshot';
  assert r.seated_by_park, 'park seated the table';
  assert st = 'occupied', 'table occupied';

  update tables set status = 'available' where id = t1;
  select status into st from tables where id = t1;
  assert st = 'occupied', 'a parked table is never freed';

  select count(*) into n from claim_parked_order(r.id, 'A', 'Anna', false);
  assert n = 1, 'A claims';
  select count(*) into n from claim_parked_order(r.id, 'B', 'Bruno', false);
  assert n = 0, 'B cannot claim without force';
  assert (park_order(t1, null, null, jsonb_build_array(d_line), 2, null, 'B', 'Bruno', true)).id is null,
    'a checkpoint without a claim leaves an existing row alone';
  select * into r from parked_orders where table_id = t1;
  assert r.claimed_by = 'A' and jsonb_array_length(r.lines) = 2, 'untouched';
  select count(*) into n from claim_parked_order(r.id, 'B', 'Bruno', true);
  assert n = 1, 'B forces';

  assert (park_order(t1, null, null, jsonb_build_array(d_line), 2, null, 'A', 'Anna', false, r.id)).id is null,
    'a lost claim writes nothing';
  begin
    perform park_order(t1, null, null, jsonb_build_array(d_line), 2, null, 'C', 'Carla', false);
    assert false, 'a pause never merges into a row being edited';
  exception when raise_exception then null;
  end;
  perform discard_parked(r.id, 'A');
  select count(*) into n from parked_orders where id = r.id;
  assert n = 1, 'a conditional discard needs the claim';
  r := park_order(t1, null, null, jsonb_build_array(d_line), 2, null, 'B', 'Bruno', false, r.id);
  assert jsonb_array_length(r.lines) = 1, 'the holder replaces';
  assert (park_order(t2, null, null, jsonb_build_array(d_line), 2, null, 'B', 'Bruno', true,
    gen_random_uuid())).id is null, 'a checkpoint never recreates a gone row';
  select count(*) into n from parked_orders where table_id = t2;
  assert n = 0, 'nothing inserted';

  r := park_order(t1, null, null, jsonb_build_array(c_line, d_line), 2, null, 'C', 'Carla', false);
  assert jsonb_array_length(r.lines) = 3, 'merge: coperto once it is on the row';
  r := park_order(t1, null, null, jsonb_build_array(c_line, d_line), 2, null, 'D', 'Dario', false);
  assert jsonb_array_length(r.lines) = 4, 'merge never doubles the coperto';

  perform discard_parked(r.id);
  select status into st from tables where id = t1;
  assert st = 'available', 'discard frees a table the pause seated';

  r := park_order(t3, null, null, jsonb_build_array(d_line), null, null, 'A', 'Anna', false);
  perform discard_parked(r.id);
  select status into st from tables where id = t3;
  assert st = 'occupied', 'discard leaves an already seated table';

  -- whole move onto a table that has its own parked row
  insert into orders (table_id) values (t1) returning id into o;
  insert into order_items (order_id, menu_item_id, quantity, unit_price)
    values (o, dish, 1, 5) returning id into item;
  perform park_order(t1, null, null, jsonb_build_array(d_line), null, null, 'A', 'Anna', false);
  perform park_order(t2, null, null, jsonb_build_array(c_line), 3, null, 'A', 'Anna', false);
  delete from parked_orders where table_id = t1;
  perform park_order(t1, null, null, jsonb_build_array(c_line), 2, null, 'A', 'Anna', false);
  perform move_order_items(o,
    jsonb_build_array(jsonb_build_object('id', item, 'quantity', 1)), t2, null, null);
  select count(*) into n from parked_orders where table_id in (t1, t2);
  assert n = 1, 'one row after the move';
  select * into r from parked_orders where table_id = t2;
  assert jsonb_array_length(r.lines) = 2 and r.covers = 5, 'a move adds the guests of both';

  insert into orders (order_type) values ('takeaway') returning id into o;
  perform park_order(null, null, o, jsonb_build_array(d_line), null, null, 'A', 'Anna', false);
  update orders set status = 'paid' where id = o;
  select count(*) into n from parked_orders where order_id = o;
  assert n = 0, 'paid take-away drops its parked lines';
  begin
    perform park_order(null, null, o, jsonb_build_array(d_line), null, null, 'A', 'Anna', false);
    assert false, 'no parking on a closed order';
  exception when raise_exception then null;
  end;
  raise notice 'parked_orders: OK';
end $$;
rollback;
