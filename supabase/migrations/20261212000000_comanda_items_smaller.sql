-- Kitchen / pizzeria / bar slips: dishes at double height only (1x2, was 2x2)
-- and no blank line between dishes (user request 2026-12-12). The built-in
-- standard template changes in code; this brings saved COMANDA templates in
-- line. CONTO templates are left as they are.
update print_templates t
set blocks = (
      select jsonb_agg(
               case when b->>'type' = 'items'
                    then jsonb_set(
                           jsonb_set(
                             jsonb_set(b, '{style,width}', '1'::jsonb, true),
                             '{style,height}', '2'::jsonb, true),
                           '{gapLines}', '0'::jsonb, true)
                    else b end
               order by ord)
      from jsonb_array_elements(t.blocks) with ordinality as e(b, ord)
    ),
    updated_at = now()
where t.kind = 'COMANDA'
  and jsonb_typeof(t.blocks) = 'array'
  and jsonb_array_length(t.blocks) > 0;
