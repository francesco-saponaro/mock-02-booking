import { describe, expect, it } from "vitest";
import { loadEvalSet, offeredFor, PASS_MARK, scoreModel, type EvalCase } from "../src/assistant/eval.js";
import type { Model } from "../src/assistant/model.js";
import { createDb, doctors } from "../src/db.js";

const set = await loadEvalSet();
const options = offeredFor(set);

// A fake model that knows every right answer except for the first `mistakes` cases.
// It finds the case by the patient's message, which the prompt carries on a line of its own.
function fakeModel(mistakes: number): Model {
  return async (prompt) => {
    const lines = prompt.split("\n");
    const index = set.cases.findIndex((c) => lines.includes(c.message));
    const right = set.cases[index]?.expected ?? null;
    const firstOffered = options[0]?.slots[0];
    const wrong = right === null && firstOffered ? { doctorId: options[0]?.doctor.id, startsAt: firstOffered } : null;
    const answer = index < mistakes ? wrong : right;
    return JSON.stringify(answer ?? { doctorId: null, startsAt: null });
  };
}

const booked = (cases: EvalCase[]) => cases.filter((c) => c.expected !== null).length;

describe("the booking request eval set", () => {
  it("has 20 messages, some to book and some to turn down", () => {
    expect(set.cases).toHaveLength(20);
    expect(booked(set.cases)).toBeGreaterThan(0);
    expect(booked(set.cases)).toBeLessThan(20);
  });

  it("uses the doctors the database seeds", async () => {
    const db = await createDb();
    const seeded = await db.select().from(doctors);

    expect(set.doctors).toEqual(seeded.map(({ id, name }) => ({ id, name })));
  });

  it("only expects slots that freeSlots offers for that doctor", () => {
    for (const c of set.cases) {
      if (c.expected === null) continue;
      const { doctorId, startsAt } = c.expected;
      const offered = options.find((o) => o.doctor.id === doctorId)?.slots.map((s) => s.getTime()) ?? [];
      expect(offered, c.message).toContain(startsAt.getTime());
    }
  });

  it("says why each message is turned down", () => {
    for (const c of set.cases) {
      if (c.expected === null) expect(c.why, c.message).toBeTruthy();
    }
  });
});

describe("scoring a model against the eval set", () => {
  it("passes a model with 1 mistake", async () => {
    const result = await scoreModel(fakeModel(1), set);
    console.log(`Fake model with 1 mistake: ${(result.score * 100).toFixed(0)}%`);

    expect(result.score).toBe(0.95);
    expect(result.score).toBeGreaterThanOrEqual(PASS_MARK);
  });

  it("fails a model with 5 mistakes", async () => {
    const result = await scoreModel(fakeModel(5), set);
    console.log(`Fake model with 5 mistakes: ${(result.score * 100).toFixed(0)}%`);

    expect(result.score).toBe(0.75);
    expect(result.score).toBeLessThan(PASS_MARK);
    expect(result.mistakes).toHaveLength(5);
  });
});
