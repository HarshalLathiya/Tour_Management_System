import { describe, expect, it } from "vitest";
import { distanceMeters, formatCurrency, formatDate, localToday } from "./utils";

describe("utils", () => {
  it("shows a calendar day unchanged in every timezone", () => {
    expect(formatDate("2026-03-01")).toMatch(/Mar 1, 2026|March 1, 2026/);
  });

  it("formats money that arrives as text", () => {
    expect(formatCurrency("250.00")).toContain("250");
  });

  it("measures distance", () => {
    expect(distanceMeters(0, 0, 0, 0)).toBe(0);
    expect(distanceMeters(0, 0, 1, 0)).toBeCloseTo(111195, -1);
  });

  it("gives today as YYYY-MM-DD", () => {
    expect(localToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
