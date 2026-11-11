-- An online "whole bill" payment is neither an even share nor a lines
-- payment. Storing it as 'even' made evenSharesPaid count it as a share and
-- skewed any later alla-romana split. Only the bridge writes 'full' (the till
-- settles a whole bill by checking out, with no payment row).
alter table order_payments drop constraint order_payments_kind_check;
alter table order_payments add constraint order_payments_kind_check
  check (kind in ('even', 'items', 'full'));
