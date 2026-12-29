import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import * as schema from "./schema";

/**
 * Create a Drizzle instance backed by a local SQLite file (better-sqlite3)
 * for development. In production on Cloudflare, use `drizzle(d1Binding)` from
 * `drizzle-orm/d1` instead — see the deployment notes in README.md.
 *
 * Never expose database write credentials to the browser; this client is used
 * only in server-side code (API routes, ingestion jobs, page loaders).
 */

let _db: ReturnType<typeof drizzle> | null = null;

export function getDb(dbPath: string = "dev.db") {
  if (_db) return _db;
  const sqlite = new Database(dbPath);
  _db = drizzle(sqlite, { schema });
  return _db;
}

export { schema };
