/* 0019_event2stall — the Regency Antillia floor plan lives in its own table.

   Today every read path, RPC, junction row and trigger is hard-wired to
   `stalls` (the Kalyan catalogue). The Regency plan is a different, much
   larger layout (95 units across 7 bands), so it gets a parallel table
   `event2stall` with the same status/hold semantics plus the same
   size / zone / tables columns stalls has.

   event.stall_table ('stalls' | 'event2stall') tells the dispatcher which
   catalogue an event's units live in, so the public + admin API routes keep
   calling hold_stalls() / admin_book_stalls() unchanged.

   Lifecycle functions (expire / submit_proof / approve / reject / delete /
   free-on-delete) process BOTH junctions — for a Kalyan booking the
   booking_event2stall side is simply an empty set, so one code path stays
   correct for both catalogues.

   Applied with:  npm run db:migrate 0019_event2stall.sql */

/* ── 1. event.stall_table — which catalogue holds this event's units ───── */
ALTER TABLE event ADD COLUMN IF NOT EXISTS stall_table text NOT NULL DEFAULT 'stalls';
ALTER TABLE event DROP CONSTRAINT IF EXISTS event_stall_table_check;
ALTER TABLE event ADD CONSTRAINT event_stall_table_check
  CHECK (stall_table IN ('stalls', 'event2stall'));

/* ── 2. event2stall — same shape as stalls ─────────────────────────────── */
CREATE TABLE IF NOT EXISTS event2stall (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id        uuid NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  code            text NOT NULL,
  "row"           text NOT NULL,
  label           text NOT NULL,
  price           integer NOT NULL,
  status          text NOT NULL DEFAULT 'available'
                    CHECK (status IN ('available', 'held', 'booked')),
  hold_expires_at timestamptz,
  size            text,
  zone            text,
  tables          integer NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX IF NOT EXISTS event2stall_event_code_idx
  ON event2stall(event_id, code);
CREATE INDEX IF NOT EXISTS event2stall_event_idx
  ON event2stall(event_id);

ALTER TABLE event2stall ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS event2stall_read ON event2stall;
CREATE POLICY event2stall_read ON event2stall
  FOR SELECT TO anon, authenticated USING (true);
GRANT SELECT ON TABLE event2stall TO anon, authenticated;

/* ── 3. booking_event2stall — junction, mirrors booking_stalls ─────────── */
CREATE TABLE IF NOT EXISTS booking_event2stall (
  booking_id     uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  event2stall_id uuid NOT NULL REFERENCES event2stall(id) ON DELETE CASCADE,
  /* mirror of bookings.status, kept in sync by the RPCs so the partial
     unique index below enforces one ACTIVE booking per unit */
  status         text NOT NULL DEFAULT 'held'
                   CHECK (status IN ('held', 'pending_review', 'approved',
                                     'rejected', 'expired')),
  PRIMARY KEY (booking_id, event2stall_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS booking_event2stall_active_unit
  ON booking_event2stall(event2stall_id)
  WHERE status IN ('held', 'pending_review', 'approved');
CREATE INDEX IF NOT EXISTS booking_event2stall_booking_idx
  ON booking_event2stall(booking_id);

ALTER TABLE booking_event2stall ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS booking_event2stall_read ON booking_event2stall;
CREATE POLICY booking_event2stall_read ON booking_event2stall
  FOR SELECT TO authenticated USING (true);
GRANT SELECT ON TABLE booking_event2stall TO authenticated;

/* ── 4. expire_stale_holds — sweep BOTH catalogues ─────────────────────── */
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

  UPDATE booking_event2stall bs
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

  UPDATE event2stall s
     SET status = 'available', hold_expires_at = NULL
   WHERE s.status = 'held'
     AND NOT EXISTS (
       SELECT 1 FROM booking_event2stall bs
        WHERE bs.event2stall_id = s.id
          AND bs.status IN ('held', 'pending_review', 'approved')
     );

  RETURN n;
END $$;

/* ── 5. hold: base (stalls) + event2stall variant + dispatcher ─────────── */

/* 5a. the pre-existing body, renamed — used for events on `stalls` */
CREATE OR REPLACE FUNCTION hold_stalls_base(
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

/* 5b. the same hold against event2stall */
CREATE OR REPLACE FUNCTION hold_event2stalls(
  p_event_slug text, p_stall_codes text[],
  p_name text, p_email text, p_phone text,
  p_firm_name text default '', p_product text default '',
  p_amount integer default null
) RETURNS bookings
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_locked   event2stall[];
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
    FROM (SELECT * FROM event2stall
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

  INSERT INTO booking_event2stall (booking_id, event2stall_id, status)
  SELECT v_booking.id, (elem).id, 'held' FROM unnest(v_locked) elem;

  UPDATE event2stall s
     SET status = 'held', hold_expires_at = v_booking.expires_at
   WHERE s.id IN (SELECT (elem).id FROM unnest(v_locked) elem);

  RETURN v_booking;
END $$;

/* 5c. public entry point — unchanged signature, dispatches by stall_table */
CREATE OR REPLACE FUNCTION hold_stalls(
  p_event_slug text, p_stall_codes text[],
  p_name text, p_email text, p_phone text,
  p_firm_name text default '', p_product text default '',
  p_amount integer default null
) RETURNS bookings
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_table text;
BEGIN
  SELECT coalesce(e.stall_table, 'stalls') INTO v_table
    FROM event e WHERE e.slug = p_event_slug;

  IF v_table = 'event2stall' THEN
    RETURN hold_event2stalls(p_event_slug, p_stall_codes, p_name, p_email,
                             p_phone, p_firm_name, p_product, p_amount);
  END IF;
  /* unknown slug still has to raise the same error the base body does */
  RETURN hold_stalls_base(p_event_slug, p_stall_codes, p_name, p_email,
                          p_phone, p_firm_name, p_product, p_amount);
END $$;

/* ── 6. counter sale: base + event2stall variant + dispatcher ──────────── */

/* 6a. pre-existing admin body, renamed */
CREATE OR REPLACE FUNCTION admin_book_stalls_base(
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

/* 6b. counter sale against event2stall */
CREATE OR REPLACE FUNCTION admin_book_event2stalls(
  p_event_slug text, p_stall_codes text[],
  p_name text, p_email text, p_phone text,
  p_firm_name text default '', p_product text default ''
) RETURNS bookings
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_locked   event2stall[];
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
    FROM (SELECT * FROM event2stall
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

  INSERT INTO booking_event2stall (booking_id, event2stall_id, status)
  SELECT v_booking.id, (elem).id, 'approved' FROM unnest(v_locked) elem;

  UPDATE event2stall s
     SET status = 'booked', hold_expires_at = null
   WHERE s.id IN (SELECT (elem).id FROM unnest(v_locked) elem);

  RETURN v_booking;
END $$;

/* 6c. admin entry point — unchanged signature, dispatches by stall_table */
CREATE OR REPLACE FUNCTION admin_book_stalls(
  p_event_slug text, p_stall_codes text[],
  p_name text, p_email text, p_phone text,
  p_firm_name text default '', p_product text default ''
) RETURNS bookings
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_table text;
BEGIN
  SELECT coalesce(e.stall_table, 'stalls') INTO v_table
    FROM event e WHERE e.slug = p_event_slug;

  IF v_table = 'event2stall' THEN
    RETURN admin_book_event2stalls(p_event_slug, p_stall_codes, p_name, p_email,
                                   p_phone, p_firm_name, p_product);
  END IF;
  RETURN admin_book_stalls_base(p_event_slug, p_stall_codes, p_name, p_email,
                                p_phone, p_firm_name, p_product);
END $$;

/* ── 7. review workflow — flip BOTH junctions ──────────────────────────── */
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

  UPDATE booking_event2stall SET status = 'pending_review' WHERE booking_id = v_booking.id;
  UPDATE event2stall SET hold_expires_at = NULL
   WHERE id IN (SELECT event2stall_id FROM booking_event2stall
                 WHERE booking_id = v_booking.id);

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

  UPDATE booking_event2stall SET status = 'approved' WHERE booking_id = v_booking.id;
  UPDATE event2stall s
     SET status = 'booked', hold_expires_at = NULL
   WHERE s.id IN (SELECT event2stall_id FROM booking_event2stall
                   WHERE booking_id = v_booking.id);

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

  UPDATE booking_event2stall SET status = 'rejected' WHERE booking_id = v_booking.id;
  UPDATE event2stall s
     SET status = 'available', hold_expires_at = NULL
   WHERE s.id IN (SELECT event2stall_id FROM booking_event2stall
                   WHERE booking_id = v_booking.id);

  RETURN v_booking;
END $$;

/* ── 8. deleting a booking frees its tables (both catalogues) ──────────── */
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

  /* free the stalls before the cascade drops the junction rows */
  UPDATE stalls s
     SET status = 'available', hold_expires_at = NULL
   WHERE s.id IN (
     SELECT stall_id FROM booking_stalls WHERE booking_id = v_booking.id
   );
  UPDATE event2stall s
     SET status = 'available', hold_expires_at = NULL
   WHERE s.id IN (
     SELECT event2stall_id FROM booking_event2stall WHERE booking_id = v_booking.id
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
  UPDATE event2stall s
     SET status = 'available', hold_expires_at = NULL
   WHERE s.id IN (
     SELECT event2stall_id FROM booking_event2stall WHERE booking_id = OLD.id
   );
  RETURN OLD;
END $$;

DROP TRIGGER IF EXISTS trg_free_stalls_on_booking_delete ON bookings;
CREATE TRIGGER trg_free_stalls_on_booking_delete
  BEFORE DELETE ON bookings
  FOR EACH ROW
  EXECUTE FUNCTION free_stalls_on_booking_delete();

/* ── 9. Grants — entry points stay service_role only ───────────────────── */
REVOKE ALL ON FUNCTION hold_stalls(text, text[], text, text, text, text, text, integer) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION hold_stalls_base(text, text[], text, text, text, text, text, integer) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION hold_event2stalls(text, text[], text, text, text, text, text, integer) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION admin_book_stalls(text, text[], text, text, text, text, text) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION admin_book_stalls_base(text, text[], text, text, text, text, text) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION admin_book_event2stalls(text, text[], text, text, text, text, text) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION expire_stale_holds() FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION submit_proof(text, text) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION approve_booking(text) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION reject_booking(text) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION delete_booking(text) FROM public, anon, authenticated;

GRANT EXECUTE ON FUNCTION hold_stalls(text, text[], text, text, text, text, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION hold_stalls_base(text, text[], text, text, text, text, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION hold_event2stalls(text, text[], text, text, text, text, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION admin_book_stalls(text, text[], text, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION admin_book_stalls_base(text, text[], text, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION admin_book_event2stalls(text, text[], text, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION expire_stale_holds() TO service_role;
GRANT EXECUTE ON FUNCTION submit_proof(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION approve_booking(text) TO service_role;
GRANT EXECUTE ON FUNCTION reject_booking(text) TO service_role;
GRANT EXECUTE ON FUNCTION delete_booking(text) TO service_role;

/* ── 10. Seed the Regency Antillia plan (95 units, 7 bands) ──────────────
   Transcribed from stalllayout.json (Excalidraw). `zone` doubles as the
   band name and carries the reading order via `"row"`. Box geometry lives
   in the map component, not the table. The 3 orange "TRIAL" boxes are
   decorative and deliberately not seeded.

   band          count
   top             4
   left           20
   inner-left     20
   inner-right    20
   right          20
   bottom-mid      4
   bottom          7                                                            *//

/* placeholder T1..T3 rows for this event are superseded by the real plan */
DELETE FROM stalls s
 USING event e
 WHERE e.slug = 'regency-antillia'
   AND s.event_id = e.id
   AND NOT EXISTS (
     SELECT 1 FROM booking_stalls bs
      WHERE bs.stall_id = s.id
        AND bs.status IN ('held', 'pending_review', 'approved')
   );

WITH slot(code, label, band, t) AS (VALUES
  /* top — 4 */
  ('38', '38', 'top', 2),
  ('37A', '37A', 'top', 2),
  ('37', '37', 'top', 2),
  ('36A', '36A', 'top', 2),
  /* left column — 20 */
  ('38A', '38A', 'left', 2),
  ('39', '39', 'left', 3),
  ('39A', '39A', 'left', 2),
  ('40', '40', 'left', 3),
  ('40A', '40A', 'left', 2),
  ('41', '41', 'left', 3),
  ('41A', '41A', 'left', 2),
  ('42', '42', 'left', 3),
  ('42A', '42A', 'left', 2),
  ('43', '43', 'left', 3),
  ('43A', '43A', 'left', 2),
  ('44', '44', 'left', 3),
  ('44A', '44A', 'left', 2),
  ('45', '45', 'left', 3),
  ('45A', '45A', 'left', 2),
  ('46', '46', 'left', 3),
  ('46A', '46A', 'left', 2),
  ('47', '47', 'left', 3),
  ('47A', '47A', 'left', 2),
  ('48', '48', 'left', 3),
  /* inner-left column — 20 */
  ('36', '36', 'inner-left', 1),
  ('35A', '35A', 'inner-left', 2),
  ('35', '35', 'inner-left', 1),
  ('34A', '34A', 'inner-left', 2),
  ('34', '34', 'inner-left', 1),
  ('33A', '33A', 'inner-left', 2),
  ('33', '33', 'inner-left', 1),
  ('32A', '32A', 'inner-left', 2),
  ('32', '32', 'inner-left', 1),
  ('31A', '31A', 'inner-left', 2),
  ('31', '31', 'inner-left', 1),
  ('30A', '30A', 'inner-left', 2),
  ('30', '30', 'inner-left', 1),
  ('29A', '29A', 'inner-left', 2),
  ('29', '29', 'inner-left', 1),
  ('28A', '28A', 'inner-left', 2),
  ('28', '28', 'inner-left', 1),
  ('27A', '27A', 'inner-left', 2),
  ('27', '27', 'inner-left', 1),
  ('26A', '26A', 'inner-left', 2),
  /* inner-right column — 20 */
  ('11', '11', 'inner-right', 2),
  ('11A', '11A', 'inner-right', 1),
  ('12', '12', 'inner-right', 2),
  ('12A', '12A', 'inner-right', 1),
  ('13', '13', 'inner-right', 2),
  ('13A', '13A', 'inner-right', 1),
  ('14', '14', 'inner-right', 2),
  ('14A', '14A', 'inner-right', 1),
  ('15', '15', 'inner-right', 2),
  ('15A', '15A', 'inner-right', 1),
  ('16', '16', 'inner-right', 2),
  ('16A', '16A', 'inner-right', 1),
  ('17', '17', 'inner-right', 2),
  ('17A', '17A', 'inner-right', 1),
  ('18', '18', 'inner-right', 2),
  ('18A', '18A', 'inner-right', 1),
  ('19', '19', 'inner-right', 2),
  ('19A', '19A', 'inner-right', 1),
  ('20', '20', 'inner-right', 2),
  ('20A', '20A', 'inner-right', 1),
  /* right column — 20 */
  ('10A', '10A', 'right', 2),
  ('10', '10', 'right', 3),
  ('9A', '9A', 'right', 2),
  ('9', '9', 'right', 3),
  ('8A', '8A', 'right', 2),
  ('8', '8', 'right', 3),
  ('7A', '7A', 'right', 2),
  ('7', '7', 'right', 3),
  ('6A', '6A', 'right', 2),
  ('6', '6', 'right', 3),
  ('5A', '5A', 'right', 2),
  ('5', '5', 'right', 3),
  ('4A', '4A', 'right', 2),
  ('4', '4', 'right', 3),
  ('3A', '3A', 'right', 2),
  ('3', '3', 'right', 3),
  ('2A', '2A', 'right', 2),
  ('2', '2', 'right', 3),
  ('1A', '1A', 'right', 2),
  ('1', '1', 'right', 3),
  /* bottom row 1 (upper, centred) — 4 */
  ('26', '26', 'bottom-mid', 2),
  ('25A', '25A', 'bottom-mid', 2),
  ('25', '25', 'bottom-mid', 2),
  ('24A', '24A', 'bottom-mid', 2),
  /* bottom row 2 (lower, wide) — 7 */
  ('24', '24', 'bottom', 3),
  ('23A', '23A', 'bottom', 2),
  ('23', '23', 'bottom', 3),
  ('22A', '22A', 'bottom', 2),
  ('22', '22', 'bottom', 3),
  ('21A', '21A', 'bottom', 2),
  ('21', '21', 'bottom', 3)
)
INSERT INTO event2stall (event_id, code, "row", zone, label,
                         price, size, tables, status)
SELECT e.id, s.code, s.band, s.band, s.label,
       (e.stall_pricing ->> s.t::text)::integer,
       s.t || ' table' || CASE WHEN s.t = 1 THEN '' ELSE 's' END,
       s.t, 'available'
FROM slot s
JOIN event e ON e.slug = 'regency-antillia'
ON CONFLICT (event_id, code) DO NOTHING;

/* point the event at the new catalogue + the antilia floor plan */
UPDATE event
   SET stall_table = 'event2stall',
       floor_plan  = 'antilia'
 WHERE slug = 'regency-antillia';
