import { describe, expect, it } from "vitest";
import { models, parseModels } from "./models.js";

describe("pinned models", () => {
  it("pins an exact model for the booking assistant", () => {
    expect(models.bookingAssistant).toBe("claude-opus-5-5");
  });

  it("refuses a moving alias", () => {
    expect(() => parseModels({ bookingAssistant: "claude-opus-latest" })).toThrow();
  });
});
