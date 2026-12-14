// PRD Round 20, items A1 / A2 / B3: pure rules for facility bookings, kept
// free of the database so they can be unit-tested.

/** "HH:MM" (24-hour) → minutes after midnight, or null if it isn't a valid time. */
export function timeToMinutes(value: string | null | undefined): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(String(value ?? "").trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/** Minutes (may run past midnight) → "HH:MM" on a 24-hour clock. */
export function minutesToTime(totalMinutes: number): string {
  const inDay = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(inDay / 60)).padStart(2, "0")}:${String(inDay % 60).padStart(2, "0")}`;
}

/** A booked period as absolute minutes since 1970-01-01, so a booking that runs past midnight still compares correctly. */
export type TimeRange = { start: number; end: number };

function dayNumber(isoDate: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return null;
  return Math.round(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86_400_000);
}

/** The period an hourly booking reserves: its date + start time, for `hours` hours. Null when the start time is missing (bookings made before start times were recorded). */
export function hourlyRange(isoDate: string, startTime: string | null | undefined, hours: number): TimeRange | null {
  const day = dayNumber(isoDate);
  const startMinutes = timeToMinutes(startTime);
  if (day === null || startMinutes === null || !(hours > 0)) return null;
  const start = day * 1440 + startMinutes;
  return { start, end: start + Math.round(hours * 60) };
}

/** Half-open ranges: a booking ending at 15:00 and one starting at 15:00 do NOT overlap. */
export function rangesOverlap(a: TimeRange, b: TimeRange): boolean {
  return a.start < b.end && b.start < a.end;
}

export type PricingMethod = "hourly" | "daily" | "fixed";

/**
 * PRD Round 20, item A1 (client answer): the period ANY booking occupies.
 *  - hourly with a start time: that time, for `quantity` hours;
 *  - daily: whole days from its date, `quantity` days;
 *  - fixed-price, or a booking with no recorded time: the whole day.
 */
export function bookingRange(method: PricingMethod | string | null | undefined, isoDate: string, startTime: string | null | undefined, quantity: number): TimeRange | null {
  const day = dayNumber(isoDate);
  if (day === null) return null;
  if (method === "hourly") {
    const range = hourlyRange(isoDate, startTime, quantity);
    if (range) return range;
  }
  const days = method === "daily" ? Math.max(1, Math.ceil(Number(quantity) - 1e-9)) : 1;
  return { start: day * 1440, end: (day + days) * 1440 };
}

export type ExistingBooking = { id: number; bookingDate: string; startTime: string | null; quantity: number; status: string };

/**
 * The first ACTIVE booking (not cancelled, not the one being edited) whose
 * period overlaps `wanted`. All bookings compared belong to one facility,
 * so they share its pricing method.
 */
export function findBookingOverlap<T extends ExistingBooking>(method: PricingMethod | string | null | undefined, wanted: TimeRange, existing: T[], excludeBookingId?: number): { booking: T; range: TimeRange } | null {
  for (const booking of existing) {
    if (booking.status === "cancelled" || booking.id === excludeBookingId) continue;
    const range = bookingRange(method, booking.bookingDate, booking.startTime, booking.quantity);
    if (range && rangesOverlap(wanted, range)) return { booking, range };
  }
  return null;
}

function dayToDisplay(day: number): string {
  const date = new Date(day * 86_400_000);
  return `${String(date.getUTCDate()).padStart(2, "0")}/${String(date.getUTCMonth() + 1).padStart(2, "0")}/${date.getUTCFullYear()}`;
}

/** How a reserved period reads in a message: times for an hourly slot, dates (last day included) for whole days. */
export function describeRange(range: TimeRange): { from: string; to: string; wholeDay: boolean } {
  if (range.start % 1440 === 0 && range.end % 1440 === 0) {
    const firstDay = range.start / 1440;
    const lastDay = range.end / 1440 - 1;
    return { from: dayToDisplay(firstDay), to: dayToDisplay(lastDay), wholeDay: firstDay === lastDay };
  }
  return { from: minutesToTime(range.start), to: minutesToTime(range.end), wholeDay: false };
}

/** Bilingual, because server errors reach the cashier's screen as-is. */
export function overlapMessage(from: string, to: string, referenceNumber: number, wholeDay = false): string {
  if (wholeDay) return `This facility is already reserved for the whole day on ${from} (booking #${referenceNumber}). / هذا المرفق محجوز طوال يوم ${from} (حجز رقم ${referenceNumber}).`;
  return `This facility is already reserved from ${from} to ${to} (booking #${referenceNumber}). / هذا المرفق محجوز من ${from} إلى ${to} (حجز رقم ${referenceNumber}).`;
}

/** A phone number counts as entered when it has at least 7 digits — a bare country dial code ("+968 ") does not. */
export function hasPhoneNumber(phone: string | null | undefined): boolean {
  return String(phone ?? "").replace(/\D/g, "").length >= 7;
}

export const NAME_AND_PHONE_REQUIRED_MESSAGE = "Customer name and phone number are required for a facility booking. / اسم العميل ورقم الهاتف مطلوبان لحجز المرفق.";
