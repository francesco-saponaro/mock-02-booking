import { describe, expect, it } from "vitest";
import type { Model } from "./model.js";
import { offeredSlots, suggestSlot, type DoctorSlots } from "./suggest.js";

const martin = { id: 1, name: "Dr Martin" };
const bernard = { id: 2, name: "Dr Bernard" };

// Monday 4 January 2027, 10:00 and 10:30 Paris time.
const ten = new Date("2027-01-04T09:00:00Z");
const tenThirty = new Date("2027-01-04T09:30:00Z");

const options: DoctorSlots[] = [
  { doctor: martin, slots: [ten, tenThirty] },
  { doctor: bernard, slots: [tenThirty] },
];

// A fake model that always gives the same answer and keeps the prompts it was sent.
function fakeModel(answer: string) {
  const prompts: string[] = [];
  const model: Model = async (prompt) => {
    prompts.push(prompt);
    return answer;
  };
  return { model, prompts };
}

const message = "Can I see Dr Martin on Monday 4 January at 10:00?";

describe("suggestSlot", () => {
  it("suggests the offered slot the model picked", async () => {
    const { model, prompts } = fakeModel('{"doctorId":1,"startsAt":"2027-01-04T09:00:00.000Z"}');

    const result = await suggestSlot(message, { model, options });

    expect(result).toEqual({ status: "suggested", doctorId: 1, startsAt: ten });
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain(message);
    expect(prompts[0]).toContain("2027-01-04T09:00:00.000Z");
  });

  it("accepts the same time written with a Paris offset", async () => {
    const { model } = fakeModel('{"doctorId":1,"startsAt":"2027-01-04T10:00:00+01:00"}');

    const result = await suggestSlot(message, { model, options });

    expect(result).toEqual({ status: "suggested", doctorId: 1, startsAt: ten });
  });

  it("returns unknown when the model's answer isn't JSON", async () => {
    const { model } = fakeModel("Sure, Monday at 10 works for Dr Martin!");

    expect(await suggestSlot(message, { model, options })).toEqual({ status: "unknown" });
  });

  it("returns unknown when the model picks a time that wasn't offered", async () => {
    // 9:00 Paris time: booked, so not in the list.
    const { model } = fakeModel('{"doctorId":1,"startsAt":"2027-01-04T08:00:00.000Z"}');

    expect(await suggestSlot(message, { model, options })).toEqual({ status: "unknown" });
  });

  it("returns unknown when the model picks another doctor's free time", async () => {
    // 10:00 is free for Dr Martin only.
    const { model } = fakeModel('{"doctorId":2,"startsAt":"2027-01-04T09:00:00.000Z"}');

    expect(await suggestSlot(message, { model, options })).toEqual({ status: "unknown" });
  });

  it("returns unknown when the model names a doctor that doesn't exist", async () => {
    const { model } = fakeModel('{"doctorId":99,"startsAt":"2027-01-04T09:00:00.000Z"}');

    expect(await suggestSlot(message, { model, options })).toEqual({ status: "unknown" });
  });

  it("returns unknown when the model says nothing matches", async () => {
    const { model } = fakeModel('{"doctorId":null,"startsAt":null}');

    expect(await suggestSlot(message, { model, options })).toEqual({ status: "unknown" });
  });

  it("never asks the model when no doctor has a free slot", async () => {
    const { model, prompts } = fakeModel('{"doctorId":1,"startsAt":"2027-01-04T09:00:00.000Z"}');
    const full = [
      { doctor: martin, slots: [] },
      { doctor: bernard, slots: [] },
    ];

    const result = await suggestSlot(message, { model, options: full });

    expect(result).toEqual({ status: "no-free-slots" });
    expect(prompts).toHaveLength(0);
  });
});

describe("offeredSlots", () => {
  it("offers each doctor's free slots, without their bookings, weekends or past times", () => {
    const result = offeredSlots({
      doctors: [martin, bernard],
      bookings: [{ doctorId: 1, startsAt: ten }],
      days: ["2027-01-02", "2027-01-04"], // Saturday, Monday
      now: new Date("2027-01-01T08:00:00Z"),
    });

    const martinSlots = result.find((o) => o.doctor.id === 1)?.slots.map((s) => s.toISOString());
    const bernardSlots = result.find((o) => o.doctor.id === 2)?.slots.map((s) => s.toISOString());
    expect(martinSlots).toHaveLength(15);
    expect(martinSlots).not.toContain(ten.toISOString());
    expect(bernardSlots).toHaveLength(16);
    expect(bernardSlots).toContain(ten.toISOString());
  });
});
