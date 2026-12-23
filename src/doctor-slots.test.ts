import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { bookings, createDb, doctors, type Db } from "./db.js";

// Friday 1 January 2027, so every slot on the test day is in the future.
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

// Monday 4 January 2027: slots from 9:00 to 16:30 Paris time, 08:00 to 15:30 UTC.
const day = "2027-01-04";

describe("GET /doctors/:id/slots", () => {
  it("lists every slot of an empty day", async () => {
    const res = await app.request(`/doctors/${doctorId}/slots?date=${day}`);

    expect(res.status).toBe(200);
    const body = (await res.json()) as { slots: string[] };
    expect(body.slots).toHaveLength(16);
    expect(body.slots[0]).toBe("2027-01-04T08:00:00.000Z");
  });

  it("leaves out a booked slot", async () => {
    await db.insert(bookings).values({ doctorId, startsAt: new Date("2027-01-04T09:00:00Z"), patient: "Patient A" });

    const res = await app.request(`/doctors/${doctorId}/slots?date=${day}`);

    expect(res.status).toBe(200);
    const body = (await res.json()) as { slots: string[] };
    expect(body.slots).toHaveLength(15);
    expect(body.slots).not.toContain("2027-01-04T09:00:00.000Z");
  });

  it("keeps a slot another doctor has booked", async () => {
    const [, other] = await db.select().from(doctors);
    if (!other) throw new Error("expected two seeded doctors");
    await db.insert(bookings).values({ doctorId: other.id, startsAt: new Date("2027-01-04T09:00:00Z"), patient: "Patient A" });

    const res = await app.request(`/doctors/${doctorId}/slots?date=${day}`);

    const body = (await res.json()) as { slots: string[] };
    expect(body.slots).toContain("2027-01-04T09:00:00.000Z");
  });

  it.each([
    ["missing", ""],
    ["not a date", "?date=tomorrow"],
    ["in another format", "?date=04/01/2027"],
    ["with no such month", "?date=2027-13-01"],
    ["with no such day", "?date=2027-02-30"],
  ])("answers 400 for a date %s", async (_case, query) => {
    const res = await app.request(`/doctors/${doctorId}/slots${query}`);

    expect(res.status).toBe(400);
  });

  it("answers 400 for a doctor id that is not a number", async () => {
    const res = await app.request(`/doctors/abc/slots?date=${day}`);

    expect(res.status).toBe(400);
  });

  it("answers 404 for an unknown doctor", async () => {
    const res = await app.request(`/doctors/9999/slots?date=${day}`);

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "No doctor with this id." });
  });
});
