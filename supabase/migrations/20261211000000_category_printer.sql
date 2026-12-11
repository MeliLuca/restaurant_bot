-- Print destination per CATEGORY (user request 2026-12-11): every dish of a
-- category prints where its category says, new dishes included. The dish
-- keeps menu_items.target_printer_id (routing, kitchen display and the AI
-- placeholder read it), but triggers keep it equal to the category's: it is
-- no longer chosen dish by dish.

alter table categories
  add column target_printer_id uuid references printers(id) on delete set null;

-- Backfill: the destination most of the category's dishes already have.
-- "No printer" counts as a destination and wins ties, so a category that is
-- mostly receipt-only stays receipt-only.
update categories c
   set target_printer_id = (
     select m.target_printer_id
       from menu_items m
      where m.category_id = c.id
      group by m.target_printer_id
      order by count(*) desc, (m.target_printer_id is null) desc, m.target_printer_id
      limit 1);

-- A dish always takes its category's destination, whatever the client sends.
create or replace function menu_items_printer_from_category()
returns trigger language plpgsql as $$
begin
  new.target_printer_id :=
    (select target_printer_id from categories where id = new.category_id);
  return new;
end $$;

create trigger menu_items_printer_from_category
  before insert or update of category_id, target_printer_id on menu_items
  for each row execute function menu_items_printer_from_category();

-- Changing a category's destination moves all of its dishes.
create or replace function categories_printer_to_items()
returns trigger language plpgsql as $$
begin
  update menu_items
     set target_printer_id = new.target_printer_id
   where category_id = new.id;
  return null;
end $$;

create trigger categories_printer_to_items
  after update of target_printer_id on categories
  for each row
  when (old.target_printer_id is distinct from new.target_printer_id)
  execute function categories_printer_to_items();

-- Align the dishes that disagreed with their category's majority.
update menu_items m
   set target_printer_id = c.target_printer_id
  from categories c
 where c.id = m.category_id
   and m.target_printer_id is distinct from c.target_printer_id;
