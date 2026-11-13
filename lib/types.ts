export type SeatState = "available" | "pending" | "booked";

export type BookingStatus =
  | "held"
  | "pending_review"
  | "approved"
  | "rejected"
  | "expired";

export interface Seat {
  id: string;
  row: string;
  col: number;
  label: string;
  price: number;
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
  rows: string[];
  cols: number;
  upi: string;
  payee: string;
  qrImage?: string;
}

export interface Booking {
  id: string;
  eventId: string;
  /** seat codes, e.g. ["JZ-A1", "JZ-A2"] — one booking may cover 1..5 seats */
  seatCodes: string[];
  name: string;
  email: string | null;
  phone: string;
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
