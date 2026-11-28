/* 0008_stalls — convert the seat-based catalogue into a stall/table
   exhibition system.
   - Clears existing bookings / seats / events (clean slate)
   - event.stall_pricing jsonb  → bundle pricing per table count
   - bookings.firm_name + bookings.product → exhibitor details
   - Stall codes become per-event (T1..T3), so the global unique on
     seats.code is replaced by a unique (event_id, code) index
   - hold_seats / admin_book_seats rewritten for stall bundles:
     1 table = ₹X, 2 tables = ₹Y, 3 tables = ₹Z (bundle, not per-table)
   - Seeds two exhibition events with 3 stalls each
   Applied by scripts/migrate.mjs over SUPABASE_TRANSACTION_URL. */

/* ── 1. Clear existing data ───────────────────────────────────────────── */
DELETE FROM booking_seats;
DELETE FROM bookings;
DELETE FROM seats;
DELETE FROM event;

/* ── 2. Schema changes ────────────────────────────────────────────────── */
ALTER TABLE event ADD COLUMN IF NOT EXISTS stall_pricing jsonb;

-- exhibitor details captured on every booking
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS firm_name text;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS product text;

-- stall codes are unique per event (T1..T3 reused across events)
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
     WHERE conrelid = 'seats'::regclass
       AND contype = 'u'
       AND pg_get_constraintdef(oid) LIKE '%(code)%'
  LOOP
    EXECUTE format('ALTER TABLE seats DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS seats_event_code_idx
  ON seats(event_id, code);

/* ── 3. Rewrite hold_seats with bundle pricing ────────────────────────── */
CREATE OR REPLACE FUNCTION hold_seats(
  p_event_slug text, p_stall_codes text[],
  p_name text, p_email text, p_phone text,
  p_firm_name text default '', p_product text default ''
) RETURNS bookings
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_locked   seats[];
  v_booking  bookings%rowtype;
  v_ref      text;
  v_try      integer := 0;
  v_amount   integer;
  v_bad      text;
  v_event    uuid;
  v_pricing  jsonb;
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
    FROM (SELECT * FROM seats
           WHERE code = ANY(p_stall_codes) AND event_id = v_event
           ORDER BY code
           FOR UPDATE) t;

  IF v_locked IS NULL OR array_length(v_locked, 1) <> array_length(p_stall_codes, 1) THEN
    RAISE EXCEPTION 'stall_not_found';
  END IF;

  v_bad := (SELECT string_agg((elem).code, ',')
              FROM unnest(v_locked) elem WHERE elem.status <> 'available');
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'stall_unavailable' USING DETAIL = v_bad;
  END IF;

  /* Bundle pricing: the package price for N tables wins; else sum prices. */
  IF v_pricing IS NOT NULL
     AND v_pricing ? (array_length(p_stall_codes, 1)::text) THEN
    v_amount := (v_pricing ->> (array_length(p_stall_codes, 1)::text))::integer;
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

  INSERT INTO booking_seats (booking_id, seat_id, status)
  SELECT v_booking.id, (elem).id, 'held' FROM unnest(v_locked) elem;

  UPDATE seats s
     SET status = 'held', hold_expires_at = v_booking.expires_at
   WHERE s.id IN (SELECT (elem).id FROM unnest(v_locked) elem);

  RETURN v_booking;
END $$;

/* ── 4. Rewrite admin_book_seats with bundle pricing ──────────────────── */
CREATE OR REPLACE FUNCTION admin_book_seats(
  p_event_slug text, p_stall_codes text[],
  p_name text, p_email text, p_phone text,
  p_firm_name text default '', p_product text default ''
) RETURNS bookings
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_locked   seats[];
  v_booking  bookings%rowtype;
  v_code     text;
  v_seq      bigint;
  v_ref      text;
  v_try      integer := 0;
  v_amount   integer;
  v_bad      text;
  v_event    uuid;
  v_pricing  jsonb;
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
    FROM (SELECT * FROM seats
           WHERE code = ANY(p_stall_codes) AND event_id = v_event
           ORDER BY code
           FOR UPDATE) t;

  IF v_locked IS NULL OR array_length(v_locked, 1) <> array_length(p_stall_codes, 1) THEN
    RAISE EXCEPTION 'stall_not_found';
  END IF;

  v_bad := (SELECT string_agg((elem).code, ',')
              FROM unnest(v_locked) elem WHERE elem.status <> 'available');
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'stall_unavailable' USING DETAIL = v_bad;
  END IF;

  /* Bundle pricing */
  IF v_pricing IS NOT NULL
     AND v_pricing ? (array_length(p_stall_codes, 1)::text) THEN
    v_amount := (v_pricing ->> (array_length(p_stall_codes, 1)::text))::integer;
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

  INSERT INTO booking_seats (booking_id, seat_id, status)
  SELECT v_booking.id, (elem).id, 'approved' FROM unnest(v_locked) elem;

  UPDATE seats s
     SET status = 'booked', hold_expires_at = null
   WHERE s.id IN (SELECT (elem).id FROM unnest(v_locked) elem);

  RETURN v_booking;
END $$;

/* ── 5. Seed exhibition events ────────────────────────────────────────── */
INSERT INTO event (slug, name, code, tagline, date, time, venue, city, upi, payee, status, stall_pricing)
VALUES
  ('kalyan-exhibition', 'Kalyan Exhibition', 'KE',
   'Premium exhibition stalls at the Kalyan venue — book 1 to 3 tables as a package.',
   'Coming Soon', 'TBA', 'Kalyan', 'Mumbai',
   'seatbooking@upi', 'Events By Manya', 'on_sale',
   '{"1": 12500, "2": 17000, "3": 21500}'::jsonb),
  ('regency-antillia', 'Regency Antillia Exhibition', 'RA',
   'Premium exhibition stalls at Regency Antillia — book 1 to 3 tables as a package.',
   'Coming Soon', 'TBA', 'Regency Antillia', 'Mumbai',
   'seatbooking@upi', 'Events By Manya', 'on_sale',
   '{"1": 13000, "2": 17500, "3": 22000}'::jsonb);

/* ── 6. Seed 3 stalls per event (codes T1..T3, per event) ─────────────── */
INSERT INTO seats (event_id, code, "row", label, price, status)
SELECT e.id, 'T' || g.n, 'T', 'Table ' || g.n,
       (e.stall_pricing->>'1')::integer, 'available'
FROM event e
CROSS JOIN generate_series(1, 3) AS g(n);
