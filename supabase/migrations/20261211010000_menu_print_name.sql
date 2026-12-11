-- Two names per product (user decision 2026-12-11): menu_items.name is what
-- the waiter sees; print_name is printed as written on every ticket (comande,
-- the "altri piatti" section, Bar, conto). Empty = print the name.
alter table menu_items
  add column print_name text;

comment on column menu_items.print_name is
  'Name printed on every slip and receipt; null/empty = print menu_items.name';
