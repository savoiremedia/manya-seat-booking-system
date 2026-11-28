/* 0012_hall_floor_plan — horizontal hall layout for the first event
   (Kalyan Exhibition), per the hand-drawn floor plan.
     event.floor_plan  'grid' (default) | 'hall'
     stalls.tables     how many tables a unit contains (1..3)
   Replaces Kalyan's 3-table seed with the 72-unit hall plan (136 tables):
     singles  T1..T24   1 table each   (Table 1..24, middle upper row)
     doubles  T25..T38  2 tables each  (Table 25..38, middle lower row)
     top      T39..T51  7×3 + 6×2      (Table 39..51, top row, ROOM after 6)
     bottom   T52..T63  6×3 + 6×2      (Table 52..63, bottom row, ROOM after 6)
     left     T64..T66  3×3            (Table 64..66, left column)
     right    T67..T72  6×2            (Table 67..72, right column)
   hold_stalls / admin_book_stalls now price by TOTAL TABLES (bundle),
   still capped at 3 tables per booking.
   Applied individually over SUPABASE_TRANSACTION_URL. */

ALTER TABLE event ADD COLUMN IF NOT EXISTS floor_plan text NOT NULL DEFAULT 'grid';
ALTER TABLE stalls ADD COLUMN IF NOT EXISTS tables integer NOT NULL DEFAULT 1;

/* ── replace Kalyan's stalls with the hall plan ─────────────────────────── */
DELETE FROM bookings
 WHERE event_id IN (SELECT id FROM event WHERE slug = 'kalyan-exhibition');

DELETE FROM stalls
 WHERE event_id IN (SELECT id FROM event WHERE slug = 'kalyan-exhibition');

UPDATE event SET floor_plan = 'hall'
 WHERE slug = 'kalyan-exhibition';

INSERT INTO stalls (event_id, code, "row", label, price, size, zone, status, tables)
SELECT e.id,
       v.code,
       v.zone,
       'Table ' || v.n,
       (e.stall_pricing ->> v.t::text)::integer,
       v.t || ' table' || CASE WHEN v.t = 1 THEN '' ELSE 's' END,
       v.zone,
       'available',
       v.t
FROM event e
CROSS JOIN (
  /* n = table number on the unit; zone = floor position; t = tables in it */
  SELECT 'T' || n AS code, n, 'singles' AS zone, 1 AS t
    FROM generate_series(1, 24) AS g(n)
  UNION ALL
  SELECT 'T' || n, n, 'doubles', 2
    FROM generate_series(25, 38) AS g(n)
  UNION ALL
  /* top row alternates 3,2,3,2,… → odd numbers are 3-table units */
  SELECT 'T' || n, n, 'top', CASE WHEN n % 2 = 1 THEN 3 ELSE 2 END
    FROM generate_series(39, 51) AS g(n)
  UNION ALL
  /* bottom row: 3,2,3,2,3,2 | ROOM | 2,3,2,3,2,3 */
  SELECT 'T' || n, n, 'bottom',
         CASE WHEN n % 2 = 0
              THEN CASE WHEN n <= 57 THEN 3 ELSE 2 END
              ELSE CASE WHEN n <= 57 THEN 2 ELSE 3 END
         END
    FROM generate_series(52, 63) AS g(n)
  UNION ALL
  SELECT 'T' || n, n, 'left', 3
    FROM generate_series(64, 66) AS g(n)
  UNION ALL
  SELECT 'T' || n, n, 'right', 2
    FROM generate_series(67, 72) AS g(n)
) AS v(code, n, zone, t)
WHERE e.slug = 'kalyan-exhibition';

/* ── hold_stalls: price by total table count (max 3 tables) ────────────── */
CREATE OR REPLACE FUNCTION hold_stalls(
  p_event_slug text, p_stall_codes text[],
  p_name text, p_email text, p_phone text,
  p_firm_name text default '', p_product text default ''
) RETURNS bookings
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_locked   stalls[];
  v_booking  bookings%rowtype;
  v_ref      text;
  v_try      integer := 0;
  v_amount   integer;
  v_bad      text;
  v_event    uuid;
  v_pricing  jsonb;
  v_tables   integer;
BEGIN
  PERFORM expire_stale_holds();

  IF p_stall_codes IS NULL OR array_length(p_stall_codes, 1) IS NULL THEN
    RAISE EXCEPTION 'no_stalls';
  END IF;
  p_stall_codes := (SELECT array_agg(DISTINCT c) FROM unnest(p_stall_codes) AS c);
  IF array_length(p_stall_codes, 1) > 3 THEN
    RAISE EXCEPTION 'too_many_stalls';
  END IF;

  SELECT id, stall_pricing INTO v_event, v_pricing
    FROM event WHERE slug = p_event_slug;
  IF v_event IS NULL THEN
    RAISE EXCEPTION 'stall_not_found';
  END IF;

  SELECT array_agg(t.*) INTO v_locked
    FROM (SELECT * FROM stalls
           WHERE code = ANY(p_stall_codes) AND event_id = v_event
           ORDER BY code
           FOR UPDATE) t;

  IF v_locked IS NULL OR array_length(v_locked, 1) <> array_length(p_stall_codes, 1) THEN
    RAISE EXCEPTION 'stall_not_found';
  END IF;

  /* a unit may hold 1..3 tables — the booking still caps at 3 tables */
  SELECT COALESCE(sum((elem).tables), 0) INTO v_tables
    FROM unnest(v_locked) elem;
  IF v_tables > 3 THEN
    RAISE EXCEPTION 'too_many_stalls';
  END IF;

  v_bad := (SELECT string_agg((elem).code, ',')
              FROM unnest(v_locked) elem WHERE elem.status <> 'available');
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'stall_unavailable' USING DETAIL = v_bad;
  END IF;

  /* Bundle pricing by total table count; else sum of unit prices. */
  IF v_pricing IS NOT NULL
     AND v_pricing ? (v_tables::text) THEN
    v_amount := (v_pricing ->> (v_tables::text))::integer;
  ELSE
    SELECT sum((elem).price) INTO v_amount FROM unnest(v_locked) elem;
  END IF;

  LOOP
    v_try := v_try + 1;
    v_ref := 'BK-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM bookings WHERE reference = v_ref);
    IF v_try > 10 THEN RAISE EXCEPTION 'reference_generation_failed'; END IF;
  END LOOP;

  INSERT INTO bookings (event_id, name, email, phone, amount, firm_name, product,
                        status, created_at, expires_at, reference)
  VALUES (v_event, p_name, nullif(trim(p_email), ''), p_phone, v_amount,
          nullif(trim(p_firm_name), ''), nullif(trim(p_product), ''),
          'held', now(), now() + interval '15 minutes', v_ref)
  RETURNING * INTO v_booking;

  INSERT INTO booking_stalls (booking_id, stall_id, status)
  SELECT v_booking.id, (elem).id, 'held' FROM unnest(v_locked) elem;

  UPDATE stalls s
     SET status = 'held', hold_expires_at = v_booking.expires_at
   WHERE s.id IN (SELECT (elem).id FROM unnest(v_locked) elem);

  RETURN v_booking;
END $$;

/* ── admin_book_stalls: same table-count pricing ────────────────────────── */
CREATE OR REPLACE FUNCTION admin_book_stalls(
  p_event_slug text, p_stall_codes text[],
  p_name text, p_email text, p_phone text,
  p_firm_name text default '', p_product text default ''
) RETURNS bookings
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_locked   stalls[];
  v_booking  bookings%rowtype;
  v_code     text;
  v_seq      bigint;
  v_ref      text;
  v_try      integer := 0;
  v_amount   integer;
  v_bad      text;
  v_event    uuid;
  v_pricing  jsonb;
  v_tables   integer;
BEGIN
  PERFORM expire_stale_holds();

  IF p_stall_codes IS NULL OR array_length(p_stall_codes, 1) IS NULL THEN
    RAISE EXCEPTION 'no_stalls';
  END IF;
  p_stall_codes := (SELECT array_agg(DISTINCT c) FROM unnest(p_stall_codes) AS c);
  IF array_length(p_stall_codes, 1) > 3 THEN
    RAISE EXCEPTION 'too_many_stalls';
  END IF;

  SELECT id, stall_pricing INTO v_event, v_pricing
    FROM event WHERE slug = p_event_slug;
  IF v_event IS NULL THEN
    RAISE EXCEPTION 'stall_not_found';
  END IF;

  SELECT array_agg(t.*) INTO v_locked
    FROM (SELECT * FROM stalls
           WHERE code = ANY(p_stall_codes) AND event_id = v_event
           ORDER BY code
           FOR UPDATE) t;

  IF v_locked IS NULL OR array_length(v_locked, 1) <> array_length(p_stall_codes, 1) THEN
    RAISE EXCEPTION 'stall_not_found';
  END IF;

  SELECT COALESCE(sum((elem).tables), 0) INTO v_tables
    FROM unnest(v_locked) elem;
  IF v_tables > 3 THEN
    RAISE EXCEPTION 'too_many_stalls';
  END IF;

  v_bad := (SELECT string_agg((elem).code, ',')
              FROM unnest(v_locked) elem WHERE elem.status <> 'available');
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'stall_unavailable' USING DETAIL = v_bad;
  END IF;

  /* Bundle pricing by total table count */
  IF v_pricing IS NOT NULL
     AND v_pricing ? (v_tables::text) THEN
    v_amount := (v_pricing ->> (v_tables::text))::integer;
  ELSE
    SELECT sum((elem).price) INTO v_amount FROM unnest(v_locked) elem;
  END IF;

  SELECT code INTO v_code FROM event WHERE id = v_event FOR UPDATE;

  SELECT coalesce(max(nullif(regexp_replace(receipt_no, '^[A-Z]+-', ''), '')::bigint), 0) + 1
    INTO v_seq
    FROM bookings
   WHERE receipt_no LIKE v_code || '-%';

  LOOP
    v_try := v_try + 1;
    v_ref := 'BK-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM bookings WHERE reference = v_ref);
    IF v_try > 10 THEN RAISE EXCEPTION 'reference_generation_failed'; END IF;
  END LOOP;

  INSERT INTO bookings (event_id, name, email, phone, amount, firm_name, product,
                        status, created_at, submitted_at, decided_at,
                        receipt_no, decision_note, reference)
  VALUES (v_event, p_name, nullif(trim(p_email), ''), p_phone, v_amount,
          nullif(trim(p_firm_name), ''), nullif(trim(p_product), ''),
          'approved', now(), now(), now(),
          v_code || '-' || lpad(v_seq::text, 4, '0'),
          'Booked at the counter by admin',
          v_ref)
  RETURNING * INTO v_booking;

  INSERT INTO booking_stalls (booking_id, stall_id, status)
  SELECT v_booking.id, (elem).id, 'approved' FROM unnest(v_locked) elem;

  UPDATE stalls s
     SET status = 'booked', hold_expires_at = null
   WHERE s.id IN (SELECT (elem).id FROM unnest(v_locked) elem);

  RETURN v_booking;
END $$;
