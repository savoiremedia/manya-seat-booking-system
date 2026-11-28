/* 0013_no_booking_limit — remove the 3-code / 3-table booking cap and
   price every booking as the SUM of the selected units' prices.

   The user-facing rule is now "no limit on how many tables a booking may
   cover": a hold may reference any number of distinct, available stall
   units and the amount is simply the sum of the units' prices (Kalyan unit
   prices: 1-t = 12500, 2-t = 17000, 3-t = 21500; Regency: 1-t = 13000 each).

   Replaces hold_stalls + admin_book_stalls from 0012 without the
   array_length(p_stall_codes, 1) > 3 / sum(tables) > 3 guards and without
   the stall_pricing bundle lookup. */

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
BEGIN
  PERFORM expire_stale_holds();

  IF p_stall_codes IS NULL OR array_length(p_stall_codes, 1) IS NULL THEN
    RAISE EXCEPTION 'no_stalls';
  END IF;
  p_stall_codes := (SELECT array_agg(DISTINCT c) FROM unnest(p_stall_codes) AS c);

  SELECT id INTO v_event FROM event WHERE slug = p_event_slug;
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

  v_bad := (SELECT string_agg((elem).code, ',')
              FROM unnest(v_locked) elem WHERE elem.status <> 'available');
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'stall_unavailable' USING DETAIL = v_bad;
  END IF;

  SELECT COALESCE(sum((elem).price), 0) INTO v_amount
    FROM unnest(v_locked) elem;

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
BEGIN
  PERFORM expire_stale_holds();

  IF p_stall_codes IS NULL OR array_length(p_stall_codes, 1) IS NULL THEN
    RAISE EXCEPTION 'no_stalls';
  END IF;
  p_stall_codes := (SELECT array_agg(DISTINCT c) FROM unnest(p_stall_codes) AS c);

  SELECT id INTO v_event FROM event WHERE slug = p_event_slug;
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

  v_bad := (SELECT string_agg((elem).code, ',')
              FROM unnest(v_locked) elem WHERE elem.status <> 'available');
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'stall_unavailable' USING DETAIL = v_bad;
  END IF;

  SELECT COALESCE(sum((elem).price), 0) INTO v_amount
    FROM unnest(v_locked) elem;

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
