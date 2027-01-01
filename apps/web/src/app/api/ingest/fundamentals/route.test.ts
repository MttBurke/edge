import { describe, it, expect, beforeEach, afterEach } from "vitest";
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { setSqliteForTests } from "@/lib/db/client";
import { POST, GET } from "./route";

// Vitest runs with cwd = apps/web (where vitest.config.ts lives).
const MIGRATIONS_DIR = path.resolve(process.cwd(), "drizzle/migrations");

const BASE_PAYLOAD = {
  symbol: "aapl",
  provider: "sec_edgar",
  retrievedAt: 1700000000,
  reportDate: "2024-09-28",
  periodType: "10-K",
  fiscalYear: 2024,
  fiscalPeriod: "FY",
  sourceUrl:
    "https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0000320193",
  revenue: "391035000000",
  netIncome: "93736000000",
  totalAssets: "352755000000",
  totalLiabilities: "302083000000",
  shareholdersEquity: "50672000000",
  operatingCashFlow: "110543000000",
  sharesOutstanding: "15304284000",
  earningsPerShareBasic: "5.93",
};

function request(payload = BASE_PAYLOAD, token = "test-secret"): Request {
  return new Request("http://localhost/api/ingest/fundamentals", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
}

let db: Database.Database;

beforeEach(() => {
  process.env.INGESTION_API_TOKEN = "test-secret";
  db = new Database(":memory:");
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const f of files) {
    db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, f), "utf8"));
  }
  setSqliteForTests(db);
});

afterEach(() => {
  setSqliteForTests(null);
  db.close();
  delete process.env.INGESTION_API_TOKEN;
});

describe("POST /api/ingest/fundamentals", () => {
  it("ingests fundamentals, creating the instrument and a provenance run", async () => {
    const res = await POST(request());
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      ok: boolean;
      instrumentId: string;
      created: boolean;
      runId: string;
    };
    expect(json.ok).toBe(true);
    expect(json.created).toBe(true);
    expect(json.instrumentId).toBeTruthy();
    expect(json.runId).toBeTruthy();

    const inst = db
      .prepare(`SELECT id, symbol FROM instruments WHERE symbol = ?`)
      .get("AAPL") as { id: string; symbol: string };
    expect(inst.symbol).toBe("AAPL");

    const row = db
      .prepare(`SELECT * FROM fundamentals WHERE instrument_id = ?`)
      .get(inst.id) as Record<string, unknown>;
    expect(row.report_date).toBe("2024-09-28");
    expect(row.period_type).toBe("10-K");
    expect(row.fiscal_year).toBe(2024);
    expect(row.fiscal_period).toBe("FY");
    expect(row.provider).toBe("sec_edgar");
    expect(row.revenue).toBe("391035000000");
    expect(row.net_income).toBe("93736000000");
    expect(row.total_assets).toBe("352755000000");
    expect(row.earnings_per_share_basic).toBe("5.93");
    expect(row.source_url).toBe(BASE_PAYLOAD.sourceUrl);

    const run = db
      .prepare(`SELECT status FROM data_ingestion_runs WHERE id = ?`)
      .get(json.runId) as { status: string };
    expect(run.status).toBe("completed");
  });

  it("is idempotent: re-ingesting the same period upserts instead of duplicating", async () => {
    const firstJson = (await (await POST(request())).json()) as {
      instrumentId: string;
      created: boolean;
    };
    const secondJson = (await (await POST(request())).json()) as {
      instrumentId: string;
      created: boolean;
    };
    expect(firstJson.created).toBe(true);
    expect(secondJson.created).toBe(false);
    expect(secondJson.instrumentId).toBe(firstJson.instrumentId);
    const count = db
      .prepare(`SELECT COUNT(*) AS n FROM fundamentals WHERE instrument_id = ?`)
      .get(firstJson.instrumentId) as { n: number };
    expect(count.n).toBe(1); // still 1, not 2
  });

  it("updates metrics when re-ingesting a corrected figure for the same period", async () => {
    await POST(request());
    await POST(request({ ...BASE_PAYLOAD, revenue: "400000000000" }));
    const inst = db
      .prepare(`SELECT id FROM instruments WHERE symbol = ?`)
      .get("AAPL") as { id: string };
    const row = db
      .prepare(`SELECT revenue FROM fundamentals WHERE instrument_id = ?`)
      .get(inst.id) as { revenue: string };
    expect(row.revenue).toBe("400000000000");
  });

  it("rejects a missing bearer token with 401", async () => {
    const res = await POST(request(BASE_PAYLOAD, ""));
    expect(res.status).toBe(401);
  });

  it("rejects a wrong bearer token with 401", async () => {
    const res = await POST(request(BASE_PAYLOAD, "wrong-secret"));
    expect(res.status).toBe(401);
  });

  it("returns 400 with validation errors for an invalid payload", async () => {
    const res = await POST(request({ ...BASE_PAYLOAD, periodType: "8-K" }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.ok).toBe(false);
    expect(json.errors).toContain("periodType must be one of 10-K, 10-Q");
  });
});

describe("GET /api/ingest/fundamentals", () => {
  it("is not allowed", async () => {
    const res = await GET();
    expect(res.status).toBe(405);
  });
});
