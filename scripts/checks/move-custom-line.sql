-- Check: a partial move (cambio tavolo) keeps a Fuori menù line's custom_name
-- and custom_spec on the moved copy. Runs in a transaction and rolls back.
-- psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f scripts/checks/move-custom-line.sql
\set ON_ERROR_STOP on
begin;
insert into tables (id, name, capacity) values
  ('00000000-0000-0000-0000-00000000c001', 'zz-check-a', 2),
  ('00000000-0000-0000-0000-00000000c002', 'zz-check-b', 2);
insert into orders (id, table_id, tax_rate)
  values ('00000000-0000-0000-0000-00000000c0a1', '00000000-0000-0000-0000-00000000c001', 0.10);
insert into order_items (id, order_id, menu_item_id, quantity, unit_price, custom_name, custom_spec)
  values ('00000000-0000-0000-0000-00000000c0b1', '00000000-0000-0000-0000-00000000c0a1',
          (select id from menu_items where is_custom limit 1), 2, 10, 'Pizza prova', '{"v":1}');
select move_order_items(
  '00000000-0000-0000-0000-00000000c0a1',
  '[{"id":"00000000-0000-0000-0000-00000000c0b1","quantity":1}]',
  '00000000-0000-0000-0000-00000000c002', null, null);
select o.table_id = '00000000-0000-0000-0000-00000000c002' as on_target,
       i.quantity, i.custom_name, i.custom_spec->>'v' as spec_v
  from order_items i join orders o on o.id = i.order_id
 where i.custom_name is not distinct from 'Pizza prova' or o.table_id = '00000000-0000-0000-0000-00000000c002'
 order by on_target;
rollback;
