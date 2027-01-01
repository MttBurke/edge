import { describe, it, expect } from "vitest";
import { validateFundamentalPayload } from "./validate-fundamentals";
import type { FundamentalPayload } from "./validate-fundamentals";

function validPayload(over: Partial<FundamentalPayload> = {}): FundamentalPayload {
  return {
    symbol: "aapl",
    provider: "sec_edgar",
    retrievedAt: 1700000000,
    reportDate: "2024-09-28",
    periodType: "10-K",
    fiscalYear: 2024,
    fiscalPeriod: "FY",
    sourceUrl: "https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0000320193",
    revenue: "391035000000",
    netIncome: "93736000000",
    totalAssets: "352755000000",
    totalLiabilities: "302083000000",
    shareholdersEquity: "50672000000",
    operatingCashFlow: "110543000000",
    sharesOutstanding: "15304284000",
    earningsPerShareBasic: "5.93",
    ...over,
  };
}

describe("validateFundamentalPayload", () => {
  it("accepts a valid payload and normalises the symbol", () => {
    const r = validateFundamentalPayload(validPayload());
    expect(r.ok).toBe(true);
    expect(r.payload?.symbol).toBe("AAPL");
    expect(r.payload?.revenue).toBe("391035000000");
  });

  it("normalises null fiscal/metric fields", () => {
    const r = validateFundamentalPayload(
      validPayload({
        fiscalYear: null,
        fiscalPeriod: null,
        sourceUrl: null,
        revenue: null,
        netIncome: null,
        totalAssets: null,
        totalLiabilities: null,
        shareholdersEquity: null,
        operatingCashFlow: null,
        sharesOutstanding: null,
        earningsPerShareBasic: null,
      })
    );
    expect(r.ok).toBe(true);
    expect(r.payload?.fiscalYear).toBeNull();
    expect(r.payload?.fiscalPeriod).toBeNull();
    expect(r.payload?.sourceUrl).toBeNull();
    expect(r.payload?.revenue).toBeNull();
  });

  it("rejects a non-object body", () => {
    const r = validateFundamentalPayload("nope");
    expect(r.ok).toBe(false);
    expect(r.errors).toContain("Body must be a JSON object");
  });

  it("rejects missing or empty symbol / provider", () => {
    const r1 = validateFundamentalPayload(validPayload({ symbol: "  " }));
    expect(r1.ok).toBe(false);
    expect(r1.errors).toContain("symbol must be a non-empty string");

    const r2 = validateFundamentalPayload(validPayload({ provider: "" }));
    expect(r2.ok).toBe(false);
    expect(r2.errors).toContain("provider must be a non-empty string");
  });

  it("rejects invalid retrievedAt", () => {
    const r = validateFundamentalPayload(
      validPayload({ retrievedAt: "not-a-number" as unknown as number })
    );
    expect(r.ok).toBe(false);
    expect(r.errors).toContain("retrievedAt must be a finite number (UTC Unix seconds)");
  });

  it("rejects bad reportDate", () => {
    const r = validateFundamentalPayload(validPayload({ reportDate: "2024-13-40" }));
    expect(r.ok).toBe(false);
    expect(r.errors).toContain("reportDate must be ISO YYYY-MM-DD");
  });

  it("rejects period types other than 10-K / 10-Q", () => {
    const r = validateFundamentalPayload(validPayload({ periodType: "8-K" }));
    expect(r.ok).toBe(false);
    expect(r.errors).toContain("periodType must be one of 10-K, 10-Q");
  });

  it("rejects non-decimal metric strings", () => {
    const r = validateFundamentalPayload(validPayload({ revenue: "391.035 billion" }));
    expect(r.ok).toBe(false);
    expect(r.errors).toContain("p.revenue must be a decimal string or null");
  });

  it("rejects float metrics", () => {
    const r = validateFundamentalPayload(validPayload({ netIncome: 93736000000 as unknown as string }));
    expect(r.ok).toBe(false);
    expect(r.errors).toContain("p.netIncome must be a decimal string or null");
  });

  it("caps the error list at 50", () => {
    const bad: Record<string, unknown> = {};
    const r = validateFundamentalPayload(bad);
    expect(r.ok).toBe(false);
    expect(r.errors.length).toBeLessThanOrEqual(50);
  });
});
