import { describe, expect, it } from "vitest";
import { dayLabel, groupBy, interval, minutes, percent } from "./format";

describe("format", () => {
  it("labels days relative to today", () => {
    expect(dayLabel("2026-11-30", "2026-11-30")).toBe("Today");
    expect(dayLabel("2026-12-01", "2026-11-30")).toBe("Tomorrow");
    expect(dayLabel("2026-12-03", "2026-11-30")).toBe("Thu 3 Dec");
  });
  it("formats minutes and intervals", () => {
    expect(minutes(45)).toBe("45 min");
    expect(minutes(75)).toBe("1 h 15 min");
    expect(minutes(120)).toBe("2 h");
    expect(interval(1)).toBe("tomorrow");
    expect(interval(6)).toBe("6 days");
    expect(interval(90)).toBe("3 mo");
  });
  it("groups in order and formats percentages", () => {
    expect(groupBy([1, 2, 3, 4], (n) => (n % 2 ? "odd" : "even"))).toEqual([
      ["odd", [1, 3]],
      ["even", [2, 4]],
    ]);
    expect(percent(0.456)).toBe("46%");
    expect(percent(null)).toBe("–");
  });
});
