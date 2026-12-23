import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { assets, bookings, createDb, doctors } from "./db.js";

describe("createDb", () => {
  it("stores an asset and reads it back", async () => {
    const db = await createDb();

    await db.insert(assets).values({ name: "logo", version: "1.0.0" });
    const rows = await db.select().from(assets).where(eq(assets.name, "logo"));

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "logo", version: "1.0.0" });
    expect(rows[0]?.seenAt).toBeInstanceOf(Date);
  });
});

describe("doctors and bookings", () => {
  const startsAt = new Date("2027-01-04T09:00:00Z");

  it("seeds two doctors", async () => {
    const db = await createDb();

    const rows = await db.select().from(doctors);

    expect(rows).toHaveLength(2);
  });

  it("refuses the same doctor and start time twice with error 23505", async () => {
    const db = await createDb();
    const [doctor] = await db.select().from(doctors);
    if (!doctor) throw new Error("no seeded doctor");
    const booking = { doctorId: doctor.id, startsAt, patient: "Patient A" };

    await db.insert(bookings).values(booking);
    const second = db.insert(bookings).values({ ...booking, patient: "Patient B" });

    await expect(second).rejects.toMatchObject({ cause: { code: "23505" } });
    expect(await db.select().from(bookings)).toHaveLength(1);
  });

  it("lets two doctors take the same start time", async () => {
    const db = await createDb();
    const [first, second] = await db.select().from(doctors);
    if (!first || !second) throw new Error("expected two seeded doctors");

    await db.insert(bookings).values([
      { doctorId: first.id, startsAt, patient: "Patient A" },
      { doctorId: second.id, startsAt, patient: "Patient B" },
    ]);

    expect(await db.select().from(bookings)).toHaveLength(2);
  });
});
