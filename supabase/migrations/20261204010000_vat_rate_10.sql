-- IVA ristorazione is 10%, not the 8% inherited from the US prototype.
-- New orders snapshot src/lib/constants.ts TAX_RATE; this is the DB default
-- for rows inserted without one (e.g. move_order_items copies the source's).
alter table orders alter column tax_rate set default 0.1000;

-- Orders still open move to 10% and re-split their IVA-inclusive total
-- (same rounding as splitVatIncluded in src/lib/money.ts). Paid/cancelled
-- orders keep the rate they were closed with.
update orders
   set tax_rate = 0.1000,
       tax      = round(round(total * 100) * 0.1 / 1.1) / 100.0,
       subtotal = (round(total * 100) - round(round(total * 100) * 0.1 / 1.1)) / 100.0
 where status = 'open';
