import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { addMonths, daysBetween, round } from "../../src/lib/dates";

describe("addMonths", () => {
  it("advances one calendar month keeping the day", () => {
    expect(addMonths(Date.UTC(2024, 2, 15), 1)).toBe(Date.UTC(2024, 3, 15)); // Mar 15 → Apr 15
  });

  it("clamps to end of month when the target month is shorter (leap year)", () => {
    expect(addMonths(Date.UTC(2024, 0, 31), 1)).toBe(Date.UTC(2024, 1, 29)); // Jan 31 → Feb 29
  });

  it("clamps to end of month (non-leap year)", () => {
    expect(addMonths(Date.UTC(2023, 0, 31), 1)).toBe(Date.UTC(2023, 1, 28));
  });

  it("crosses year boundaries", () => {
    expect(addMonths(Date.UTC(2024, 11, 15), 2)).toBe(Date.UTC(2025, 1, 15)); // Dec → Feb
  });

  it("supports negative n", () => {
    expect(addMonths(Date.UTC(2024, 2, 15), -3)).toBe(Date.UTC(2023, 11, 15));
  });

  it("12 consecutive addMonths lands on the same day a year later", () => {
    // start on a day safe from clamping
    let t = Date.UTC(2024, 5, 10);
    for (let i = 0; i < 12; i++) t = addMonths(t, 1);
    expect(t).toBe(Date.UTC(2025, 5, 10));
  });
});

describe("daysBetween", () => {
  it("is symmetric and absolute", () => {
    const a = Date.UTC(2024, 0, 8);
    const b = Date.UTC(2024, 0, 1);
    expect(daysBetween(a, b)).toBe(7);
    expect(daysBetween(b, a)).toBe(7);
  });

  it("ignores time-of-day within the same date", () => {
    const a = Date.UTC(2024, 0, 1, 5, 30);
    const b = Date.UTC(2024, 0, 4, 23, 59);
    expect(daysBetween(a, b)).toBe(3);
  });

  it("same timestamp → 0", () => {
    const t = Date.UTC(2024, 6, 4);
    expect(daysBetween(t, t)).toBe(0);
  });
});

describe("round", () => {
  it("normalizes to midnight UTC", () => {
    expect(round(Date.UTC(2024, 2, 15, 14, 32, 10))).toBe(Date.UTC(2024, 2, 15));
  });

  it("is idempotent", () => {
    const t = Date.UTC(2024, 8, 30, 18, 0);
    expect(round(round(t))).toBe(round(t));
  });
});

// Feature: poltergeist-subscription-graveyard
// Property: addMonths of 12 single steps equals one 12-month step (for clamp-safe days)
it("addMonths(12) equals twelve addMonths(1) steps", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 28 }), // day-of-month safe from clamping
      fc.integer({ min: 2000, max: 2100 }),
      fc.integer({ min: 0, max: 11 }),
      (day, year, month) => {
        const start = Date.UTC(year, month, day);
        let stepped = start;
        for (let i = 0; i < 12; i++) stepped = addMonths(stepped, 1);
        expect(stepped).toBe(addMonths(start, 12));
      }
    ),
    { numRuns: 100 }
  );
});
