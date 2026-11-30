/* 0016_test_pricing — test pricing for friend demo.
   kalyan-exhibition: 1 table = ₹2, advance = ₹1 flat, full = stall total.
   Applied with: npm run db:migrate 0016_test_pricing.sql */

UPDATE event
SET stall_pricing = '{"1": 2, "2": 2, "3": 2}'::jsonb
WHERE slug = 'kalyan-exhibition';

/* recompute stall prices from the new bundle pricing so the booking page shows ₹2 */
UPDATE stalls s
SET price = (e.stall_pricing ->> s.tables::text)::integer
FROM event e
WHERE s.event_id = e.id
  AND e.slug = 'kalyan-exhibition';
