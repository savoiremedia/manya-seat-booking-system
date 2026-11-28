/* 0011_visitor_gate_and_qr — two new features:
   1. visitor_leads — the home-page gate form (name, phone, instagram).
   2. event.qr_image_path + a public `payment_qr` bucket so an admin can
      upload a custom UPI QR per event (shown on the booking page instead
      of the generated one).
   Applied by scripts/migrate.mjs over SUPABASE_TRANSACTION_URL. */

/* ── 1. Visitor leads (home-page gate) ─────────────────────────────────── */
CREATE TABLE IF NOT EXISTS visitor_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text NOT NULL,
  instagram text,
  page text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS visitor_leads_created_idx
  ON visitor_leads (created_at DESC);
CREATE INDEX IF NOT EXISTS visitor_leads_phone_idx
  ON visitor_leads (phone);

ALTER TABLE visitor_leads ENABLE ROW LEVEL SECURITY;
/* writes go through the service-role API route; reads are admin-only */
DROP POLICY IF EXISTS visitor_leads_read ON visitor_leads;
CREATE POLICY visitor_leads_read ON visitor_leads
  FOR SELECT TO authenticated USING (true);
GRANT SELECT ON TABLE visitor_leads TO authenticated;

/* ── 2. Per-event payment QR ───────────────────────────────────────────── */
ALTER TABLE event ADD COLUMN IF NOT EXISTS qr_image_path text;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'payment_qr',
  'payment_qr',
  true,
  2097152,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;
