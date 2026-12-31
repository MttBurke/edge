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

let _sqlite: Database.Database | null = null;
let _db: ReturnType<typeof drizzle> | null = null;

/** Raw better-sqlite3 connection, used for plain-SQL queries in queries.ts. */
export function getSqlite(dbPath: string = "dev.db") {
  if (_sqlite) return _sqlite;
  _sqlite = new Database(dbPath);
  return _sqlite;
}

/** Drizzle instance wrapping the sqlite connection. */
export function getDb(dbPath: string = "dev.db") {
  if (_db) return _db;
  _db = drizzle(getSqlite(dbPath), { schema });
  return _db;
}

/**
 * Test hook: replace the cached connection (e.g. with a temp in-memory DB) and
 * clear the Drizzle wrapper. Not used in production code paths.
 */
export function setSqliteForTests(conn: Database.Database | null) {
  _sqlite = conn;
  _db = null;
}

export { schema };
