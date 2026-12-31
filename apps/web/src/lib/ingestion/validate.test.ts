import { describe, it, expect } from "vitest";
import { validatePricePayload } from "./validate";

function validBar(over: Record<string, unknown> = {}) {
  return {
    date: "2024-01-03",
    open: "100.0",
    high: "105.0",
    low: "99.0",
    close: "104.0",
    volume: 1000,
    adjustment: "unadjusted",
    ...over,
  };
}

function validPayload(over: Record<string, unknown> = {}) {
  return {
    symbol: "vod",
    provider: "alpha_vantage",
    retrievedAt: 1704067200,
    adjustment: "unadjusted",
    outputsize: "compact",
    note: "free tier",
    bars: [validBar()],
    ...over,
  };
}

describe("validatePricePayload", () => {
  it("accepts a valid payload and normalises symbol", () => {
    const r = validatePricePayload(validPayload());
    expect(r.ok).toBe(true);
    expect(r.payload?.symbol).toBe("VOD"); // upper-cased
    expect(r.payload?.bars[0].close).toBe("104.0");
  });

  it("rejects a non-object body", () => {
    const r = validatePricePayload("nope");
    expect(r.ok).toBe(false);
  });

  it("rejects missing/empty symbol", () => {
    const r = validatePricePayload(validPayload({ symbol: "  " }));
    expect(r.ok).toBe(false);
    expect(r.errors?.join(" ")).toMatch(/symbol/);
  });

  it("rejects float prices (must be decimal strings)", () => {
    const r = validatePricePayload(
      validPayload({ bars: [validBar({ close: 104.5 })] })
    );
    expect(r.ok).toBe(false);
    expect(r.errors?.join(" ")).toMatch(/decimal string/);
  });

  it("rejects unknown adjustment", () => {
    const r = validatePricePayload(
      validPayload({ bars: [validBar({ adjustment: "fabricated" })] })
    );
    expect(r.ok).toBe(false);
  });

  it("rejects bad dates", () => {
    const r = validatePricePayload(
      validPayload({ bars: [validBar({ date: "2024-13-40" })] })
    );
    expect(r.ok).toBe(false);
  });

  it("rejects empty bars", () => {
    const r = validatePricePayload(validPayload({ bars: [] }));
    expect(r.ok).toBe(false);
  });

  it("allows null volume", () => {
    const r = validatePricePayload(
      validPayload({ bars: [validBar({ volume: null })] })
    );
    expect(r.ok).toBe(true);
    expect(r.payload?.bars[0].volume).toBeNull();
  });

  it("rejects negative volume", () => {
    const r = validatePricePayload(
      validPayload({ bars: [validBar({ volume: -5 })] })
    );
    expect(r.ok).toBe(false);
  });

  it("accepts negative prices (decimal string with sign)", () => {
    // Rare but valid input; must not be rejected for being a string.
    const r = validatePricePayload(
      validPayload({ bars: [validBar({ close: "-1.50" })] })
    );
    expect(r.ok).toBe(true);
  });
});
