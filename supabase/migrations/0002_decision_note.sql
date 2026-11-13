/* 0002_decision_note — admin review note (optional) on bookings. */

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS decision_note text;
