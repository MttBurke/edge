import { describe, expect, it } from "vitest";
import { formatMoney, multiplyDecimals } from "./format-money";

describe("formatMoney", () => {
  it("formats positive USD minor units", () => {
    expect(formatMoney(22130, "USD")).toBe("$221.30");
  });

  it("formats positive GBP minor units", () => {
    expect(formatMoney(100000, "GBP")).toBe("£1,000.00");
  });

  it("formats negative amounts with a minus sign", () => {
    expect(formatMoney(-110650, "USD")).toBe("-$1,106.50");
  });

  it("formats zero", () => {
    expect(formatMoney(0, "GBP")).toBe("£0.00");
  });

  it("handles sub-cent rounding down by truncating minor fraction", () => {
    // 5 minor units -> $0.05
    expect(formatMoney(5, "USD")).toBe("$0.05");
  });

  it("falls back to currency code when symbol unknown", () => {
    expect(formatMoney(100, "XXX")).toBe("XXX1.00");
  });
});

describe("multiplyDecimals", () => {
  it("multiplies two decimal strings without float drift", () => {
    expect(multiplyDecimals("5.00", "221.30")).toBe("1106.5000");
  });

  it("handles whole numbers", () => {
    expect(multiplyDecimals("3", "4")).toBe("12");
  });

  it("handles fractional results", () => {
    expect(multiplyDecimals("1.5", "2.5")).toBe("3.75");
  });

  it("handles small decimals", () => {
    expect(multiplyDecimals("0.1", "0.1")).toBe("0.01");
  });
});
