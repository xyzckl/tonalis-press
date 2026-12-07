import { describe, expect, it } from "vitest";
import { formatLocalDateInputValue } from "../src/shared/date";

describe("local date input values", () => {
  it("uses the browser-local calendar date instead of the previous UTC date", () => {
    const localMidnight = new Date(2026, 11, 7, 0, 15);
    expect(formatLocalDateInputValue(localMidnight)).toBe("2026-12-07");
  });
});
