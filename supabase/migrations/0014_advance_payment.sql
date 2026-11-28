/* 0014_advance_payment_option — optional advance-payment override on hold_stalls.

   The booking popup can now choose between an "Advance Payment" (₹3,000) and a
   "Full Payment" (the full stall total). When an amount is supplied it is used
   for the hold (and therefore for the generated UPI QR); otherwise the hold is
   priced from the stall units as before. */

DROP FUNCTION IF EXISTS hold_stalls(text, text[], text, text, text, text, text);

CREATE OR REPLACE FUNCTION hold_stalls(
  p_event_slug text, p_stall_codes text[],
  p_name text, p_email text, p_phone text,
  p_firm_name text default '', p_product text default '',
  p_amount integer default null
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

  IF p_amount IS NOT NULL THEN
    v_amount := p_amount;
  ELSE
    SELECT COALESCE(sum((elem).price), 0) INTO v_amount
      FROM unnest(v_locked) elem;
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
