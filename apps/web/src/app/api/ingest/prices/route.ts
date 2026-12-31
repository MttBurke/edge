import { isAuthorized } from "@/lib/ingestion/auth";
import { validatePricePayload } from "@/lib/ingestion/validate";
import { ingestPriceSeries } from "@/lib/ingestion/store";

/**
 * Authenticated market-data ingestion endpoint.
 *
 * The Python jobs (analysis/) POST validated daily OHLCV here; this route owns
 * the only database write path for ingested prices. The DB write secret never
 * touches the browser. Data is upserted idempotently and never fabricated.
 *
 * POST /api/ingest/prices
 *   Authorization: Bearer <INGESTION_API_TOKEN>
 *   Body: PricePayload (see lib/ingestion/validate.ts)
 *
 * Responses:
 *   200  { ok: true, ...ingestResult }
 *   401  missing/invalid token, or ingestion not configured
 *   400  validation failed (errors listed)
 *   405  wrong method
 */

export async function POST(request: Request) {
  if (!isAuthorized(request)) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { ok: false, error: "Request body must be valid JSON" },
      { status: 400 }
    );
  }

  const validation = validatePricePayload(body);
  if (!validation.ok || !validation.payload) {
    return Response.json(
      { ok: false, error: "Validation failed", errors: validation.errors },
      { status: 400 }
    );
  }

  try {
    const result = ingestPriceSeries(validation.payload);
    return Response.json({ ok: true, ...result }, { status: 200 });
  } catch (err) {
    // Record nothing fabricated; surface the failure.
    const message = err instanceof Error ? err.message : "Ingestion failed";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}

export function GET() {
  return Response.json(
    { ok: false, error: "Method not allowed. POST a PricePayload." },
    { status: 405 }
  );
}
