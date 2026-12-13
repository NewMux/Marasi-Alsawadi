import { describe, expect, it } from "vitest";
import { findHourlyOverlap, hasPhoneNumber, hourlyRange, minutesToTime, overlapMessage, rangesOverlap, timeToMinutes, type ExistingHourlyBooking } from "./facilityBookingRules";

const booking = (id: number, startTime: string | null, hours: number, status = "confirmed", bookingDate = "2026-12-20"): ExistingHourlyBooking => ({ id, bookingDate, startTime, hours, status });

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
  it("leaves bookings with no recorded start time to the date warning", () => {
    expect(findHourlyOverlap(hourlyRange("2026-12-20", "14:00", 1)!, [booking(3, null, 2)])).toBeNull();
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

describe("phone required (A2)", () => {
  it("needs at least 7 digits, so a bare dial code is not a phone number", () => {
    expect(hasPhoneNumber("+968 ")).toBe(false);
    expect(hasPhoneNumber("")).toBe(false);
    expect(hasPhoneNumber(null)).toBe(false);
    expect(hasPhoneNumber("+968 9123 4567")).toBe(true);
  });
});
