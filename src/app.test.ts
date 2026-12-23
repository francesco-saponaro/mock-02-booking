import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { createDb } from "./db.js";

describe("GET /health", () => {
  it("returns ok", async () => {
    const app = createApp({ db: await createDb(), now: () => new Date() });

    const res = await app.request("/health");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });
});
