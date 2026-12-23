import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { bookings, createDb, doctors, type Db } from "./db.js";

// Friday 1 January 2027, so every slot used below is in the future.
const now = () => new Date("2027-01-01T08:00:00Z");

let db: Db;
let app: ReturnType<typeof createApp>;
let doctorId: number;

beforeEach(async () => {
  db = await createDb();
  const [doctor] = await db.select().from(doctors);
  if (!doctor) throw new Error("no seeded doctor");
  doctorId = doctor.id;
  app = createApp({ db, now });
});

function book(body: unknown, key?: string) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (key !== undefined) headers["Idempotency-Key"] = key;
  return app.request("/bookings", { method: "POST", headers, body: JSON.stringify(body) });
}

// Monday 4 January 2027, 10:00 and 10:30 Paris time.
const slot = "2027-01-04T09:00:00.000Z";
const nextSlot = "2027-01-04T09:30:00.000Z";

describe("POST /bookings with an Idempotency-Key", () => {
  it("returns the same booking when a request is retried with the same key", async () => {
    const first = await book({ doctorId, startsAt: slot, patient: "Patient A" }, "key-1");
    const retry = await book({ doctorId, startsAt: slot, patient: "Patient A" }, "key-1");

    expect(first.status).toBe(201);
    expect(retry.status).toBe(201);
    expect(await retry.json()).toEqual(await first.json());
    expect(await db.select().from(bookings)).toHaveLength(1);
  });

  it("returns the same booking when two requests with the same key arrive at once", async () => {
    const responses = await Promise.all([
      book({ doctorId, startsAt: slot, patient: "Patient A" }, "key-1"),
      book({ doctorId, startsAt: slot, patient: "Patient A" }, "key-1"),
    ]);

    expect(responses.map((res) => res.status)).toEqual([201, 201]);
    const [a, b] = await Promise.all(responses.map((res) => res.json()));
    expect(a).toEqual(b);
    expect(await db.select().from(bookings)).toHaveLength(1);
  });

  it("answers 422 when a key is reused for a different booking", async () => {
    await book({ doctorId, startsAt: slot, patient: "Patient A" }, "key-1");

    const res = await book({ doctorId, startsAt: nextSlot, patient: "Patient A" }, "key-1");

    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "This Idempotency-Key was already used for a different booking." });
    expect(await db.select().from(bookings)).toHaveLength(1);
  });

  it("still answers 409 when a different key asks for a taken slot", async () => {
    await book({ doctorId, startsAt: slot, patient: "Patient A" }, "key-1");

    const res = await book({ doctorId, startsAt: slot, patient: "Patient B" }, "key-2");

    expect(res.status).toBe(409);
  });

  it.each([
    ["empty", ""],
    ["too long", "k".repeat(256)],
  ])("answers 400 for a key that is %s", async (_case, key) => {
    const res = await book({ doctorId, startsAt: slot, patient: "Patient A" }, key);

    expect(res.status).toBe(400);
    expect(await db.select().from(bookings)).toHaveLength(0);
  });
});
