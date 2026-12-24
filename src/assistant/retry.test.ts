import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Model } from "./model.js";
import { RateLimitError } from "./retry.js";
import { suggestSlot, type DoctorSlots } from "./suggest.js";

// Dr Martin, Monday 4 January 2027 at 10:00 Paris time.
const ten = new Date("2027-01-04T09:00:00Z");
const options: DoctorSlots[] = [{ doctor: { id: 1, name: "Dr Martin" }, slots: [ten] }];
const message = "Dr Martin, Monday 4 January at 10:00 please";
const good = '{"doctorId":1,"startsAt":"2027-01-04T09:00:00.000Z"}';
const suggested = { status: "suggested", doctorId: 1, startsAt: ten };

// A fake model that plays the given steps in order: an answer, an error to throw, or "hang" to never answer.
function scriptedModel(...steps: (string | Error)[]) {
  const signals: AbortSignal[] = [];
  const model: Model = (_prompt, { signal }) => {
    signals.push(signal);
    const step = steps[signals.length - 1];
    if (step === "hang") return new Promise<string>(() => undefined);
    if (step instanceof Error) return Promise.reject(step);
    return Promise.resolve(step ?? good);
  };
  return { model, signals };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("model calls with retries", () => {
  it("times out a call that hangs, aborts it, and retries", async () => {
    const { model, signals } = scriptedModel("hang", good);

    const result = suggestSlot(message, { model, options });
    await vi.advanceTimersByTimeAsync(10_000); // the first call times out
    expect(signals[0]?.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(1_000); // the first wait

    await expect(result).resolves.toEqual(suggested);
    expect(signals).toHaveLength(2);
  });

  it("retries rate limits, waiting longer each time", async () => {
    const { model, signals } = scriptedModel(new RateLimitError(), new RateLimitError(), good);

    const result = suggestSlot(message, { model, options });
    await vi.advanceTimersByTimeAsync(0);
    expect(signals).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(999);
    expect(signals).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1); // waited 1s
    expect(signals).toHaveLength(2);

    await vi.advanceTimersByTimeAsync(1_999);
    expect(signals).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1); // waited 2s
    expect(signals).toHaveLength(3);

    await expect(result).resolves.toEqual(suggested);
  });

  it("throws any other error straight away, without retrying", async () => {
    const { model, signals } = scriptedModel(new Error("invalid API key"));

    await expect(suggestSlot(message, { model, options })).rejects.toThrow("invalid API key");
    expect(signals).toHaveLength(1);
  });

  it("gives unknown after 3 retries", async () => {
    const limited = new RateLimitError();
    const { model, signals } = scriptedModel(limited, limited, limited, limited, good);

    const result = suggestSlot(message, { model, options });
    await vi.advanceTimersByTimeAsync(1_000 + 2_000 + 4_000);

    await expect(result).resolves.toEqual({ status: "unknown" });
    expect(signals).toHaveLength(4);
  });
});
