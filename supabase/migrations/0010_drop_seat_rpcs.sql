/* 0010_drop_seat_rpcs — remove the leftover 5-argument seat-named RPC
   overloads from migration 0006 (hold_seats / admin_book_seats). They were
   never replaced in place, so they survived the rename in 0009 and still
   point at the old `seats` table.
   Applied by scripts/migrate.mjs over SUPABASE_TRANSACTION_URL. */

DROP FUNCTION IF EXISTS hold_seats(text, text[], text, text, text);
DROP FUNCTION IF EXISTS admin_book_seats(text, text[], text, text, text);
DROP FUNCTION IF EXISTS free_seats_on_booking_delete();
