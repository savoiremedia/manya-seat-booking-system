/* 0015_final_floor_plan — final Excalidraw layout for the Kalyan event.
   73 stalls. Labels become STALL NUMBERS (2, 2A, 17A, 11B …) instead of
   "Table N"; `tables` (1..3) is the count each stall holds; `zone` is the
   layout band the UI arranges:
      top        13  2,2A,3,3A,4,4A | ROOM | 5,5A,6,6A,7,7A,8   (3,2,3,2,3,2 | 3,2,3,2,3,2,3)
      left        3  1B,1A,1 (all 3 tables, tall boxes)
      right       6  8A,9,9A,10,10A,11 (all 2)
      mid-upper  19  35,34A,34 … 26A,26 (all 1)
      stack-left  2  35A,36 (all 1)
      stack-right 2  25A,25 (all 1)
      mid-lower  14  18,18A,19,19A … 24A (all 2)
      bottom     14  17A,17,16A,16,15A,15,14A | ROOM | 14,13A,13,12A,12,11B,11A
   Codes T1..T72 are unchanged (existing bookings keep their stalls);
   T73 is the one new stall (bottom row, 11A). Applied with:
     npm run db:migrate 0015_final_floor_plan.sql */

WITH slot(code, label, band, t) AS (VALUES
  /* mid-upper — 19 × 1 table */
  ('T1','35','mid-upper',1),   ('T2','34A','mid-upper',1), ('T3','34','mid-upper',1),
  ('T4','33A','mid-upper',1),  ('T5','33','mid-upper',1),  ('T6','32A','mid-upper',1),
  ('T7','32','mid-upper',1),   ('T8','31A','mid-upper',1), ('T9','31','mid-upper',1),
  ('T10','30A','mid-upper',1), ('T11','30','mid-upper',1), ('T12','29A','mid-upper',1),
  ('T13','29','mid-upper',1),  ('T14','28A','mid-upper',1),('T15','28','mid-upper',1),
  ('T16','27A','mid-upper',1), ('T17','27','mid-upper',1), ('T18','26A','mid-upper',1),
  ('T19','26','mid-upper',1),
  /* side stacks — 4 × 1 table */
  ('T20','35A','stack-left',1),  ('T21','36','stack-left',1),
  ('T22','25A','stack-right',1), ('T23','25','stack-right',1),
  /* mid-lower — 14 × 2 tables */
  ('T25','18','mid-lower',2),  ('T26','18A','mid-lower',2), ('T27','19','mid-lower',2),
  ('T28','19A','mid-lower',2), ('T29','20','mid-lower',2),  ('T30','20A','mid-lower',2),
  ('T31','21','mid-lower',2),  ('T32','21A','mid-lower',2), ('T33','22','mid-lower',2),
  ('T34','22A','mid-lower',2), ('T35','23','mid-lower',2),  ('T36','23A','mid-lower',2),
  ('T37','24','mid-lower',2),  ('T38','24A','mid-lower',2),
  /* top row — 7 × 3 + 6 × 2, ROOM after 6 */
  ('T39','2','top',3),   ('T40','2A','top',2),   ('T41','3','top',3),
  ('T42','3A','top',2),  ('T43','4','top',3),    ('T44','4A','top',2),
  ('T45','5','top',3),   ('T46','5A','top',2),   ('T47','6','top',3),
  ('T48','6A','top',2),  ('T49','7','top',3),    ('T50','7A','top',2),
  ('T51','8','top',3),
  /* bottom row — ROOM after 7; T24 moves here from the middle */
  ('T52','17A','bottom',2), ('T53','17','bottom',3),  ('T54','16A','bottom',2),
  ('T55','16','bottom',3),  ('T56','15A','bottom',2), ('T57','15','bottom',3),
  ('T58','14A','bottom',2), ('T59','14','bottom',3),  ('T60','13A','bottom',2),
  ('T61','13','bottom',3),  ('T62','12A','bottom',2), ('T63','12','bottom',3),
  ('T24','11B','bottom',2),
  /* left column — 3 × 3 tables */
  ('T64','1B','left',3), ('T65','1A','left',3), ('T66','1','left',3),
  /* right column — 6 × 2 tables */
  ('T67','8A','right',2), ('T68','9','right',2),  ('T69','9A','right',2),
  ('T70','10','right',2), ('T71','10A','right',2),('T72','11','right',2)
)
UPDATE stalls s
SET label   = v.label,
    zone    = v.band,
    "row"   = v.band,
    tables  = v.t,
    size    = v.t || ' table' || CASE WHEN v.t = 1 THEN '' ELSE 's' END,
    price   = COALESCE((e.stall_pricing ->> v.t::text)::integer, s.price)
FROM slot v
JOIN event e ON e.slug = 'kalyan-exhibition'
WHERE s.event_id = e.id
  AND s.code = v.code;

/* the one new stall — bottom row, 11A (3 tables) */
INSERT INTO stalls (event_id, code, "row", label, price, size, zone, status, tables)
SELECT e.id, 'T73', 'bottom', '11A',
       (e.stall_pricing ->> '3')::integer,
       '3 tables', 'bottom', 'available', 3
FROM event e
WHERE e.slug = 'kalyan-exhibition'
ON CONFLICT (event_id, code) DO NOTHING;
