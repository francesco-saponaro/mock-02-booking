import { readFile } from "node:fs/promises";
import { z } from "zod";
import type { Model } from "./model.js";
import { offeredSlots, suggestSlot, type DoctorSlots, type Suggestion } from "./suggest.js";

export const PASS_MARK = 0.9;

const instant = z.iso.datetime().transform((value) => new Date(value));

const evalSetSchema = z.object({
  now: instant,
  days: z.array(z.iso.date()),
  doctors: z.array(z.object({ id: z.number().int(), name: z.string().min(1) })),
  bookings: z.array(z.object({ doctorId: z.number().int(), startsAt: instant })),
  cases: z.array(
    z.object({
      message: z.string().min(1),
      expected: z.object({ doctorId: z.number().int(), startsAt: instant }).nullable(),
      why: z.string().min(1).optional(),
    }),
  ),
});

export type EvalSet = z.infer<typeof evalSetSchema>;
export type EvalCase = EvalSet["cases"][number];

export async function loadEvalSet(
  path = new URL("../../evals/booking-requests.json", import.meta.url),
): Promise<EvalSet> {
  return evalSetSchema.parse(JSON.parse(await readFile(path, "utf8")));
}

/** The free slots the assistant is offered in the eval: the set's doctors, bookings and days, at its `now`. */
export function offeredFor(set: EvalSet): DoctorSlots[] {
  return offeredSlots(set);
}

function isRight(expected: EvalCase["expected"], got: Suggestion): boolean {
  if (expected === null) return got.status !== "suggested";
  return (
    got.status === "suggested" &&
    got.doctorId === expected.doctorId &&
    got.startsAt.getTime() === expected.startsAt.getTime()
  );
}

/** Runs every message through suggestSlot, with the same checks as production, and scores the share it got right. */
export async function scoreModel(model: Model, set: EvalSet) {
  const options = offeredFor(set);
  const mistakes: { case: EvalCase; got: Suggestion }[] = [];
  for (const c of set.cases) {
    const got = await suggestSlot(c.message, { model, options });
    if (!isRight(c.expected, got)) mistakes.push({ case: c, got });
  }
  return { score: (set.cases.length - mistakes.length) / set.cases.length, mistakes };
}
