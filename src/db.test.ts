import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { assets, createDb } from "./db.js";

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
