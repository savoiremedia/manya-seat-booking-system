/** Public bucket that holds the admin-uploaded payment QR (one per event). */
export const QR_BUCKET = "payment_qr";

/** Public URL for a stored QR image — the bucket is public-read. */
export function qrPublicUrl(path?: string | null): string | null {
  if (!path) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  return `${base.replace(/\/+$/, "")}/storage/v1/object/public/${QR_BUCKET}/${path}`;
}
