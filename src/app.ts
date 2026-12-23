import { and, eq, gte, lte } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { bookings, doctors, type Db } from "./db.js";
import { freeSlots } from "./slots.js";

const bookingRequest = z.object({
  doctorId: z.number().int().positive(),
  startsAt: z.iso.datetime({ offset: true }),
  patient: z.string().trim().min(1).max(200),
});

const idempotencyKey = z.string().min(1).max(255);

const bookingColumns = {
  id: bookings.id,
  doctorId: bookings.doctorId,
  startsAt: bookings.startsAt,
  patient: bookings.patient,
};

const slotsRequest = z.object({
  id: z.coerce.number().int().positive(),
  date: z.iso.date(),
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

  app.get("/doctors/:id/slots", async (c) => {
    const parsed = slotsRequest.safeParse({ id: c.req.param("id"), date: c.req.query("date") });
    if (!parsed.success) return c.json({ error: "Send a doctor id and a date as YYYY-MM-DD." }, 400);
    const { id, date } = parsed.data;

    const [doctor] = await db.select({ id: doctors.id }).from(doctors).where(eq(doctors.id, id));
    if (!doctor) return c.json({ error: "No doctor with this id." }, 404);

    // Only the bookings between the day's first and last opening slot can hide a slot.
    const opening = freeSlots(date, [], new Date(0));
    const first = opening[0];
    const last = opening.at(-1);
    const booked =
      first && last
        ? await db
            .select({ startsAt: bookings.startsAt })
            .from(bookings)
            .where(and(eq(bookings.doctorId, id), gte(bookings.startsAt, first), lte(bookings.startsAt, last)))
        : [];

    const slots = freeSlots(date, booked.map((booking) => booking.startsAt), now());
    return c.json({ doctorId: id, date, slots: slots.map((slot) => slot.toISOString()) });
  });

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

    const key = c.req.header("Idempotency-Key");
    if (key !== undefined && !idempotencyKey.safeParse(key).success) {
      return c.json({ error: "Send an Idempotency-Key of 1 to 255 characters." }, 400);
    }
    const request = { doctorId: parsed.data.doctorId, startsAt, patient: parsed.data.patient };

    // A retry: answer with the booking this key already made, as long as it asks for the same booking.
    const replay = async (existingKey: string) => {
      const [existing] = await db.select(bookingColumns).from(bookings).where(eq(bookings.idempotencyKey, existingKey));
      if (!existing) return undefined;
      const same =
        existing.doctorId === request.doctorId &&
        existing.startsAt.getTime() === request.startsAt.getTime() &&
        existing.patient === request.patient;
      return same
        ? c.json(existing, 201)
        : c.json({ error: "This Idempotency-Key was already used for a different booking." }, 422);
    };

    if (key !== undefined) {
      const replayed = await replay(key);
      if (replayed) return replayed;
    }

    try {
      const [booking] = await db
        .insert(bookings)
        .values({ ...request, idempotencyKey: key })
        .returning(bookingColumns);
      return c.json(booking, 201);
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // Two requests with the same key can both get past the lookup above: the one that lost the insert replays.
      const replayed = key === undefined ? undefined : await replay(key);
      return replayed ?? c.json({ error: "This slot is already booked." }, 409);
    }
  });

  return app;
}
