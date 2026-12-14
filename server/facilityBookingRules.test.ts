import { describe, expect, it } from "vitest";
import { bookingRange, describeRange, findBookingOverlap, hasPhoneNumber, hourlyRange, minutesToTime, overlapMessage, rangesOverlap, timeToMinutes, type ExistingBooking, type TimeRange } from "./facilityBookingRules";

const booking = (id: number, startTime: string | null, quantity: number, status = "confirmed", bookingDate = "2026-12-20"): ExistingBooking => ({ id, bookingDate, startTime, quantity, status });
const findHourlyOverlap = (wanted: TimeRange, existing: ExistingBooking[], excludeId?: number) => findBookingOverlap("hourly", wanted, existing, excludeId);

describe("time helpers", () => {
  it("parses and formats 24-hour times", () => {
    expect(timeToMinutes("14:30")).toBe(870);
    expect(timeToMinutes("24:00")).toBeNull();
    expect(timeToMinutes("2:30")).toBeNull();
    expect(timeToMinutes(null)).toBeNull();
    expect(minutesToTime(870)).toBe("14:30");
    expect(minutesToTime(1500)).toBe("01:00"); // past midnight
  });
});

describe("hourly overlap (PRD Round 20, A1 test checklist)", () => {
  const first = booking(1, "14:00", 1); // 2:00–3:00 PM
  it("rejects 2:30–3:30 PM on the same date", () => {
    const wanted = hourlyRange("2026-12-20", "14:30", 1)!;
    expect(findHourlyOverlap(wanted, [first])?.booking.id).toBe(1);
  });
  it("accepts 3:00–4:00 PM right after (touching ends do not overlap)", () => {
    expect(findHourlyOverlap(hourlyRange("2026-12-20", "15:00", 1)!, [first])).toBeNull();
    expect(findHourlyOverlap(hourlyRange("2026-12-20", "13:00", 1)!, [first])).toBeNull();
  });
  it("accepts the same slot again once the first booking is cancelled", () => {
    expect(findHourlyOverlap(hourlyRange("2026-12-20", "14:00", 1)!, [booking(1, "14:00", 1, "cancelled")])).toBeNull();
  });
  it("counts unpaid ('booking') as active", () => {
    expect(findHourlyOverlap(hourlyRange("2026-12-20", "14:00", 1)!, [booking(1, "14:00", 1, "booking")])?.booking.id).toBe(1);
  });
  it("ignores the booking being edited", () => {
    expect(findHourlyOverlap(hourlyRange("2026-12-20", "14:30", 1)!, [first], 1)).toBeNull();
  });
  it("only compares the same date, but catches a booking running past midnight", () => {
    expect(findHourlyOverlap(hourlyRange("2026-12-21", "14:00", 1)!, [first])).toBeNull();
    const lateNight = booking(2, "23:00", 3); // 23:00 → 02:00 next day
    expect(findHourlyOverlap(hourlyRange("2026-12-21", "01:00", 1)!, [lateNight])?.booking.id).toBe(2);
  });
  it("covers a new booking that fully contains an existing one, and half-hour durations", () => {
    expect(findHourlyOverlap(hourlyRange("2026-12-20", "13:00", 3)!, [first])?.booking.id).toBe(1);
    expect(findHourlyOverlap(hourlyRange("2026-12-20", "13:30", 0.5)!, [first])).toBeNull();
    expect(findHourlyOverlap(hourlyRange("2026-12-20", "13:30", 1)!, [first])?.booking.id).toBe(1);
  });
  it("treats an older hourly booking with no recorded start time as the whole day", () => {
    expect(findHourlyOverlap(hourlyRange("2026-12-20", "14:00", 1)!, [booking(3, null, 2)])?.booking.id).toBe(3);
    expect(findHourlyOverlap(hourlyRange("2026-12-21", "14:00", 1)!, [booking(3, null, 2)])).toBeNull();
  });
  it("half-open range check", () => {
    expect(rangesOverlap({ start: 0, end: 60 }, { start: 60, end: 120 })).toBe(false);
    expect(rangesOverlap({ start: 0, end: 61 }, { start: 60, end: 120 })).toBe(true);
  });
  it("gives a bilingual message with the reserved times", () => {
    const message = overlapMessage("14:00", "15:00", 7);
    expect(message).toContain("from 14:00 to 15:00");
    expect(message).toContain("من 14:00 إلى 15:00");
  });
});

describe("daily and fixed-price bookings (client answer, 13 Dec)", () => {
  // A daily booking of 3 days from 20 Dec occupies 20, 21 and 22 Dec.
  const threeDays = booking(10, null, 3, "confirmed", "2026-12-20");
  it("a daily booking occupies its whole days", () => {
    expect(describeRange(bookingRange("daily", "2026-12-20", null, 3)!)).toEqual({ from: "20/12/2026", to: "22/12/2026", wholeDay: false });
    expect(findBookingOverlap("daily", bookingRange("daily", "2026-12-22", null, 2)!, [threeDays])?.booking.id).toBe(10);
    expect(findBookingOverlap("daily", bookingRange("daily", "2026-12-18", null, 2)!, [threeDays])).toBeNull(); // 18–19 Dec
    expect(findBookingOverlap("daily", bookingRange("daily", "2026-12-23", null, 1)!, [threeDays])).toBeNull(); // the day after
  });
  it("blocks an hourly slot inside a daily booking", () => {
    expect(rangesOverlap(hourlyRange("2026-12-21", "10:00", 2)!, bookingRange("daily", "2026-12-20", null, 3)!)).toBe(true);
    expect(rangesOverlap(hourlyRange("2026-12-23", "10:00", 2)!, bookingRange("daily", "2026-12-20", null, 3)!)).toBe(false);
  });
  it("a fixed-price booking with no time occupies the whole day", () => {
    const fixed = booking(11, null, 1, "booking", "2026-12-20");
    expect(describeRange(bookingRange("fixed", "2026-12-20", null, 1)!)).toEqual({ from: "20/12/2026", to: "20/12/2026", wholeDay: true });
    expect(findBookingOverlap("fixed", bookingRange("fixed", "2026-12-20", null, 1)!, [fixed])?.booking.id).toBe(11);
    expect(findBookingOverlap("fixed", bookingRange("fixed", "2026-12-21", null, 1)!, [fixed])).toBeNull();
    expect(rangesOverlap(hourlyRange("2026-12-20", "23:00", 1)!, bookingRange("fixed", "2026-12-20", null, 1)!)).toBe(true);
    expect(findBookingOverlap("fixed", bookingRange("fixed", "2026-12-20", null, 1)!, [booking(12, null, 1, "cancelled")])).toBeNull();
  });
  it("gives a bilingual whole-day message", () => {
    const message = overlapMessage("20/12/2026", "20/12/2026", 11, true);
    expect(message).toContain("for the whole day on 20/12/2026 (booking #11)");
    expect(message).toContain("محجوز طوال يوم 20/12/2026");
  });
});

describe("phone required (A2)", () => {
  it("needs at least 7 digits, so a bare dial code is not a phone number", () => {
    expect(hasPhoneNumber("+968 ")).toBe(false);
    expect(hasPhoneNumber("")).toBe(false);
    expect(hasPhoneNumber(null)).toBe(false);
    expect(hasPhoneNumber("+968 9123 4567")).toBe(true);
  });
});
