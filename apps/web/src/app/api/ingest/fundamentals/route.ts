import { isAuthorized } from "@/lib/ingestion/auth";
import { validateFundamentalPayload } from "@/lib/ingestion/validate-fundamentals";
import { ingestFundamentals } from "@/lib/ingestion/store";

/**
 * Authenticated fundamental-data ingestion endpoint.
 *
 * The Python jobs (analysis/) POST validated SEC EDGAR fundamentals here;
 * this route owns the database write path for ingested fundamentals. The DB
 * write secret never touches the browser. Data is upserted idempotently and
 * never fabricated.
 *
 * POST /api/ingest/fundamentals
 *   Authorization: Bearer <INGESTION_API_TOKEN>
 *   Body: FundamentalPayload (see lib/ingestion/validate-fundamentals.ts)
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

  const validation = validateFundamentalPayload(body);
  if (!validation.ok || !validation.payload) {
    return Response.json(
      { ok: false, error: "Validation failed", errors: validation.errors },
      { status: 400 }
    );
  }

  try {
    const result = ingestFundamentals(validation.payload);
    return Response.json({ ok: true, ...result }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Ingestion failed";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}

export function GET() {
  return Response.json(
    { ok: false, error: "Method not allowed. POST a FundamentalPayload." },
    { status: 405 }
  );
}
