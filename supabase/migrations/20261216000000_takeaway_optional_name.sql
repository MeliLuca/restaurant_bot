-- Take-away name becomes optional: the phone asks for it up front but the
-- waiter may fill it in only at "Rivedi", just before sending, or never. A
-- nameless take-away is known by its delivery number (#N) until then.
--
-- NULL, not '': the one-open-name-per-customer index is on
-- lower(customer_name), and NULLs never collide there, so any number of
-- nameless orders can be open at once.

alter table orders drop constraint orders_target_check;

alter table orders add constraint orders_target_check check (
  (order_type = 'dine_in' and table_id is not null)
  or (order_type = 'takeaway')
);
