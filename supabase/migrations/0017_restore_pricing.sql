/* 0017_restore_pricing — restore original pricing after friend test.
   kalyan-exhibition: 1 table = ₹12,500, 2 tables = ₹17,000, 3 tables = ₹21,500,
   advance = ₹3,000 flat.
   Applied with: npm run db:migrate 0017_restore_pricing.sql */

UPDATE event
SET stall_pricing = '{"1": 12500, "2": 17000, "3": 21500}'::jsonb
WHERE slug = 'kalyan-exhibition';

UPDATE stalls s
SET price = (e.stall_pricing ->> s.tables::text)::integer
FROM event e
WHERE s.event_id = e.id
  AND e.slug = 'kalyan-exhibition';
