/**
 * Validation for the fundamentals ingestion endpoint payload.
 *
 * The Python jobs POST validated data, but the server never trusts the client:
 * it re-validates every field. Monetary values are decimal strings (never
 * floats), dates must be ISO YYYY-MM-DD, and period_type must be 10-K or 10-Q.
 * Invalid payloads are rejected with a list of reasons rather than partially
 * stored or fabricated.
 */

export interface FundamentalPayload {
  symbol: string;
  provider: string;
  retrievedAt: number;
  reportDate: string;
  periodType: string;
  fiscalYear: number | null;
  fiscalPeriod: string | null;
  sourceUrl: string | null;
  revenue: string | null;
  netIncome: string | null;
  totalAssets: string | null;
  totalLiabilities: string | null;
  shareholdersEquity: string | null;
  operatingCashFlow: string | null;
  sharesOutstanding: string | null;
  earningsPerShareBasic: string | null;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  payload?: FundamentalPayload;
}

const DECIMAL_RE = /^-?\d+(\.\d+)?$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_PERIOD_TYPES = ["10-K", "10-Q"];

function isDecimalStringOrNull(v: unknown): v is string | null {
  return v === null || (typeof v === "string" && DECIMAL_RE.test(v));
}

function isValidDate(v: unknown): v is string {
  if (typeof v !== "string" || !DATE_RE.test(v)) return false;
  const t = Date.parse(v + "T00:00:00Z");
  return !Number.isNaN(t);
}

function isValidPeriodType(v: unknown): v is "10-K" | "10-Q" {
  return typeof v === "string" && VALID_PERIOD_TYPES.includes(v);
}

export function validateFundamentalPayload(input: unknown): ValidationResult {
  const errors: string[] = [];
  if (typeof input !== "object" || input === null) {
    return { ok: false, errors: ["Body must be a JSON object"] };
  }
  const p = input as Record<string, unknown>;

  if (typeof p.symbol !== "string" || !p.symbol.trim()) {
    errors.push("symbol must be a non-empty string");
  }
  if (typeof p.provider !== "string" || !p.provider.trim()) {
    errors.push("provider must be a non-empty string");
  }
  if (typeof p.retrievedAt !== "number" || !Number.isFinite(p.retrievedAt)) {
    errors.push("retrievedAt must be a finite number (UTC Unix seconds)");
  }
  if (!isValidDate(p.reportDate)) {
    errors.push("reportDate must be ISO YYYY-MM-DD");
  }
  if (!isValidPeriodType(p.periodType)) {
    errors.push(`periodType must be one of ${VALID_PERIOD_TYPES.join(", ")}`);
  }
  for (const field of [
    "revenue", "netIncome", "totalAssets", "totalLiabilities",
    "shareholdersEquity", "operatingCashFlow", "sharesOutstanding",
    "earningsPerShareBasic",
  ] as const) {
    if (!isDecimalStringOrNull(p[field])) {
      errors.push(`p.${field} must be a decimal string or null`);
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors: errors.slice(0, 50) };
  }

  return {
    ok: true,
    errors: [],
    payload: {
      symbol: (p.symbol as string).trim().toUpperCase(),
      provider: p.provider as string,
      retrievedAt: p.retrievedAt as number,
      reportDate: p.reportDate as string,
      periodType: p.periodType as "10-K" | "10-Q",
      fiscalYear:
        typeof p.fiscalYear === "number" && Number.isFinite(p.fiscalYear)
          ? Math.floor(p.fiscalYear)
          : null,
      fiscalPeriod:
        typeof p.fiscalPeriod === "string" ? p.fiscalPeriod : null,
      sourceUrl:
        typeof p.sourceUrl === "string" ? p.sourceUrl : null,
      revenue: (p.revenue as string | null) ?? null,
      netIncome: (p.netIncome as string | null) ?? null,
      totalAssets: (p.totalAssets as string | null) ?? null,
      totalLiabilities: (p.totalLiabilities as string | null) ?? null,
      shareholdersEquity: (p.shareholdersEquity as string | null) ?? null,
      operatingCashFlow: (p.operatingCashFlow as string | null) ?? null,
      sharesOutstanding: (p.sharesOutstanding as string | null) ?? null,
      earningsPerShareBasic: (p.earningsPerShareBasic as string | null) ?? null,
    },
  };
}
