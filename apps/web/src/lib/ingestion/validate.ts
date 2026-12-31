/**
 * Validation for the ingestion endpoint payload.
 *
 * The Python jobs POST validated data, but the server never trusts the client:
 * it re-validates every field. Prices are decimal strings (never floats), the
 * adjustment methodology must be one of the known values, and dates must be
 * ISO YYYY-MM-DD. Invalid payloads are rejected with a list of reasons rather
 * than partially stored or fabricated.
 */

export const VALID_ADJUSTMENTS = [
  "unadjusted",
  "split_adjusted",
  "dividend_adjusted",
  "unknown",
] as const;

export type Adjustment = (typeof VALID_ADJUSTMENTS)[number];

export interface BarInput {
  date: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: number | null;
  adjustment: string;
}

export interface PricePayload {
  symbol: string;
  provider: string;
  retrievedAt: number;
  adjustment: string;
  outputsize: string | null;
  note: string | null;
  bars: BarInput[];
}

/** A plain decimal string: optional sign, digits, optional fractional part. */
const DECIMAL_RE = /^-?\d+(\.\d+)?$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  payload?: PricePayload;
}

function isDecimalString(v: unknown): v is string {
  return typeof v === "string" && DECIMAL_RE.test(v);
}

function isValidAdjustment(v: unknown): v is Adjustment {
  return typeof v === "string" && (VALID_ADJUSTMENTS as readonly string[]).includes(v);
}

function isValidDate(v: unknown): v is string {
  if (typeof v !== "string" || !DATE_RE.test(v)) return false;
  // Reject impossible calendar dates too.
  const t = Date.parse(v + "T00:00:00Z");
  return !Number.isNaN(t);
}

export function validatePricePayload(input: unknown): ValidationResult {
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
  if (!isValidAdjustment(p.adjustment)) {
    errors.push(`adjustment must be one of ${VALID_ADJUSTMENTS.join(", ")}`);
  }
  if (!Array.isArray(p.bars) || p.bars.length === 0) {
    errors.push("bars must be a non-empty array");
  }

  const bars: BarInput[] = [];
  if (Array.isArray(p.bars)) {
    p.bars.forEach((raw, i) => {
      if (typeof raw !== "object" || raw === null) {
        errors.push(`bars[${i}] must be an object`);
        return;
      }
      const b = raw as Record<string, unknown>;
      if (!isValidDate(b.date)) errors.push(`bars[${i}].date must be ISO YYYY-MM-DD`);
      for (const field of ["open", "high", "low", "close"] as const) {
        if (!isDecimalString(b[field])) {
          errors.push(`bars[${i}].${field} must be a decimal string`);
        }
      }
      if (b.volume !== null && !(typeof b.volume === "number" && Number.isInteger(b.volume) && b.volume >= 0)) {
        errors.push(`bars[${i}].volume must be a non-negative integer or null`);
      }
      if (!isValidAdjustment(b.adjustment)) {
        errors.push(`bars[${i}].adjustment must be a known adjustment value`);
      }
      if (
        isValidDate(b.date) &&
        isDecimalString(b.open) &&
        isDecimalString(b.high) &&
        isDecimalString(b.low) &&
        isDecimalString(b.close) &&
        isValidAdjustment(b.adjustment)
      ) {
        bars.push({
          date: b.date,
          open: b.open as string,
          high: b.high as string,
          low: b.low as string,
          close: b.close as string,
          volume: (b.volume as number | null) ?? null,
          adjustment: b.adjustment as string,
        });
      }
    });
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
      adjustment: p.adjustment as string,
      outputsize: typeof p.outputsize === "string" ? p.outputsize : null,
      note: typeof p.note === "string" ? p.note : null,
      bars,
    },
  };
}
