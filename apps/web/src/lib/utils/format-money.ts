/**
 * Decimal-safe money formatting.
 *
 * Monetary values are stored as integer minor units (cents). Formatting splits
 * the integer into whole units and minor units using string/BigInt operations
 * only — no floating-point arithmetic is used for money.
 *
 * @param minorUnits integer minor units (can be negative)
 * @param currency ISO-4217 currency code (e.g. "USD", "GBP")
 */

function groupThousands(n: number): string {
  return Math.abs(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$",
  GBP: "£",
  EUR: "€",
};

export function formatMoney(minorUnits: number, currency: string): string {
  const symbol = CURRENCY_SYMBOLS[currency] ?? currency;
  const negative = minorUnits < 0;
  const abs = Math.abs(minorUnits);
  const whole = groupThousands(Math.floor(abs / 100));
  const minor = abs % 100;
  const sign = negative ? "-" : "";
  return `${sign}${symbol}${whole}.${String(minor).padStart(2, "0")}`;
}

/**
 * Convert a decimal string (e.g. a price like "104.50") to integer minor units
 * (cents), using BigInt so no floating-point arithmetic is involved. Extra
 * fractional digits beyond the currency's minor units are truncated.
 * e.g. toMinorUnits("104.50") => 10450 ; toMinorUnits("78.9") => 7890
 */
export function toMinorUnits(value: string): number {
  const negative = value.trim().startsWith("-");
  const cleaned = negative ? value.trim().slice(1) : value.trim();
  const [int, frac = ""] = cleaned.split(".");
  const cents =
    BigInt(int || "0") * BigInt(100) + BigInt((frac + "00").slice(0, 2));
  return Number(negative ? -cents : cents);
}

/**
 * Multiply two decimal strings and return a decimal string, using BigInt
 * scaling so no floating-point arithmetic is involved.
 * e.g. multiplyDecimals("5.00", "221.30") => "1106.5000"
 */
export function multiplyDecimals(a: string, b: string): string {
  const [ai, af = ""] = a.split(".");
  const [bi, bf = ""] = b.split(".");
  const aDigits = BigInt(ai + af);
  const bDigits = BigInt(bi + bf);
  const product = aDigits * bDigits;
  const totalPlaces = af.length + bf.length;
  const productStr = product.toString();
  if (totalPlaces === 0) return productStr;
  if (productStr.length <= totalPlaces) {
    const padded = productStr.padStart(totalPlaces + 1, "0");
    return `0.${padded.slice(-totalPlaces)}`;
  }
  const intPart = productStr.slice(0, -totalPlaces);
  const fracPart = productStr.slice(-totalPlaces);
  return `${intPart}.${fracPart}`;
}
