import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { integer, pgTable, serial, text, timestamp, unique } from "drizzle-orm/pg-core";

export const assets = pgTable("assets", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  version: text("version").notNull(),
  seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
});

export const doctors = pgTable("doctors", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
});

export const bookings = pgTable(
  "bookings",
  {
    id: serial("id").primaryKey(),
    doctorId: integer("doctor_id")
      .notNull()
      .references(() => doctors.id),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    patient: text("patient").notNull(),
    // Set when the client sends an Idempotency-Key: a retry with the same key finds this booking.
    idempotencyKey: text("idempotency_key").unique("bookings_idempotency_key"),
  },
  // The database, not the app, refuses a double booking: two requests racing for one slot can't both win.
  (table) => [unique("bookings_doctor_starts_at").on(table.doctorId, table.startsAt)],
);

export type Db = Awaited<ReturnType<typeof createDb>>;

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
  await db.execute(sql`
    create table if not exists doctors (
      id serial primary key,
      name text not null
    )
  `);
  await db.execute(sql`
    create table if not exists bookings (
      id serial primary key,
      doctor_id integer not null references doctors (id),
      starts_at timestamptz not null,
      patient text not null,
      idempotency_key text constraint bookings_idempotency_key unique,
      constraint bookings_doctor_starts_at unique (doctor_id, starts_at)
    )
  `);
  // Seed only an empty table, so reopening a database on disk doesn't add the doctors again.
  await db.execute(sql`
    insert into doctors (name)
    select name from (values ('Dr Martin'), ('Dr Bernard')) as seed (name)
    where not exists (select 1 from doctors)
  `);
  return db;
}
