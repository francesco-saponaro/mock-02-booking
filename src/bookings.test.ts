import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { createDb, doctors } from "./db.js";

// Friday 1 January 2027, so every slot used below is in the future.
const now = () => new Date("2027-01-01T08:00:00Z");

let app: ReturnType<typeof createApp>;
let doctorId: number;

beforeEach(async () => {
  const db = await createDb();
  const [doctor] = await db.select().from(doctors);
  if (!doctor) throw new Error("no seeded doctor");
  doctorId = doctor.id;
  app = createApp({ db, now });
});

function book(body: unknown) {
  return app.request("/bookings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// Monday 4 January 2027, 10:00 Paris time.
const slot = "2027-01-04T09:00:00.000Z";

describe("POST /bookings", () => {
  it("creates a booking with 201", async () => {
    const res = await book({ doctorId, startsAt: slot, patient: "Patient A" });

    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ doctorId, startsAt: slot, patient: "Patient A" });
  });

  it("answers 409 when the slot is already taken", async () => {
    await book({ doctorId, startsAt: slot, patient: "Patient A" });

    const res = await book({ doctorId, startsAt: slot, patient: "Patient B" });

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "This slot is already booked." });
  });

  it.each([
    ["not on the hour or half hour", "2027-01-04T09:15:00Z"],
    ["at closing time", "2027-01-04T16:00:00Z"],
    ["before opening", "2027-01-04T07:30:00Z"],
    ["on a Saturday", "2027-01-02T09:00:00Z"],
    ["in the past", "2026-12-28T09:00:00Z"],
    ["not a date", "tomorrow at ten"],
  ])("answers 400 for a time %s", async (_case, startsAt) => {
    const res = await book({ doctorId, startsAt, patient: "Patient A" });

    expect(res.status).toBe(400);
  });

  it("gives one 201 and one 409 when two requests race for the same slot", async () => {
    const responses = await Promise.all([
      book({ doctorId, startsAt: slot, patient: "Patient A" }),
      book({ doctorId, startsAt: slot, patient: "Patient B" }),
    ]);

    expect(responses.map((res) => res.status).sort()).toEqual([201, 409]);
  });
});
