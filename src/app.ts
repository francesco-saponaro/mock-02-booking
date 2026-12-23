import { Hono } from "hono";
import { z } from "zod";
import { bookings, type Db } from "./db.js";
import { freeSlots } from "./slots.js";

const bookingRequest = z.object({
  doctorId: z.number().int().positive(),
  startsAt: z.iso.datetime({ offset: true }),
  patient: z.string().trim().min(1).max(200),
});

const clinicDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" });

// Postgres reports a unique constraint violation as 23505. Drizzle wraps the driver's error, so look at the cause too.
function isUniqueViolation(error: unknown): boolean {
  for (let current = error; current instanceof Object; current = (current as { cause?: unknown }).cause) {
    if ("code" in current && current.code === "23505") return true;
  }
  return false;
}

export function createApp({ db, now }: { db: Db; now: () => Date }) {
  const app = new Hono();

  app.get("/health", (c) => c.json({ status: "ok" }));

  app.post("/bookings", async (c) => {
    const body: unknown = await c.req.json().catch(() => undefined);
    const parsed = bookingRequest.safeParse(body);
    if (!parsed.success) return c.json({ error: "Send doctorId, startsAt and patient." }, 400);

    // A bookable time is one freeSlots would offer on an empty day: whether it is free is left to the database.
    const startsAt = new Date(parsed.data.startsAt);
    const allowed = freeSlots(clinicDay.format(startsAt), [], now());
    if (!allowed.some((slot) => slot.getTime() === startsAt.getTime())) {
      return c.json({ error: "Pick a future half hour, Monday to Friday, 9:00 to 17:00 Paris time." }, 400);
    }

    try {
      const [booking] = await db
        .insert(bookings)
        .values({ doctorId: parsed.data.doctorId, startsAt, patient: parsed.data.patient })
        .returning();
      return c.json(booking, 201);
    } catch (error) {
      if (isUniqueViolation(error)) return c.json({ error: "This slot is already booked." }, 409);
      throw error;
    }
  });

  return app;
}
