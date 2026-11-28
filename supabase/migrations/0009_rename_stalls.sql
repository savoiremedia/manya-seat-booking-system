/* 0009_rename_stalls — align the whole Supabase schema with the stall
   vocabulary used by the app:
     seats            → stalls
     booking_seats    → booking_stalls
     seat_id          → stall_id
     hold_seats()     → hold_stalls()
     admin_book_seats() → admin_book_stalls()
   Every RPC, trigger, policy and index that referenced the old names is
   recreated here. Also adds stalls.size (booth dimensions) and
   stalls.zone (floor label) so the UI can describe a table from the DB.
   Applied by scripts/migrate.mjs over SUPABASE_TRANSACTION_URL. */

/* ── 1. Tables + columns ───────────────────────────────────────────────── */
ALTER TABLE IF EXISTS booking_seats RENAME TO booking_stalls;
ALTER TABLE IF EXISTS booking_stalls RENAME COLUMN seat_id TO stall_id;
ALTER TABLE IF EXISTS seats RENAME TO stalls;

ALTER TABLE IF EXISTS stalls ADD COLUMN IF NOT EXISTS size text;
ALTER TABLE IF EXISTS stalls ADD COLUMN IF NOT EXISTS zone text;
UPDATE stalls SET size = '10 ft × 10 ft' WHERE size IS NULL;
UPDATE stalls SET zone = 'T' WHERE zone IS NULL;
ALTER TABLE IF EXISTS stalls ALTER COLUMN size SET DEFAULT '10 ft × 10 ft';
ALTER TABLE IF EXISTS stalls ALTER COLUMN zone SET DEFAULT 'T';

/* ── 2. Indexes ────────────────────────────────────────────────────────── */
ALTER INDEX IF EXISTS seats_event_idx RENAME TO stalls_event_idx;
ALTER INDEX IF EXISTS seats_event_code_idx RENAME TO stalls_event_code_idx;
ALTER INDEX IF EXISTS booking_seats_booking_idx RENAME TO booking_stalls_booking_idx;
ALTER INDEX IF EXISTS booking_seats_active_seat RENAME TO booking_stalls_active_stall;

/* ── 3. RLS policies + grants ──────────────────────────────────────────── */
DROP POLICY IF EXISTS seats_read ON stalls;
CREATE POLICY stalls_read ON stalls
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS booking_seats_read ON booking_stalls;
CREATE POLICY booking_stalls_read ON booking_stalls
  FOR SELECT TO authenticated USING (true);

GRANT SELECT ON TABLE stalls TO anon, authenticated;
GRANT SELECT ON TABLE booking_stalls TO authenticated;

/* ── 4. Sweep expired holds (frees their stalls) ───────────────────────── */
CREATE OR REPLACE FUNCTION expire_stale_holds() RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  WITH x AS (
    UPDATE bookings SET status = 'expired'
     WHERE status = 'held' AND expires_at IS NOT NULL AND expires_at < now()
    RETURNING id
  )
  SELECT count(*) INTO n FROM x;

  UPDATE booking_stalls bs
     SET status = 'expired'
    FROM bookings bk
   WHERE bs.booking_id = bk.id
     AND bk.status = 'expired'
     AND bs.status IN ('held', 'pending_review', 'approved');

  UPDATE stalls s
     SET status = 'available', hold_expires_at = NULL
   WHERE s.status = 'held'
     AND NOT EXISTS (
       SELECT 1 FROM booking_stalls bs
        WHERE bs.stall_id = s.id
          AND bs.status IN ('held', 'pending_review', 'approved')
     );
  RETURN n;
END $$;

/* ── 5. Hold stalls (bundle pricing) ───────────────────────────────────── */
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

  /* lock every requested stall in deterministic (code) order — all-or-nothing */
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

  INSERT INTO booking_stalls (booking_id, stall_id, status)
  SELECT v_booking.id, (elem).id, 'held' FROM unnest(v_locked) elem;

  UPDATE stalls s
     SET status = 'held', hold_expires_at = v_booking.expires_at
   WHERE s.id IN (SELECT (elem).id FROM unnest(v_locked) elem);

  RETURN v_booking;
END $$;

/* ── 6. Counter sale (bundle pricing) ──────────────────────────────────── */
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

  v_bad := (SELECT string_agg((elem).code, ',')
              FROM unnest(v_locked) elem WHERE elem.status <> 'available');
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'stall_unavailable' USING DETAIL = v_bad;
  END IF;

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

  INSERT INTO booking_stalls (booking_id, stall_id, status)
  SELECT v_booking.id, (elem).id, 'approved' FROM unnest(v_locked) elem;

  UPDATE stalls s
     SET status = 'booked', hold_expires_at = null
   WHERE s.id IN (SELECT (elem).id FROM unnest(v_locked) elem);

  RETURN v_booking;
END $$;

/* ── 7. Review workflow (stall side) ───────────────────────────────────── */
CREATE OR REPLACE FUNCTION submit_proof(p_reference text, p_path text)
RETURNS bookings
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_booking bookings%rowtype;
BEGIN
  UPDATE bookings
     SET status = 'pending_review', submitted_at = now(), screenshot_path = p_path
   WHERE reference = p_reference AND status = 'held'
   RETURNING * INTO v_booking;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_held';
  END IF;
  UPDATE booking_stalls SET status = 'pending_review' WHERE booking_id = v_booking.id;
  /* waiting stalls have no countdown = under review */
  UPDATE stalls SET hold_expires_at = NULL
   WHERE id IN (SELECT stall_id FROM booking_stalls WHERE booking_id = v_booking.id);
  RETURN v_booking;
END $$;

CREATE OR REPLACE FUNCTION approve_booking(p_reference text)
RETURNS bookings
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_booking bookings%rowtype;
  v_code    text;
  v_seq     bigint;
BEGIN
  SELECT * INTO v_booking FROM bookings
   WHERE reference = p_reference FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'booking_not_found'; END IF;
  IF v_booking.status NOT IN ('held', 'pending_review') THEN
    RAISE EXCEPTION 'booking_not_pending';
  END IF;

  SELECT code INTO v_code FROM event WHERE id = v_booking.event_id FOR UPDATE;

  SELECT coalesce(max(nullif(regexp_replace(receipt_no, '^[A-Z]+-', ''), '')::bigint), 0) + 1
    INTO v_seq
    FROM bookings
   WHERE receipt_no LIKE v_code || '-%';

  UPDATE bookings
     SET status = 'approved', decided_at = now(),
         receipt_no = v_code || '-' || lpad(v_seq::text, 4, '0')
   WHERE id = v_booking.id
   RETURNING * INTO v_booking;

  UPDATE booking_stalls SET status = 'approved' WHERE booking_id = v_booking.id;

  UPDATE stalls s
     SET status = 'booked', hold_expires_at = NULL
   WHERE s.id IN (SELECT stall_id FROM booking_stalls WHERE booking_id = v_booking.id);

  RETURN v_booking;
END $$;

CREATE OR REPLACE FUNCTION reject_booking(p_reference text)
RETURNS bookings
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_booking bookings%rowtype;
BEGIN
  UPDATE bookings
     SET status = 'rejected', decided_at = now()
   WHERE reference = p_reference AND status IN ('held', 'pending_review')
   RETURNING * INTO v_booking;
  IF NOT FOUND THEN RAISE EXCEPTION 'booking_not_pending'; END IF;

  UPDATE booking_stalls SET status = 'rejected' WHERE booking_id = v_booking.id;

  UPDATE stalls s
     SET status = 'available', hold_expires_at = NULL
   WHERE s.id IN (SELECT stall_id FROM booking_stalls WHERE booking_id = v_booking.id);
  RETURN v_booking;
END $$;

/* ── 8. Deleting a booking frees its stalls ────────────────────────────── */
CREATE OR REPLACE FUNCTION delete_booking(p_reference text)
RETURNS boolean
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_booking bookings%rowtype;
BEGIN
  SELECT * INTO v_booking
    FROM bookings
   WHERE reference = p_reference
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_found';
  END IF;

  /* free the stalls before the cascade drops booking_stalls */
  UPDATE stalls s
     SET status = 'available', hold_expires_at = NULL
   WHERE s.id IN (
     SELECT stall_id FROM booking_stalls WHERE booking_id = v_booking.id
   );

  DELETE FROM bookings WHERE id = v_booking.id;
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION free_stalls_on_booking_delete()
RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE stalls s
     SET status = 'available', hold_expires_at = NULL
   WHERE s.id IN (
     SELECT stall_id FROM booking_stalls WHERE booking_id = OLD.id
   );
  RETURN OLD;
END $$;

DROP TRIGGER IF EXISTS trg_free_seats_on_booking_delete ON bookings;
DROP TRIGGER IF EXISTS trg_free_stalls_on_booking_delete ON bookings;
CREATE TRIGGER trg_free_stalls_on_booking_delete
  BEFORE DELETE ON bookings
  FOR EACH ROW
  EXECUTE FUNCTION free_stalls_on_booking_delete();

/* ── 9. Drop the old seat-named functions ──────────────────────────────── */
/* both the 7-arg bundle versions (0008) and the 5-arg versions (0006) */
DROP FUNCTION IF EXISTS hold_seats(text, text[], text, text, text, text, text);
DROP FUNCTION IF EXISTS hold_seats(text, text[], text, text, text);
DROP FUNCTION IF EXISTS admin_book_seats(text, text[], text, text, text, text, text);
DROP FUNCTION IF EXISTS admin_book_seats(text, text[], text, text, text);
DROP FUNCTION IF EXISTS free_seats_on_booking_delete();

/* ── 10. Grants on the new functions ───────────────────────────────────── */
REVOKE ALL ON FUNCTION expire_stale_holds()                   FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION hold_stalls(text, text[], text, text, text, text, text) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION admin_book_stalls(text, text[], text, text, text, text, text) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION submit_proof(text, text)               FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION approve_booking(text)                  FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION reject_booking(text)                   FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION delete_booking(text)                   FROM public, anon, authenticated;

GRANT EXECUTE ON FUNCTION expire_stale_holds()                   TO service_role;
GRANT EXECUTE ON FUNCTION hold_stalls(text, text[], text, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION admin_book_stalls(text, text[], text, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION submit_proof(text, text)               TO service_role;
GRANT EXECUTE ON FUNCTION approve_booking(text)                  TO service_role;
GRANT EXECUTE ON FUNCTION reject_booking(text)                   TO service_role;
GRANT EXECUTE ON FUNCTION delete_booking(text)                   TO service_role;

/* ── 11. Repair: release stalls stranded without an active booking ─────── */
UPDATE stalls s
   SET status = 'available', hold_expires_at = NULL
 WHERE s.status IN ('booked', 'held')
   AND NOT EXISTS (
     SELECT 1
       FROM booking_stalls bs
      WHERE bs.stall_id = s.id
        AND bs.status IN ('held', 'pending_review', 'approved')
   );
