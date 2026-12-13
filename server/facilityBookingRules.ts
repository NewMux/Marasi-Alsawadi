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

export type ExistingHourlyBooking = { id: number; bookingDate: string; startTime: string | null; hours: number; status: string };

/**
 * The first ACTIVE booking (not cancelled, not the one being edited) whose
 * time overlaps `wanted`. Bookings with no recorded start time cannot be
 * placed on the clock and are left to the date-level warning.
 */
export function findHourlyOverlap<T extends ExistingHourlyBooking>(wanted: TimeRange, existing: T[], excludeBookingId?: number): { booking: T; range: TimeRange } | null {
  for (const booking of existing) {
    if (booking.status === "cancelled" || booking.id === excludeBookingId) continue;
    const range = hourlyRange(booking.bookingDate, booking.startTime, booking.hours);
    if (range && rangesOverlap(wanted, range)) return { booking, range };
  }
  return null;
}

/** Bilingual, because server errors reach the cashier's screen as-is. */
export function overlapMessage(from: string, to: string, referenceNumber: number): string {
  return `This facility is already reserved from ${from} to ${to} (booking #${referenceNumber}). / هذا المرفق محجوز من ${from} إلى ${to} (حجز رقم ${referenceNumber}).`;
}

/** A phone number counts as entered when it has at least 7 digits — a bare country dial code ("+968 ") does not. */
export function hasPhoneNumber(phone: string | null | undefined): boolean {
  return String(phone ?? "").replace(/\D/g, "").length >= 7;
}

export const NAME_AND_PHONE_REQUIRED_MESSAGE = "Customer name and phone number are required for a facility booking. / اسم العميل ورقم الهاتف مطلوبان لحجز المرفق.";
