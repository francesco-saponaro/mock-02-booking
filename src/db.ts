import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const assets = pgTable("assets", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  version: text("version").notNull(),
  seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
});

// In memory unless a data directory is given.
export async function createDb(dataDir?: string) {
  const db = drizzle(new PGlite(dataDir));
  await db.execute(sql`
    create table if not exists assets (
      id serial primary key,
      name text not null,
      version text not null,
      seen_at timestamptz not null default now()
    )
  `);
  return db;
}
