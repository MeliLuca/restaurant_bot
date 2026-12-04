-- Menu prices are IVA inclusa: an order's total is the plain sum of its lines
-- and the IVA is carved out of it (scorporo), never added on top. Until now
-- the app added tax_rate on top, so re-derive the totals of the orders still
-- open. Paid/cancelled orders keep their figures: the money was taken.
-- Same rounding as calcTotals (src/lib/money.ts), in integer cents.
with sums as (
  select o.id,
         o.tax_rate,
         coalesce(sum(round(i.unit_price * 100) * i.quantity), 0) as total_cents
    from orders o
    left join order_items i on i.order_id = o.id
   where o.status = 'open'
   group by o.id, o.tax_rate
), split as (
  select id, total_cents,
         round(total_cents * tax_rate / (1 + tax_rate)) as tax_cents
    from sums
)
update orders o
   set total    = s.total_cents / 100.0,
       tax      = s.tax_cents / 100.0,
       subtotal = (s.total_cents - s.tax_cents) / 100.0
  from split s
 where o.id = s.id;
