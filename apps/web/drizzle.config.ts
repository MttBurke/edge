import type { Config } from "drizzle-kit";

export default {
  schema: "./src/lib/db/schema.ts",
  dialect: "sqlite",
  out: "./drizzle/migrations",
  verbose: true,
  strict: true,
} satisfies Config;
