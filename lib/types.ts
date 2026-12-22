export type StallState = "available" | "pending" | "booked";

export type BookingStatus =
  | "held"
  | "pending_review"
  | "approved"
  | "rejected"
  | "expired";

/** One exhibition stall/table unit. `id` is the stall code (T1…T72). */
export interface Stall {
  id: string;
  /** floor zone the unit sits in — "T" for grid events, hall zones (top, singles, …) for the hall plan */
  row: string;
  /** table number inside the row */
  number: number;
  label: string;
  /** display price of the unit (the bundle price lives on the event) */
  price: number;
  /** booth dimensions, e.g. "10 ft × 10 ft" or "2 tables" */
  size?: string;
  /** hall-plan floor zone: top | singles | doubles | bottom | left | right */
  zone?: string;
  /** how many tables this unit contains (1..3) */
  tables: number;
}

export interface EventDoc {
  id: string;
  code: string;
  name: string;
  tagline: string;
  date: string;
  time: string;
  venue: string;
  city: string;
  upi: string;
  payee: string;
  qrImage?: string;
  /** bundle pricing per table count — { "1": 12500, "2": 17000, "3": 21500 } */
  stallPricing?: Record<string, number>;
  /** floor plan style — "grid" (default) or "hall" (horizontal scrollable plan) */
  floorPlan?: string;
  /** which table this event's units live in — "stalls" (default) or "event2stall" */
  stallTable?: string;
}

export interface Booking {
  id: string;
  eventId: string;
  /** stall codes, e.g. ["T1", "T2"] — one booking covers 1..3 tables */
  stallCodes: string[];
  /** exhibitor / contact name */
  name: string;
  email: string | null;
  phone: string;
  /** firm / company exhibiting */
  firmName?: string;
  /** product or category being exhibited */
  product?: string;
  amount: number;
  status: BookingStatus;
  createdAt: number;
  expiresAt: number;
  /** data URL of the uploaded screenshot, or "demo://upi" for seeded rows */
  screenshot?: string;
  submittedAt?: number;
  receiptNo?: string;
  decidedAt?: number;
  decisionNote?: string;
  emailSentAt?: number;
}
