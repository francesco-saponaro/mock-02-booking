import { describe, expect, it } from "vitest";
import { freeSlots } from "./slots.js";

// freeSlots(date, booked, now): `date` is a clinic day (YYYY-MM-DD, Europe/Paris), `booked` the start times
// already taken, `now` the current instant. It returns the free 30-minute slot start times, earliest first.

const iso = (slots: Date[]) => slots.map((slot) => slot.toISOString());

// Well before every test day, so no slot is in the past.
const longAgo = new Date("2027-01-01T00:00:00Z");

describe("freeSlots", () => {
  it("offers every half hour from 9:00 to 16:30 Paris time on an empty weekday", () => {
    // Monday 4 January 2027: Paris is UTC+1.
    const slots = iso(freeSlots("2027-01-04", [], longAgo));

    expect(slots).toHaveLength(16);
    expect(slots[0]).toBe("2027-01-04T08:00:00.000Z");
    expect(slots[1]).toBe("2027-01-04T08:30:00.000Z");
    expect(slots[15]).toBe("2027-01-04T15:30:00.000Z");
  });

  it("follows Paris summer time", () => {
    // Monday 14 June 2027: Paris is UTC+2.
    const slots = iso(freeSlots("2027-06-14", [], longAgo));

    expect(slots).toHaveLength(16);
    expect(slots[0]).toBe("2027-06-14T07:00:00.000Z");
    expect(slots[15]).toBe("2027-06-14T14:30:00.000Z");
  });

  it("offers nothing on Saturday or Sunday", () => {
    expect(freeSlots("2027-01-02", [], longAgo)).toEqual([]);
    expect(freeSlots("2027-01-03", [], longAgo)).toEqual([]);
  });

  it("leaves out booked slots", () => {
    const booked = [new Date("2027-01-04T09:00:00Z"), new Date("2027-01-04T15:30:00Z")];

    const slots = iso(freeSlots("2027-01-04", booked, longAgo));

    expect(slots).toHaveLength(14);
    expect(slots).not.toContain("2027-01-04T09:00:00.000Z");
    expect(slots).not.toContain("2027-01-04T15:30:00.000Z");
    expect(slots).toContain("2027-01-04T09:30:00.000Z");
  });

  it("ignores bookings on other days", () => {
    const booked = [new Date("2027-01-05T09:00:00Z")];

    expect(freeSlots("2027-01-04", booked, longAgo)).toHaveLength(16);
  });

  it("offers nothing when every slot is booked", () => {
    const booked = freeSlots("2027-01-04", [], longAgo);

    expect(freeSlots("2027-01-04", booked, longAgo)).toEqual([]);
  });

  it("leaves out slots that have already started", () => {
    // 11:15 Paris time.
    const now = new Date("2027-01-04T10:15:00Z");

    const slots = iso(freeSlots("2027-01-04", [], now));

    expect(slots[0]).toBe("2027-01-04T10:30:00.000Z");
    expect(slots).toHaveLength(11);
  });

  it("leaves out a slot that starts exactly now", () => {
    const now = new Date("2027-01-04T10:00:00Z");

    const slots = iso(freeSlots("2027-01-04", [], now));

    expect(slots[0]).toBe("2027-01-04T10:30:00.000Z");
  });

  it("offers nothing on a day that is over", () => {
    const now = new Date("2027-01-05T00:00:00Z");

    expect(freeSlots("2027-01-04", [], now)).toEqual([]);
  });
});
